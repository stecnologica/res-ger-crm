import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Download, FileUp, AlertTriangle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useCompany } from '../context/CompanyContext';
import { Product } from '../types';
import { formatCOP } from '../lib/formatCurrency';
import { isValidProductName, VALIDATION_MESSAGES } from '../lib/validation';
import {
  ArchivoLeido,
  CampoCargue,
  emparejar,
  leerArchivo,
  normalizarTexto,
  PLANTILLA_CSV,
} from '../lib/bulkUploadParsers';

interface BulkUploadProps {
  onBack: () => void;
}

type CatalogoItem = Product & { sku?: string | null };

interface Fila {
  fila: number;
  incluir: boolean;
  /** '' = sin elegir, 'nuevo' = crear, o el id de un producto existente. */
  destino: string;
  sugeridos: string[];
  confianza: 'alta' | 'media' | null;
  nombre: string;
  cantidad: string;
  costo: string;
  precio: string;
  precioCalculado: boolean;
  categoria: string;
  descripcion: string;
}

interface Resultado {
  lines_total: number;
  lines_applied: number;
  lines_created: number;
  lines_skipped: number;
}

const ETIQUETA_CAMPO: Record<CampoCargue, string> = {
  nombre: 'Nombre',
  cantidad: 'Cantidad',
  costo: 'Costo',
  precio: 'Precio de venta',
  sku: 'Código',
  categoria: 'Categoría',
  descripcion: 'Descripción',
};

const aTexto = (n: number | null) => (n === null ? '' : Number.isNaN(n) ? '?' : String(n));
const numero = (s: string) => (s.trim() === '' ? null : Number(s));

const inputClass =
  'w-full bg-[#fbf8ff] border border-[#c3c5d9]/50 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-[#003ec7] disabled:opacity-40';

export const BulkUpload: React.FC<BulkUploadProps> = ({ onBack }) => {
  const { activeCompany, activeMembership } = useCompany();
  const [archivo, setArchivo] = useState<{ nombre: string; datos: ArchivoLeido } | null>(null);
  const [catalogo, setCatalogo] = useState<CatalogoItem[]>([]);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [yaCargado, setYaCargado] = useState<string | null>(null);
  const [margen, setMargen] = useState('30');
  const [leyendo, setLeyendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const reiniciar = () => {
    setArchivo(null);
    setFilas([]);
    setYaCargado(null);
    setError(null);
    setResultado(null);
  };

  const cargarArchivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!file || !activeCompany) return;

    reiniciar();
    setLeyendo(true);
    try {
      const datos = await leerArchivo(file);
      const [productos, previas] = await Promise.all([
        supabase.from('productos').select('*').eq('company_id', activeCompany.id).order('nombre', { ascending: true }),
        supabase
          .from('bulk_uploads')
          .select('created_at')
          .eq('company_id', activeCompany.id)
          .eq('source_filename', file.name)
          .eq('status', 'completed')
          .order('created_at', { ascending: false })
          .limit(1),
      ]);
      if (productos.error) throw new Error('No se pudo leer el catálogo: ' + productos.error.message);

      const items = (productos.data || []) as CatalogoItem[];
      setCatalogo(items);
      setYaCargado(previas.data?.[0]?.created_at ?? null);
      setFilas(
        datos.lineas.map((l) => {
          const match = emparejar(l, items);
          return {
            fila: l.fila,
            incluir: true,
            destino: match.confianza === 'alta' ? match.candidatos[0].id : match.confianza === 'media' ? '' : 'nuevo',
            sugeridos: match.candidatos.map((c) => c.id),
            confianza: match.confianza,
            nombre: l.nombre,
            cantidad: aTexto(l.cantidad),
            costo: aTexto(l.costo),
            precio: aTexto(l.precio),
            precioCalculado: false,
            categoria: l.categoria || 'General',
            descripcion: l.descripcion,
          };
        }),
      );
      setArchivo({ nombre: file.name, datos });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo.');
    }
    setLeyendo(false);
  };

  const porId = useMemo(() => new Map(catalogo.map((p) => [p.id, p])), [catalogo]);
  const categorias = useMemo(
    () => Array.from(new Set(catalogo.map((p) => p.categoria).filter(Boolean))) as string[],
    [catalogo],
  );

  // Errores por fila: con alguno en una fila incluida no se puede confirmar
  const errores = useMemo(() => {
    const nombresCatalogo = new Set(catalogo.map((p) => normalizarTexto(p.nombre)));
    const vistos = new Set<string>();
    return filas.map((f) => {
      if (!f.incluir) return [] as string[];
      const lista: string[] = [];
      const cantidad = numero(f.cantidad);
      const costo = numero(f.costo);

      if (f.destino === '') lista.push('Elige el producto o márcalo como nuevo.');
      if (cantidad === null || !Number.isInteger(cantidad) || cantidad <= 0) lista.push('La cantidad debe ser un número entero mayor que 0.');
      if (costo !== null && !(costo >= 0)) lista.push('El costo no es un número válido.');

      if (f.destino === 'nuevo') {
        const precio = numero(f.precio);
        const clave = normalizarTexto(f.nombre);
        if (!isValidProductName(f.nombre)) lista.push(VALIDATION_MESSAGES.productName);
        else if (nombresCatalogo.has(clave)) lista.push('Ya existe un producto con ese nombre: elígelo en la lista.');
        else if (vistos.has(clave)) lista.push('Este nombre está repetido en el archivo.');
        vistos.add(clave);
        if (precio === null || !(precio > 0)) lista.push('Falta el precio de venta.');
      }
      return lista;
    });
  }, [filas, catalogo]);

  const incluidas = filas.filter((f) => f.incluir);
  const nuevas = incluidas.filter((f) => f.destino === 'nuevo').length;
  const existentes = incluidas.filter((f) => f.destino !== 'nuevo' && f.destino !== '').length;
  const conError = errores.filter((e) => e.length > 0).length;

  const cambiar = (i: number, cambios: Partial<Fila>) =>
    setFilas((prev) => prev.map((f, idx) => (idx === i ? { ...f, ...cambios } : f)));

  const calcularPrecios = () => {
    const porcentaje = Number(margen);
    if (!(porcentaje >= 0)) return;
    setFilas((prev) =>
      prev.map((f) => {
        const costo = numero(f.costo);
        const sinPrecio = f.precio === '' || f.precioCalculado;
        if (f.destino !== 'nuevo' || !sinPrecio || costo === null || !(costo > 0)) return f;
        return { ...f, precio: String(Math.round(costo * (1 + porcentaje / 100))), precioCalculado: true };
      }),
    );
  };

  const confirmar = async () => {
    if (!activeCompany || !archivo || incluidas.length === 0 || conError > 0) return;
    const aviso = yaCargado ? '\n\nOJO: ya cargaste un archivo con este nombre. El stock se sumará otra vez.' : '';
    if (!window.confirm(`Vas a sumar stock a ${existentes} producto(s) y crear ${nuevas} nuevo(s). ¿Confirmar?${aviso}`)) return;

    setGuardando(true);
    setError(null);
    // La base aplica todas las líneas en una sola operación: o entran todas o ninguna
    const { data, error: rpcError } = await supabase.rpc('apply_bulk_restock', {
      p_company_id: activeCompany.id,
      p_source_type: archivo.datos.tipo,
      p_source_filename: archivo.nombre,
      p_lines: incluidas.map((f) => ({
        es_nuevo: f.destino === 'nuevo',
        producto_id: f.destino === 'nuevo' ? null : f.destino,
        nombre: f.nombre.trim() || porId.get(f.destino)?.nombre,
        cantidad: Number(f.cantidad),
        costo_unitario: numero(f.costo),
        precio: numero(f.precio),
        categoria: f.categoria.trim() || 'General',
        descripcion: f.descripcion,
        confianza: f.destino === 'nuevo' ? null : f.confianza,
      })),
    });

    if (rpcError) setError('No se aplicó ningún cambio: ' + rpcError.message);
    else setResultado(data as Resultado);
    setGuardando(false);
  };

  const descargarPlantilla = () => {
    const url = URL.createObjectURL(new Blob(['﻿' + PLANTILLA_CSV], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla_productos.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (activeMembership?.role !== 'admin') {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Solo un administrador puede cargar facturas.
        <button type="button" onClick={onBack} className="block mx-auto mt-3 font-bold text-brand-primary">
          Volver a Productos
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8 max-w-[1440px] mx-auto min-h-screen space-y-5">
      <div>
        <button type="button" onClick={onBack} className="flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-brand-primary mb-2">
          <ArrowLeft className="w-4 h-4" /> Productos
        </button>
        <h1 className="font-display text-2xl font-black text-[#191b25] tracking-tight">Cargar factura</h1>
        <p className="text-xs text-[#434656] mt-0.5">
          Sube un CSV o Excel, revisa las líneas y confirma. Nada cambia en tu inventario hasta que confirmes.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {resultado ? (
        <div className="bg-white rounded-xl border border-[#c3c5d9]/30 p-8 text-center space-y-3">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <h2 className="font-bold text-lg text-brand-navy">Carga aplicada</h2>
          <p className="text-sm text-slate-600">
            {resultado.lines_applied} producto(s) con stock sumado, {resultado.lines_created} creado(s) y{' '}
            {resultado.lines_skipped} omitido(s).
          </p>
          <div className="flex gap-3 justify-center pt-2">
            <button type="button" onClick={reiniciar} className="px-4 py-2 rounded-lg border border-[#c3c5d9] text-xs font-bold">
              Cargar otra
            </button>
            <button type="button" onClick={onBack} className="px-4 py-2 rounded-lg bg-[#003ec7] text-white text-xs font-bold">
              Ver productos
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-dashed border-[#c3c5d9] p-5 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <label className="inline-flex items-center gap-2 bg-[#003ec7] hover:bg-[#0052ff] text-white px-4 py-2.5 rounded-lg text-xs font-bold cursor-pointer">
            <FileUp className="w-4 h-4" />
            {leyendo ? 'Leyendo archivo...' : archivo ? 'Elegir otro archivo' : 'Elegir archivo'}
            <input type="file" accept=".csv,.xlsx" className="sr-only" disabled={leyendo || guardando} onChange={cargarArchivo} />
          </label>
          <button type="button" onClick={descargarPlantilla} className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-primary">
            <Download className="w-4 h-4" /> Descargar plantilla CSV
          </button>
        </div>
      )}

      {archivo && !resultado && (
        <>
          <div className="text-xs text-slate-500">
            <strong className="text-slate-700">{archivo.nombre}</strong> · Columnas detectadas:{' '}
            {(Object.entries(archivo.datos.columnas) as [CampoCargue, string][])
              .map(([campo, titulo]) => `${ETIQUETA_CAMPO[campo]} ← "${titulo}"`)
              .join(' · ')}
          </div>

          {yaCargado && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 text-amber-800 text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Ya cargaste un archivo con este nombre el {new Date(yaCargado).toLocaleDateString('es-CO')}. Si es la misma factura, el
              stock quedará duplicado.
            </div>
          )}

          {nuevas > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>Precio de venta de los nuevos = costo +</span>
              <input
                type="number"
                min="0"
                value={margen}
                onChange={(e) => setMargen(e.target.value)}
                aria-label="Porcentaje de ganancia"
                className={`${inputClass} !w-20`}
              />
              <span>%</span>
              <button type="button" onClick={calcularPrecios} className="px-3 py-1.5 rounded-lg border border-[#003ec7] text-[#003ec7] font-bold">
                Calcular precios
              </button>
            </div>
          )}

          <datalist id="categorias-cargue">
            {categorias.map((c) => <option key={c} value={c} />)}
          </datalist>

          <div className="bg-white rounded-xl border border-[#c3c5d9]/30 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="bg-[#fbf8ff] text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="p-2 w-8" />
                  <th className="p-2">Producto del archivo</th>
                  <th className="p-2">En tu inventario</th>
                  <th className="p-2 w-20">Cantidad</th>
                  <th className="p-2 w-24">Costo</th>
                  <th className="p-2 w-24">Precio venta</th>
                  <th className="p-2 w-28">Categoría</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filas.map((f, i) => {
                  const actual = porId.get(f.destino);
                  const esNuevo = f.destino === 'nuevo';
                  return (
                    <tr key={f.fila} className={`align-top ${!f.incluir ? 'opacity-50' : errores[i].length ? 'bg-amber-50/60' : ''}`}>
                      <td className="p-2">
                        <input
                          type="checkbox"
                          checked={f.incluir}
                          onChange={(e) => cambiar(i, { incluir: e.target.checked })}
                          aria-label={`Incluir la fila ${f.fila}`}
                          className="w-4 h-4 accent-[#003ec7]"
                        />
                      </td>
                      <td className="p-2 min-w-[150px]">
                        {esNuevo ? (
                          <input
                            value={f.nombre}
                            disabled={!f.incluir}
                            onChange={(e) => cambiar(i, { nombre: e.target.value })}
                            aria-label={`Nombre de la fila ${f.fila}`}
                            className={inputClass}
                          />
                        ) : (
                          <span className="font-semibold text-slate-800">{f.nombre}</span>
                        )}
                        {errores[i].map((msg) => <p key={msg} className="mt-1 text-[11px] text-amber-700">{msg}</p>)}
                      </td>
                      <td className="p-2 min-w-[150px]">
                        <select
                          value={f.destino}
                          disabled={!f.incluir}
                          onChange={(e) => cambiar(i, { destino: e.target.value })}
                          aria-label={`Producto de inventario para la fila ${f.fila}`}
                          className={inputClass}
                        >
                          <option value="">Elige...</option>
                          <option value="nuevo">Crear producto nuevo</option>
                          {f.sugeridos.length > 0 && (
                            <optgroup label="Parecidos">
                              {f.sugeridos.map((id) => <option key={id} value={id}>{porId.get(id)?.nombre}</option>)}
                            </optgroup>
                          )}
                          <optgroup label="Todos">
                            {catalogo.filter((p) => !f.sugeridos.includes(p.id)).map((p) => (
                              <option key={p.id} value={p.id}>{p.nombre}</option>
                            ))}
                          </optgroup>
                        </select>
                        {actual && (
                          <p className="mt-1 text-[11px] text-slate-400">
                            Stock {actual.stock} → {actual.stock + (Number(f.cantidad) || 0)} · Precio {formatCOP(actual.precio)}
                          </p>
                        )}
                      </td>
                      <td className="p-2">
                        <input type="number" min="1" step="1" value={f.cantidad === '?' ? '' : f.cantidad} disabled={!f.incluir}
                          onChange={(e) => cambiar(i, { cantidad: e.target.value })} aria-label={`Cantidad de la fila ${f.fila}`} className={inputClass} />
                      </td>
                      <td className="p-2">
                        <input type="number" min="0" value={f.costo === '?' ? '' : f.costo} disabled={!f.incluir} placeholder={actual ? 'Sin cambio' : ''}
                          onChange={(e) => cambiar(i, { costo: e.target.value })} aria-label={`Costo de la fila ${f.fila}`} className={inputClass} />
                      </td>
                      <td className="p-2">
                        {esNuevo ? (
                          <input type="number" min="0" value={f.precio === '?' ? '' : f.precio} disabled={!f.incluir}
                            onChange={(e) => cambiar(i, { precio: e.target.value, precioCalculado: false })}
                            aria-label={`Precio de venta de la fila ${f.fila}`} className={inputClass} />
                        ) : (
                          <span className="text-slate-400">No cambia</span>
                        )}
                      </td>
                      <td className="p-2">
                        {esNuevo ? (
                          <input list="categorias-cargue" value={f.categoria} disabled={!f.incluir}
                            onChange={(e) => cambiar(i, { categoria: e.target.value })} aria-label={`Categoría de la fila ${f.fila}`} className={inputClass} />
                        ) : (
                          <span className="text-slate-400">{actual?.categoria || '—'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <p className="text-xs text-slate-500">
              {existentes} con stock sumado · {nuevas} nuevo(s) · {filas.length - incluidas.length} excluido(s)
              {conError > 0 && <strong className="text-amber-700"> · {conError} por corregir</strong>}
            </p>
            <button
              type="button"
              onClick={confirmar}
              disabled={guardando || conError > 0 || incluidas.length === 0}
              className="px-5 py-2.5 rounded-lg bg-[#003ec7] hover:bg-[#0052ff] text-white text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {guardando ? 'Aplicando...' : 'Confirmar carga'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
