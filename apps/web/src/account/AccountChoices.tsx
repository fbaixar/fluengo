// O que se marca ao criar a conta: 18 anos ou mais (obrigatório) e novidades por e-mail (opcional).
import type { Ref } from 'react';
import { copy } from '../language/messages/legal.ts';

/** Muda quando o texto das novidades mudar de sentido. */
export const marketingTextVersion = '2026-12-30';

export function MarketingBox({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flu-account-checkbox">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{copy().queroNovidades}</span>
    </label>
  );
}

export function AccountChoices({
  adult,
  adultMissing,
  adultRef,
  marketing,
  disabled,
  onAdult,
  onMarketing,
}: {
  adult: boolean;
  adultMissing: boolean;
  adultRef: Ref<HTMLInputElement>;
  marketing: boolean;
  disabled: boolean;
  onAdult: (next: boolean) => void;
  onMarketing: (next: boolean) => void;
}) {
  return (
    <>
      <label className="flu-account-checkbox">
        <input
          ref={adultRef}
          type="checkbox"
          required
          checked={adult}
          disabled={disabled}
          aria-invalid={adultMissing || undefined}
          aria-describedby={adultMissing ? 'register-adult-error' : undefined}
          onChange={(event) => onAdult(event.target.checked)}
        />
        <span>{copy().tenho18}</span>
      </label>
      {adultMissing && (
        <p id="register-adult-error" role="alert" className="flu-account-field-error">
          {copy().marque18}
        </p>
      )}
      <MarketingBox checked={marketing} disabled={disabled} onChange={onMarketing} />
    </>
  );
}
