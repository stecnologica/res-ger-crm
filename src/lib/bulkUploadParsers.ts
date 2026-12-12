// Lectura de facturas y listas de productos (CSV y Excel) en el navegador, y
// emparejamiento contra el catálogo. No escribe nada en la base.

export type CampoCargue = 'nombre' | 'cantidad' | 'costo' | 'precio' | 'sku' | 'categoria' | 'descripcion';

export interface LineaLeida {
  /** Número de fila en el archivo, para que el usuario la ubique. */
  fila: number;
  nombre: string;
  sku: string;
  categoria: string;
  descripcion: string;
  /** null = celda vacía; NaN = hay algo que no es un número. */
  cantidad: number | null;
  costo: number | null;
  precio: number | null;
}

export interface ArchivoLeido {
  tipo: 'csv' | 'xlsx';
  lineas: LineaLeida[];
  /** Qué encabezado del archivo se tomó para cada campo. */
  columnas: Partial<Record<CampoCargue, string>>;
}

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_LINEAS = 500;

export const PLANTILLA_CSV = [
  'nombre;cantidad;costo;precio;categoria;descripcion',
  'Arroz 500g;12;1800;2500;Abarrotes;',
  'Aceite 1000ml;6;7500;9800;Abarrotes;',
].join('\r\n');

// Encabezados habituales en facturas y listas. El orden es la prioridad.
const ALIAS: Record<CampoCargue, string[]> = {
  nombre: ['nombre', 'nombre del producto', 'nombre producto', 'producto', 'descripcion del producto', 'articulo', 'item', 'detalle', 'descripcion'],
  cantidad: ['cantidad', 'cant', 'unidades', 'und', 'qty'],
  costo: ['costo', 'costo unitario', 'costo unit', 'valor unitario', 'valor unit', 'vr unitario', 'vlr unitario', 'vr unit', 'vlr unit', 'precio unitario', 'precio unit', 'precio de compra', 'precio compra', 'p unit'],
  precio: ['precio de venta', 'precio venta', 'precio', 'pvp', 'valor venta'],
  sku: ['sku', 'codigo', 'cod', 'referencia', 'ref'],
  categoria: ['categoria', 'linea'],
  descripcion: ['descripcion', 'observaciones'],
};

export const normalizarTexto = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const texto = (value: unknown) => (value === null || value === undefined ? '' : String(value).trim());

/** Entiende "12.500", "12,500.50", "$ 1.800" y "1,5". */
export const leerNumero = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  let s = texto(value).replace(/cop|\$|\s/gi, '');
  if (s === '') return null;
  if (!/^-?[\d.,]+$/.test(s)) return NaN;

  const punto = s.lastIndexOf('.');
  const coma = s.lastIndexOf(',');
  if (punto >= 0 && coma >= 0) {
    // El último separador es el decimal; el otro agrupa miles
    s = punto > coma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?[1-9]\d{0,2}([.,]\d{3})+$/.test(s)) {
    s = s.replace(/[.,]/g, '');
  } else {
    s = s.replace(',', '.');
  }
  return Number.isFinite(Number(s)) ? Number(s) : NaN;
};

const buscarColumnas = (fila: unknown[]) => {
  const encabezados = fila.map((c) => normalizarTexto(texto(c)));
  const indices: Partial<Record<CampoCargue, number>> = {};
  const usadas = new Set<number>();

  (Object.keys(ALIAS) as CampoCargue[]).forEach((campo) => {
    for (const alias of ALIAS[campo]) {
      const i = encabezados.findIndex((h, idx) => h === alias && !usadas.has(idx));
      if (i >= 0) {
        indices[campo] = i;
        usadas.add(i);
        break;
      }
    }
  });
  return indices;
};

const FILA_DE_TOTALES = /^(sub ?total|total|iva|descuento|retencion|rete\w*|flete|observaciones|son)\b/;

/**
 * Convierte la tabla cruda en líneas. Las facturas suelen traer datos del proveedor
 * antes de la tabla, así que se busca la primera fila con columnas de nombre y cantidad.
 * Devuelve null si no encuentra esa fila.
 */
export const leerTabla = (tabla: unknown[][]): Pick<ArchivoLeido, 'lineas' | 'columnas'> | null => {
  for (let h = 0; h < Math.min(tabla.length, 30); h++) {
    const idx = buscarColumnas(tabla[h]);
    if (idx.nombre === undefined || idx.cantidad === undefined) continue;

    const columnas: ArchivoLeido['columnas'] = {};
    (Object.keys(idx) as CampoCargue[]).forEach((campo) => {
      columnas[campo] = texto(tabla[h][idx[campo]!]);
    });

    const lineas: LineaLeida[] = [];
    for (let f = h + 1; f < tabla.length; f++) {
      const celda = (campo: CampoCargue) => (idx[campo] === undefined ? undefined : tabla[f][idx[campo]!]);
      const nombre = texto(celda('nombre'));
      const cantidad = leerNumero(celda('cantidad'));
      if (cantidad === null && (nombre === '' || FILA_DE_TOTALES.test(normalizarTexto(nombre)))) continue;

      lineas.push({
        fila: f + 1,
        nombre,
        cantidad,
        sku: texto(celda('sku')),
        categoria: texto(celda('categoria')),
        descripcion: texto(celda('descripcion')),
        costo: leerNumero(celda('costo')),
        precio: leerNumero(celda('precio')),
      });
    }
    return { lineas, columnas };
  }
  return null;
};

/** Excel en español suele guardar CSV con ";" y en Windows-1252 en vez de UTF-8. */
export const decodificarTexto = (buffer: ArrayBuffer) => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
};

export const leerArchivo = async (file: File): Promise<ArchivoLeido> => {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension !== 'csv' && extension !== 'xlsx') {
    throw new Error('Solo se aceptan archivos .csv o .xlsx. Si tienes un .xls, guárdalo como .xlsx.');
  }
  if (file.size > MAX_BYTES) throw new Error('El archivo supera los 5 MB.');

  let resultado: ReturnType<typeof leerTabla> = null;
  if (extension === 'xlsx') {
    const { readSheet } = await import('read-excel-file/browser');
    resultado = leerTabla((await readSheet(file)) as unknown[][]);
  } else {
    const { default: Papa } = await import('papaparse');
    const contenido = decodificarTexto(await file.arrayBuffer()).replace(/^﻿/, '');
    // Se prueba cada separador: el correcto es el que deja ver los encabezados
    for (const delimiter of [';', '\t', ',', '|']) {
      resultado = leerTabla(Papa.parse<string[]>(contenido, { delimiter }).data);
      if (resultado) break;
    }
  }

  if (!resultado) {
    throw new Error('No encontré las columnas. El archivo necesita al menos una columna de nombre o descripción y una de cantidad.');
  }
  if (resultado.lineas.length === 0) throw new Error('El archivo no tiene productos debajo de los encabezados.');
  if (resultado.lineas.length > MAX_LINEAS) {
    throw new Error(`El archivo tiene ${resultado.lineas.length} líneas; el máximo por carga es ${MAX_LINEAS}.`);
  }
  return { tipo: extension, ...resultado };
};

export interface ProductoCatalogo {
  id: string;
  nombre: string;
  sku?: string | null;
}

export interface Coincidencia<T extends ProductoCatalogo> {
  /** alta: mismo SKU o nombre. media: parecido, lo debe confirmar el usuario. */
  confianza: 'alta' | 'media' | null;
  candidatos: T[];
}

export const emparejar = <T extends ProductoCatalogo>(
  linea: Pick<LineaLeida, 'nombre' | 'sku'>,
  catalogo: T[],
): Coincidencia<T> => {
  if (linea.sku) {
    const porSku = catalogo.filter((p) => p.sku && p.sku.toLowerCase() === linea.sku.toLowerCase());
    if (porSku.length === 1) return { confianza: 'alta', candidatos: porSku };
  }

  const nombre = normalizarTexto(linea.nombre);
  if (!nombre) return { confianza: null, candidatos: [] };

  const iguales = catalogo.filter((p) => normalizarTexto(p.nombre) === nombre);
  if (iguales.length === 1) return { confianza: 'alta', candidatos: iguales };
  if (iguales.length > 1) return { confianza: 'media', candidatos: iguales };

  const palabras = new Set(nombre.split(' '));
  const parecidos = catalogo
    .map((p) => {
      const otras = new Set(normalizarTexto(p.nombre).split(' '));
      const comunes = [...palabras].filter((w) => otras.has(w)).length;
      return { p, puntaje: comunes / (palabras.size + otras.size - comunes) };
    })
    .filter((x) => x.puntaje >= 0.5)
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, 3)
    .map((x) => x.p);

  return parecidos.length ? { confianza: 'media', candidatos: parecidos } : { confianza: null, candidatos: [] };
};
