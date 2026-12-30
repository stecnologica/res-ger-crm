import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, FileText, ImageDown, Loader2, MessageCircle, QrCode } from 'lucide-react';
import { CatalogRow, catalogUrl } from '../lib/catalogContract';
import { buildCatalogPoster, catalogQrPng } from '../lib/catalogQr';

interface CatalogShareProps {
  /** Lo guardado en la base, no lo que haya escrito en el formulario. */
  catalog: CatalogRow;
}

const buttonClass =
  'px-3 py-2 border border-[#003ec7] text-[#003ec7] hover:bg-[#003ec7]/5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5';

export const CatalogShare: React.FC<CatalogShareProps> = ({ catalog }) => {
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [buildingPoster, setBuildingPoster] = useState(false);
  const [error, setError] = useState('');

  const url = catalogUrl(catalog.slug);
  const noun = catalog.tipo === 'carta' ? 'carta' : 'catálogo';
  // Un QR de una página que no abre no se debe imprimir
  const ready = catalog.activo && !!catalog.published_at;

  useEffect(() => {
    setQr('');
    if (!ready) return;
    let cancelled = false;
    catalogQrPng(catalog.slug)
      .then((png) => { if (!cancelled) setQr(png); })
      .catch(() => { if (!cancelled) setError('No se pudo crear el código QR.'); });
    return () => { cancelled = true; };
  }, [catalog.slug, ready]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    setError('');
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError('No se pudo copiar. Selecciona el enlace y cópialo a mano.');
    }
  };

  const handlePoster = async () => {
    setError('');
    setBuildingPoster(true);
    try {
      (await buildCatalogPoster(catalog)).save(`cartel-${catalog.slug}.pdf`);
    } catch {
      setError('No se pudo crear el cartel.');
    } finally {
      setBuildingPoster(false);
    }
  };

  const shareText = `Mira ${catalog.tipo === 'carta' ? 'la carta' : 'el catálogo'} de ${catalog.titulo}: ${url}`;

  return (
    <section className="bg-white rounded-xl border border-[#c3c5d9]/30 shadow-xs p-5 space-y-4" aria-label="Compartir">
      <h2 className="font-display text-sm font-extrabold text-[#191b25] flex items-center gap-2">
        <QrCode className="w-4 h-4 text-[#003ec7]" /> Compartir con código QR
      </h2>

      {!ready ? (
        <p className="text-xs text-[#434656]">
          {!catalog.published_at
            ? `Publica tu ${noun} para obtener su código QR.`
            : `Tu ${noun} está oculto al público. Marca «Mostrar mi catálogo al público» y guarda para obtener el código QR.`}
        </p>
      ) : (
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
          <div className="w-44 h-44 shrink-0 rounded-xl border border-[#c3c5d9]/50 bg-white flex items-center justify-center overflow-hidden">
            {qr ? <img src={qr} alt={`Código QR de ${url}`} className="w-full h-full" /> : <Loader2 className="w-5 h-5 animate-spin text-slate-400" />}
          </div>

          <div className="space-y-3 min-w-0 w-full">
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1.5 font-mono text-xs font-bold text-[#003ec7] break-all hover:underline">
              {url} <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
              <button type="button" onClick={handlePoster} disabled={buildingPoster} className={buttonClass}>
                {buildingPoster ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />} Descargar cartel (PDF)
              </button>
              {qr && (
                <a href={qr} download={`qr-${catalog.slug}.png`} className={buttonClass}>
                  <ImageDown className="w-4 h-4" /> Descargar QR (imagen)
                </a>
              )}
              <button type="button" onClick={handleCopy} className={buttonClass}>
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? 'Enlace copiado' : 'Copiar enlace'}
              </button>
              <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className={buttonClass}>
                <MessageCircle className="w-4 h-4" /> Enviar por WhatsApp
              </a>
            </div>

            <p className="text-[11px] text-[#737688]">
              El código no cambia cuando actualizas productos o precios: solo pulsa Publicar y quien lo escanee verá lo nuevo. Deja de funcionar si cambias la dirección.
            </p>
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
    </section>
  );
};
