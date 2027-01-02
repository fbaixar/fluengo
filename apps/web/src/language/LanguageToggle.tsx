// Troca de idioma sempre à mão, no topo. O progresso de cada curso continua guardado.
import type { LearnerLocale } from '@fluengo/contracts';
import { useLocation, useNavigate } from 'react-router';
import { isLearnerLocale } from './device.ts';
import { isAccountRoute, useLanguage } from './LanguageProvider.tsx';
import './language.css';

const options: { locale: LearnerLocale; short: string; name: string }[] = [
  { locale: 'pt-BR', short: 'PT', name: 'Português' },
  { locale: 'es-CO', short: 'ES', name: 'Español' },
  { locale: 'it-IT', short: 'IT', name: 'Italiano' },
  { locale: 'en-US', short: 'EN', name: 'English' },
];

export function LanguageToggle() {
  const { locale, setLocale } = useLanguage();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const change = (next: LearnerLocale) => {
    // Tocar no idioma atual também é escolher: a detecção pelo país não passa por cima.
    setLocale(next);
    if (next === locale) return;
    // O curso aberto é de outro público; nas telas de conta e nos textos legais, fica onde está.
    if (!isAccountRoute(pathname)) void navigate('/idiomas');
  };

  return (
    <div className="lang-toggle" role="group" aria-label={locale === 'it-IT' ? 'Lingua' : 'Idioma'}>
      {options
        .filter((option) => isLearnerLocale(option.locale))
        .map((option) => (
          <button
            key={option.locale}
            type="button"
            lang={option.locale}
            // O nome para o leitor de tela precisa conter o texto visível.
            aria-label={`${option.short}, ${option.name}`}
            title={option.name}
            aria-pressed={option.locale === locale}
            onClick={() => change(option.locale)}
          >
            <img src={`/flags/${option.locale.slice(-2)}.svg`} alt="" width="22" height="16" />
            {option.short}
          </button>
        ))}
    </div>
  );
}
