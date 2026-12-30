import type { Cell, Sheet } from 'write-excel-file/browser';
import { supabase } from './supabase';
import { slugify } from './catalogContract';

/** Error con un texto pensado para mostrárselo al usuario. */
export class ExportError extends Error {}

export interface ExportCompany {
  id: string;
  nombre: string;
}

/** Fechas de calendario en Colombia, "AAAA-MM-DD". Ambas incluidas. */
export interface DateRange {
  from: string;
  to: string;
}

// ---------------------------------------------------------------------------
// Fechas: Colombia es UTC-5 todo el año. Una venta de las 8 p. m. es del día
// siguiente en UTC, así que el día se calcula siempre con esta diferencia.
// ---------------------------------------------------------------------------

const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Excel no maneja zonas horarias: se le entrega la hora de Colombia como si fuera UTC. */
const toExcelDate = (iso?: string | null): Date | null => (iso ? new Date(new Date(iso).getTime() - BOGOTA_OFFSET_MS) : null);

export const bogotaDay = (date: Date): string => new Date(date.getTime() - BOGOTA_OFFSET_MS).toISOString().slice(0, 10);

const startOfDay = (day: string): Date => new Date(`${day}T00:00:00-05:00`);

// ---------------------------------------------------------------------------
// Consultas: Supabase limita las filas por respuesta (1000 por defecto), así
// que se piden por partes hasta completar el total que informa la base.
// ---------------------------------------------------------------------------

const PAGE_SIZE = 1000;

interface PageQuery {
  range: (from: number, to: number) => PromiseLike<{ data: any[] | null; count: number | null; error: { message: string } | null }>;
}

/** `build` debe pedir `count: 'exact'` y un orden que no deje empates, o las páginas podrían repetir filas. */
export const fetchAll = async (build: () => PageQuery): Promise<any[]> => {
  const rows: any[] = [];
  for (;;) {
    const { data, count, error } = await build().range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data?.length || rows.length >= (count ?? 0)) return rows;
  }
};

const fetchUserNames = async (userIds: (string | null)[]): Promise<Map<string, string>> => {
  const ids = [...new Set(userIds.filter((id): id is string => !!id))];
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase.from('profiles').select('id, full_name, email').in('id', ids);
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((p: any) => [p.id, p.full_name || p.email || '']));
};

// ---------------------------------------------------------------------------
// Hojas de Excel
// ---------------------------------------------------------------------------

type ColumnKind = 'text' | 'money' | 'integer' | 'date' | 'datetime';

interface ExportColumn<Row> {
  header: string;
  width: number;
  kind: ColumnKind;
  value: (row: Row) => string | number | Date | null | undefined;
}

const FORMATS: Partial<Record<ColumnKind, string>> = {
  money: '#,##0',
  integer: '#,##0',
  date: 'dd/mm/yyyy',
  datetime: 'dd/mm/yyyy hh:mm',
};

const buildSheet = <Row,>(name: string, columns: ExportColumn<Row>[], rows: Row[], footer?: Row): Sheet<Blob> => {
  const toCells = (row: Row, bold: boolean): Cell[] =>
    columns.map(({ kind, value }) => {
      const raw = value(row);
      if (raw === null || raw === undefined || raw === '') return null;
      // El texto se marca siempre como texto: un nombre como "=1+1" no se ejecuta como fórmula
      const base = kind === 'text' || typeof raw === 'string' ? { value: String(raw), type: String } : { value: raw, format: FORMATS[kind] };
      return { ...base, ...(bold ? { fontWeight: 'bold' as const } : {}) } as Cell;
    });

  return {
    sheet: name,
    columns: columns.map(({ width }) => ({ width })),
    stickyRowsCount: 1,
    data: [
      columns.map(({ header }) => ({ value: header, fontWeight: 'bold' as const, backgroundColor: '#dfe5fa' })),
      ...rows.map((row) => toCells(row, false)),
      ...(footer ? [toCells(footer, true)] : []),
    ],
  };
};

const download = async (sheets: Sheet<Blob>[], fileName: string) => {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  await writeExcelFile(sheets as any).toFile(fileName);
};

const fileName = (kind: string, company: ExportCompany, suffix = bogotaDay(new Date())) =>
  `${kind}-${slugify(company.nombre) || 'empresa'}-${suffix}.xlsx`;

// ---------------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------------

export const productsSheet = (products: any[]) =>
  buildSheet<any>('Productos', [
    { header: 'SKU', width: 12, kind: 'text', value: (p) => p.sku },
    { header: 'Nombre', width: 34, kind: 'text', value: (p) => p.nombre },
    { header: 'Categoría', width: 20, kind: 'text', value: (p) => p.categoria },
    { header: 'Descripción', width: 40, kind: 'text', value: (p) => p.descripcion },
    { header: 'Costo', width: 14, kind: 'money', value: (p) => p.costo },
    { header: 'Precio de venta', width: 16, kind: 'money', value: (p) => p.precio },
    // No se llama "Cantidad" a propósito: el cargue masivo suma esa columna al stock y,
    // si alguien subiera este archivo, duplicaría el inventario.
    { header: 'Stock actual', width: 13, kind: 'integer', value: (p) => p.stock },
    { header: 'Stock mínimo', width: 13, kind: 'integer', value: (p) => p.stock_minimo },
    { header: 'En catálogo', width: 12, kind: 'text', value: (p) => (p.en_catalogo ? 'Sí' : 'No') },
  ], products);

export const exportProducts = async (company: ExportCompany) => {
  const products = await fetchAll(() =>
    supabase
      .from('productos')
      .select('sku, nombre, categoria, descripcion, costo, precio, stock, stock_minimo, en_catalogo', { count: 'exact' })
      .eq('company_id', company.id)
      .order('nombre')
      .order('id'),
  );
  if (products.length === 0) throw new ExportError('No hay productos para exportar.');
  await download([productsSheet(products)], fileName('productos', company));
};

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

export const clientsSheet = (clients: any[], sales: { cliente_id: string | null; total: number }[]) => {
  const totals = new Map<string, { count: number; total: number }>();
  for (const sale of sales) {
    if (!sale.cliente_id) continue;
    const current = totals.get(sale.cliente_id) ?? { count: 0, total: 0 };
    totals.set(sale.cliente_id, { count: current.count + 1, total: current.total + Number(sale.total || 0) });
  }
  return buildSheet<any>('Clientes', [
    { header: 'Nombre', width: 32, kind: 'text', value: (c) => c.nombre },
    { header: 'Correo', width: 32, kind: 'text', value: (c) => c.email },
    { header: 'Teléfono', width: 16, kind: 'text', value: (c) => c.telefono },
    { header: 'Dirección', width: 36, kind: 'text', value: (c) => c.direccion },
    { header: 'Fecha de registro', width: 18, kind: 'date', value: (c) => toExcelDate(c.created_at) },
    { header: 'Compras', width: 10, kind: 'integer', value: (c) => totals.get(c.id)?.count ?? 0 },
    { header: 'Total comprado', width: 16, kind: 'money', value: (c) => totals.get(c.id)?.total ?? 0 },
  ], clients);
};

export const exportClients = async (company: ExportCompany) => {
  const [clients, sales] = await Promise.all([
    fetchAll(() =>
      supabase
        .from('clientes')
        .select('id, nombre, email, telefono, direccion, created_at', { count: 'exact' })
        .eq('company_id', company.id)
        .order('nombre')
        .order('id'),
    ),
    fetchAll(() =>
      supabase
        .from('ventas')
        .select('cliente_id, total', { count: 'exact' })
        .eq('company_id', company.id)
        .not('cliente_id', 'is', null)
        .order('id'),
    ),
  ]);
  if (clients.length === 0) throw new ExportError('No hay clientes para exportar.');
  await download([clientsSheet(clients, sales)], fileName('clientes', company));
};

// ---------------------------------------------------------------------------
// Historial: ventas por día, ventas, productos vendidos y cierres de caja
// ---------------------------------------------------------------------------

const PAYMENT_LABELS: Record<string, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };
// Igual que en pantalla: una venta sin método registrado se cuenta como efectivo
const paymentLabel = (method?: string | null) => PAYMENT_LABELS[method ?? ''] ?? 'Efectivo';

const ticket = (saleId: string) => saleId.slice(0, 8).toUpperCase();
const roundMoney = (value: number) => Math.round(value * 100) / 100;

interface HistoryData {
  sales: any[];
  items: any[];
  closures: any[];
  userNames: Map<string, string>;
}

export const historySheets = ({ sales, items, closures, userNames }: HistoryData): Sheet<Blob>[] => {
  const subtotals = new Map<string, number>();
  for (const item of items) {
    subtotals.set(item.venta_id, (subtotals.get(item.venta_id) ?? 0) + Number(item.precio_unitario) * item.cantidad);
  }
  const salesById = new Map(sales.map((s) => [s.id, s]));

  // La venta guarda total = subtotal + IVA - descuento, pero no el IVA: se despeja de ahí.
  const taxOf = (sale: any): number | null => {
    const subtotal = subtotals.get(sale.id);
    if (subtotal === undefined) return null;
    return roundMoney(Number(sale.total) + Number(sale.descuento || 0) - subtotal);
  };

  const emptyDay = (dia: string | Date) => ({ dia, ventas: 0, Efectivo: 0, Tarjeta: 0, Transferencia: 0, descuento: 0, total: 0 });
  const days = new Map<string, ReturnType<typeof emptyDay>>();
  const total = emptyDay('TOTAL');
  for (const sale of sales) {
    const key = bogotaDay(new Date(sale.created_at));
    if (!days.has(key)) days.set(key, emptyDay(new Date(`${key}T00:00:00Z`)));
    for (const row of [days.get(key)!, total]) {
      row.ventas += 1;
      row[paymentLabel(sale.metodo_pago) as 'Efectivo'] += Number(sale.total);
      row.descuento += Number(sale.descuento || 0);
      row.total += Number(sale.total);
    }
  }

  return [
    buildSheet<ReturnType<typeof emptyDay>>('Ventas por día', [
      { header: 'Día', width: 13, kind: 'date', value: (d) => d.dia },
      { header: 'Ventas', width: 9, kind: 'integer', value: (d) => d.ventas },
      { header: 'Efectivo', width: 15, kind: 'money', value: (d) => d.Efectivo },
      { header: 'Tarjeta', width: 15, kind: 'money', value: (d) => d.Tarjeta },
      { header: 'Transferencia', width: 15, kind: 'money', value: (d) => d.Transferencia },
      { header: 'Descuentos', width: 14, kind: 'money', value: (d) => d.descuento },
      { header: 'Total vendido', width: 16, kind: 'money', value: (d) => d.total },
    ], [...days.values()], sales.length > 0 ? total : undefined),

    buildSheet<any>('Ventas', [
      { header: 'Ticket', width: 11, kind: 'text', value: (s) => ticket(s.id) },
      { header: 'Fecha y hora', width: 18, kind: 'datetime', value: (s) => toExcelDate(s.created_at) },
      { header: 'Cliente', width: 28, kind: 'text', value: (s) => s.cliente?.nombre || s.manual_name || 'Venta rápida' },
      { header: 'Vendedor', width: 24, kind: 'text', value: (s) => userNames.get(s.user_id) },
      { header: 'Método de pago', width: 16, kind: 'text', value: (s) => paymentLabel(s.metodo_pago) },
      { header: 'Subtotal', width: 14, kind: 'money', value: (s) => subtotals.get(s.id) },
      { header: 'IVA', width: 12, kind: 'money', value: taxOf },
      { header: 'Descuento', width: 13, kind: 'money', value: (s) => Number(s.descuento || 0) },
      { header: 'Total', width: 14, kind: 'money', value: (s) => Number(s.total) },
      { header: 'Notas', width: 36, kind: 'text', value: (s) => s.notas },
    ], sales),

    buildSheet<any>('Productos vendidos', [
      { header: 'Ticket', width: 11, kind: 'text', value: (i) => ticket(i.venta_id) },
      { header: 'Fecha y hora', width: 18, kind: 'datetime', value: (i) => toExcelDate(salesById.get(i.venta_id)?.created_at) },
      { header: 'SKU', width: 12, kind: 'text', value: (i) => i.producto?.sku },
      { header: 'Producto', width: 34, kind: 'text', value: (i) => i.producto?.nombre },
      { header: 'Cantidad', width: 10, kind: 'integer', value: (i) => i.cantidad },
      { header: 'Precio unitario', width: 15, kind: 'money', value: (i) => Number(i.precio_unitario) },
      { header: 'Subtotal', width: 14, kind: 'money', value: (i) => Number(i.precio_unitario) * i.cantidad },
    ], items),

    buildSheet<any>('Cierres de caja', [
      { header: 'Fecha del cierre', width: 18, kind: 'datetime', value: (c) => toExcelDate(c.created_at) },
      { header: 'Realizado por', width: 26, kind: 'text', value: (c) => userNames.get(c.user_id) },
      // El primer cierre de una empresa se guarda con inicio en el año 2000: se deja vacío
      { header: 'Desde', width: 18, kind: 'datetime', value: (c) => (c.periodo_inicio && c.periodo_inicio >= '2001' ? toExcelDate(c.periodo_inicio) : null) },
      { header: 'Hasta', width: 18, kind: 'datetime', value: (c) => toExcelDate(c.periodo_fin) },
      { header: 'Ventas', width: 9, kind: 'integer', value: (c) => c.conteo_ventas },
      { header: 'Total', width: 15, kind: 'money', value: (c) => Number(c.total_ventas) },
      { header: 'Notas', width: 48, kind: 'text', value: (c) => c.notas },
    ], closures),
  ];
};

export const exportHistory = async (company: ExportCompany, range: DateRange) => {
  const start = startOfDay(range.from).toISOString();
  const end = new Date(startOfDay(range.to).getTime() + DAY_MS).toISOString();

  const [sales, closures] = await Promise.all([
    fetchAll(() =>
      supabase
        .from('ventas')
        .select('id, created_at, total, descuento, metodo_pago, notas, manual_name, user_id, cliente:clientes(nombre)', { count: 'exact' })
        .eq('company_id', company.id)
        .gte('created_at', start)
        .lt('created_at', end)
        .order('created_at')
        .order('id'),
    ),
    fetchAll(() =>
      supabase
        .from('cierres_caja')
        .select('created_at, user_id, periodo_inicio, periodo_fin, conteo_ventas, total_ventas, notas', { count: 'exact' })
        .eq('company_id', company.id)
        .gte('created_at', start)
        .lt('created_at', end)
        .order('created_at')
        .order('id'),
    ),
  ]);
  if (sales.length === 0 && closures.length === 0) throw new ExportError('No hay ventas ni cierres de caja en esas fechas.');

  const [items, userNames] = await Promise.all([
    fetchAll(() =>
      supabase
        .from('venta_items')
        .select('venta_id, cantidad, precio_unitario, producto:productos(nombre, sku), venta:ventas!inner(created_at)', { count: 'exact' })
        .eq('venta.company_id', company.id)
        .gte('venta.created_at', start)
        .lt('venta.created_at', end)
        .order('venta_id')
        .order('id'),
    ),
    fetchUserNames([...sales, ...closures].map((row) => row.user_id)),
  ]);

  // Mismo orden que la hoja de ventas
  const position = new Map(sales.map((s, i) => [s.id, i]));
  items.sort((a, b) => (position.get(a.venta_id) ?? 0) - (position.get(b.venta_id) ?? 0));

  const suffix = range.from === range.to ? range.from : `${range.from}-a-${range.to}`;
  await download(historySheets({ sales, items, closures, userNames }), fileName('historial', company, suffix));
};
