import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  LEGAL_DATE,
  LEGAL_VERSION,
  LegalSection,
  PRIVACY_SECTIONS,
  PRIVACY_TITLE,
  TERMS_SECTIONS,
  TERMS_TITLE,
} from '../legal/content';

export type LegalKind = 'privacy' | 'terms';

const DOCS: Record<LegalKind, { tab: string; title: string; sections: LegalSection[] }> = {
  privacy: { tab: 'Política de datos', title: PRIVACY_TITLE, sections: PRIVACY_SECTIONS },
  terms: { tab: 'Términos de uso', title: TERMS_TITLE, sections: TERMS_SECTIONS },
};

interface LegalModalProps {
  initial: LegalKind;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ initial, onClose }) => {
  const [kind, setKind] = useState<LegalKind>(initial);
  const doc = DOCS[kind];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={doc.title}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-brand-navy/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] bg-white rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100">
          <div className="flex gap-1">
            {(Object.keys(DOCS) as LegalKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                  kind === k ? 'bg-brand-primary text-white' : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                {DOCS[k].tab}
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-2 text-slate-400 hover:text-slate-700 rounded-md">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 text-sm text-slate-600 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-brand-navy">{doc.title}</h2>
            <p className="text-xs text-slate-400 mt-1">Versión {LEGAL_VERSION} · {LEGAL_DATE}</p>
          </div>
          {doc.sections.map((s) => (
            <section key={s.title} className="space-y-2">
              <h3 className="font-bold text-brand-navy">{s.title}</h3>
              {s.paragraphs?.map((p) => <p key={p}>{p}</p>)}
              {s.items && (
                <ul className="list-disc pl-5 space-y-1">
                  {s.items.map((i) => <li key={i}>{i}</li>)}
                </ul>
              )}
              {s.after?.map((p) => <p key={p}>{p}</p>)}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
