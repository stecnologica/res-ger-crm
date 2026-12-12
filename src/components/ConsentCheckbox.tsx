import React, { useState } from 'react';
import { LegalKind, LegalModal } from './LegalModal';

interface ConsentCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** account: quien crea su cuenta. customer: el negocio que registra a un cliente suyo. */
  variant: 'account' | 'customer';
}

const LinkButton: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button type="button" onClick={onClick} className="font-semibold text-brand-primary hover:underline">
    {children}
  </button>
);

export const ConsentCheckbox: React.FC<ConsentCheckboxProps> = ({ checked, onChange, variant }) => {
  const [open, setOpen] = useState<LegalKind | null>(null);

  return (
    <>
      <label className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed cursor-pointer">
        <input
          type="checkbox"
          required
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 w-4 h-4 shrink-0 cursor-pointer accent-[#003ec7]"
        />
        {variant === 'account' ? (
          <span>
            Acepto la <LinkButton onClick={() => setOpen('privacy')}>Política de Tratamiento de Datos</LinkButton> y los{' '}
            <LinkButton onClick={() => setOpen('terms')}>Términos de Uso</LinkButton>.
          </span>
        ) : (
          <span>
            Confirmo que este cliente autorizó el tratamiento de sus datos personales (
            <LinkButton onClick={() => setOpen('privacy')}>Política de Tratamiento de Datos</LinkButton>).
          </span>
        )}
      </label>
      {open && <LegalModal initial={open} onClose={() => setOpen(null)} />}
    </>
  );
};
