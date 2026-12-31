import type { LearnerLocale } from '@fluengo/contracts';
import { useEffect, useRef, useState } from 'react';
import { englishEnabled } from './device.ts';
import './language.css';

export interface LanguageSwitchProps {
  /** Idioma que a pessoa fala agora. */
  current: LearnerLocale;
  /** Chamado só depois de confirmar a troca. */
  onChange: (next: LearnerLocale) => void;
}

/** Idiomas para os quais dá para trocar; sem o inglês, sempre um só. */
const othersOf = (locale: LearnerLocale): LearnerLocale[] =>
  (['pt-BR', 'es-CO', 'en-US'] as const).filter(
    (other) => other !== locale && (other !== 'en-US' || englishEnabled()),
  );

const languageName: Record<LearnerLocale, string> = {
  'pt-BR': 'Português',
  'es-CO': 'Español',
  'en-US': 'English',
};

const text = {
  'pt-BR': {
    group: 'Idioma que você fala',
    change: 'Trocar idioma',
    confirm: (other: string) => `Trocar para ${other}? O progresso de cada curso fica guardado.`,
    confirmButton: 'Trocar',
    cancel: 'Cancelar',
    confirmGroup: 'Confirmar troca de idioma',
  },
  'es-CO': {
    group: 'Idioma que hablas',
    change: 'Cambiar idioma',
    confirm: (other: string) => `¿Cambiar a ${other}? El progreso de cada curso se guarda.`,
    confirmButton: 'Cambiar',
    cancel: 'Cancelar',
    confirmGroup: 'Confirmar cambio de idioma',
  },
  'en-US': {
    group: 'Language you speak',
    change: 'Change language',
    confirm: (other: string) => `Switch to ${other}? Your progress in each course is saved.`,
    confirmButton: 'Switch',
    cancel: 'Cancel',
    confirmGroup: 'Confirm language change',
  },
} as const;

const otherNames: Record<LearnerLocale, Record<LearnerLocale, string>> = {
  'pt-BR': { 'pt-BR': 'português', 'es-CO': 'espanhol', 'en-US': 'inglês' },
  'es-CO': { 'pt-BR': 'portugués', 'es-CO': 'español', 'en-US': 'inglés' },
  'en-US': { 'pt-BR': 'Portuguese', 'es-CO': 'Spanish', 'en-US': 'English' },
};

export function LanguageSwitch({ current, onChange }: LanguageSwitchProps) {
  const [confirming, setConfirming] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const t = text[current];
  const others = othersOf(current);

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
            {t.confirm(others.map((other) => otherNames[current][other]).join(' / '))}
          </p>
          {others.map((next, index) => (
            <button
              key={next}
              ref={index === 0 ? confirmRef : undefined}
              type="button"
              className="lang-switch__confirm-button"
              onClick={() => {
                setConfirming(false);
                toggleRef.current?.focus();
                onChange(next);
              }}
            >
              {others.length > 1 ? `${t.confirmButton}: ${languageName[next]}` : t.confirmButton}
            </button>
          ))}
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
