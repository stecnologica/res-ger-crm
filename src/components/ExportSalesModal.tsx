import React, { useEffect, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import { bogotaDay, DateRange, ExportCompany, ExportError, exportHistory } from '../lib/exportData';

interface ExportSalesModalProps {
  company: ExportCompany;
  onClose: () => void;
}

type Preset = 'today' | 'month' | 'lastMonth' | 'custom';

const PRESETS: { id: Preset; label: string }[] = [
  { id: 'today', label: 'Hoy' },
  { id: 'month', label: 'Este mes' },
  { id: 'lastMonth', label: 'Mes pasado' },
  { id: 'custom', label: 'Otras fechas' },
];

const rangeFor = (preset: Exclude<Preset, 'custom'>, today: string): DateRange => {
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'month') return { from: `${today.slice(0, 8)}01`, to: today };
  const [year, month] = today.split('-').map(Number);
  const day = (date: number) => new Date(date).toISOString().slice(0, 10);
  // El día 0 de este mes es el último del anterior
  return { from: day(Date.UTC(year, month - 2, 1)), to: day(Date.UTC(year, month - 1, 0)) };
};

export const ExportSalesModal: React.FC<ExportSalesModalProps> = ({ company, onClose }) => {
  const today = bogotaDay(new Date());
  const [preset, setPreset] = useState<Preset>('month');
  const [custom, setCustom] = useState<DateRange>(() => rangeFor('month', today));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const range = preset === 'custom' ? custom : rangeFor(preset, today);
  const invalid = !range.from || !range.to || range.from > range.to;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleExport = async () => {
    setError('');
    setBusy(true);
    try {
      await exportHistory(company, range);
      onClose();
    } catch (err) {
      console.error('Error al exportar el historial:', err);
      setError(err instanceof ExportError ? err.message : 'No se pudo crear el archivo. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="export-title" className="font-display text-lg font-black text-[#191b25]">Exportar historial</h3>
            <p className="text-xs text-[#434656] mt-0.5">
              Un archivo de Excel con ventas por día, ventas, productos vendidos y cierres de caja.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-2 -m-2 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Fechas">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={preset === p.id}
              onClick={() => { setPreset(p.id); setError(''); }}
              className={`px-3 py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                preset === p.id ? 'border-[#003ec7] bg-[#003ec7]/5 text-[#003ec7]' : 'border-[#c3c5d9]/50 text-[#434656] hover:bg-slate-50'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="grid grid-cols-2 gap-3">
            {([['from', 'Desde'], ['to', 'Hasta']] as const).map(([field, label]) => (
              <div key={field}>
                <label htmlFor={`export-${field}`} className="block text-xs font-semibold text-[#434656] mb-1">{label}</label>
                <input
                  id={`export-${field}`}
                  type="date"
                  max={today}
                  value={custom[field]}
                  onChange={(e) => { setCustom((c) => ({ ...c, [field]: e.target.value })); setError(''); }}
                  className="w-full bg-[#fbf8ff] border border-[#c3c5d9]/50 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#003ec7]"
                />
              </div>
            ))}
            {invalid && <p className="col-span-2 text-xs font-semibold text-rose-700">La fecha inicial debe ser anterior o igual a la final.</p>}
          </div>
        )}

        {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 text-xs font-semibold text-rose-700">{error}</p>}

        <button
          type="button"
          onClick={handleExport}
          disabled={busy || invalid}
          className="w-full py-3 bg-[#003ec7] hover:bg-[#0052ff] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          {busy ? 'Preparando archivo...' : 'Descargar Excel'}
        </button>
      </div>
    </div>
  );
};
