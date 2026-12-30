import React, { useState } from 'react';
import { ExportError } from '../lib/exportData';

interface ExportButtonProps {
  onExport: () => Promise<void>;
}

/** Descarga un archivo de Excel. Mostrarlo solo a administradores: incluye costos y datos personales. */
export const ExportButton: React.FC<ExportButtonProps> = ({ onExport }) => {
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    setBusy(true);
    try {
      await onExport();
    } catch (err) {
      console.error('Error al exportar:', err);
      alert(err instanceof ExportError ? err.message : 'No se pudo crear el archivo. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className="bg-white border border-[#003ec7] text-[#003ec7] hover:bg-[#003ec7]/5 px-4 py-2.5 rounded-lg font-display text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
    >
      <span className={`material-symbols-outlined text-sm ${busy ? 'animate-spin' : ''}`}>{busy ? 'progress_activity' : 'download'}</span>
      {busy ? 'Exportando...' : 'Exportar'}
    </button>
  );
};
