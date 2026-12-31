import type { LearnerLocale } from '@fluengo/contracts';
import { useEffect, useRef, useState } from 'react';
import './language.css';

export interface LanguageSwitchProps {
  /** Idioma que a pessoa fala agora. */
  current: LearnerLocale;
  /** Chamado só depois de confirmar a troca. */
  onChange: (next: LearnerLocale) => void;
}

const otherOf = (locale: LearnerLocale): LearnerLocale => (locale === 'pt-BR' ? 'es-CO' : 'pt-BR');

const languageName: Record<LearnerLocale, string> = {
  'pt-BR': 'Português',
  'es-CO': 'Español',
  'en-US': 'English',
};

const text = {
  'pt-BR': {
    group: 'Idioma que você fala',
    change: 'Trocar idioma',
    other: 'espanhol',
    confirm: (other: string) => `Trocar para ${other}? O progresso de cada curso fica guardado.`,
    confirmButton: 'Trocar',
    cancel: 'Cancelar',
    confirmGroup: 'Confirmar troca de idioma',
  },
  'es-CO': {
    group: 'Idioma que hablas',
    change: 'Cambiar idioma',
    other: 'portugués',
    confirm: (other: string) => `¿Cambiar a ${other}? El progreso de cada curso se guarda.`,
    confirmButton: 'Cambiar',
    cancel: 'Cancelar',
    confirmGroup: 'Confirmar cambio de idioma',
  },
} as const;

export function LanguageSwitch({ current, onChange }: LanguageSwitchProps) {
  const [confirming, setConfirming] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const t = text[current === 'en-US' ? 'pt-BR' : current];
  const next = otherOf(current);

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  return (
    <div className="lang-switch" lang={current} role="group" aria-label={t.group}>
      <span className="lang-switch__current" lang={current}>
        {languageName[current]}
      </span>
      <button
        ref={toggleRef}
        type="button"
        className="lang-switch__toggle"
        aria-expanded={confirming}
        onClick={() => setConfirming((open) => !open)}
      >
        {t.change}
      </button>
      {confirming && (
        <div className="lang-switch__confirm" role="group" aria-label={t.confirmGroup}>
          <p className="lang-switch__confirm-text" role="status">
            {t.confirm(t.other)}
          </p>
          <button
            ref={confirmRef}
            type="button"
            className="lang-switch__confirm-button"
            onClick={() => {
              setConfirming(false);
              toggleRef.current?.focus();
              onChange(next);
            }}
          >
            {t.confirmButton}
          </button>
          <button
            type="button"
            className="lang-switch__cancel"
            onClick={() => {
              setConfirming(false);
              toggleRef.current?.focus();
            }}
          >
            {t.cancel}
          </button>
        </div>
      )}
    </div>
  );
}
