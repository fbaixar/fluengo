import type { LearnerLocale } from '@fluengo/contracts';
import { useId, useState } from 'react';
import flui from '../assets/flui-acenando.webp';
import logoDark from '../assets/logo-escuro.svg';
import logo from '../assets/logo.svg';
import './language.css';

export interface LanguageChooserProps {
  /** Idioma sugerido pelo aparelho. Só pré-destaca; não é escolha. */
  suggested?: LearnerLocale | null;
  /** Chamado quando a pessoa escolhe (toque, clique ou Enter/Espaço). */
  onChoose: (locale: LearnerLocale) => void;
  /** Pausa controlada por props; sem ela, o botão da tela cuida disso. */
  paused?: boolean;
  onPauseChange?: (paused: boolean) => void;
}

const options: readonly { locale: LearnerLocale; label: string }[] = [
  { locale: 'pt-BR', label: 'Falo português' },
  { locale: 'es-CO', label: 'Hablo español' },
];

const greetings: Record<LearnerLocale, string> = {
  'pt-BR': 'Oi!',
  'es-CO': '¡Hola!',
};

function Tree({ x, scale, palm = false }: { x: number; scale: number; palm?: boolean }) {
  return (
    <g className="lang-tree" transform={`translate(${x} 260) scale(${scale})`}>
      <path className="lang-trunk" d="M-7 0Q2-45-5-105H5Q13-44 8 0Z" />
      {palm ? (
        <g transform="translate(0 -102)">
          {[-78, -36, 0, 42, 84].map((angle) => (
            <path
              key={angle}
              className={angle % 2 ? 'lang-leaf-1' : 'lang-leaf-2'}
              transform={`rotate(${angle})`}
              d="M0 4Q-20-46 12-64Q7-52 13-38L6-39L13-30Q13-8 0 4Z"
            />
          ))}
        </g>
      ) : (
        <g transform="translate(0 -60)">
          <path
            className="lang-canopy-1"
            d="M0-92Q24-77 36-36L25-38Q48-17 50 7Q2 64-50 7Q-46-17-25-36L-35-34Q-24-74 0-92Z"
          />
          <path
            className="lang-canopy-2"
            d="M0-92Q22-76 31-40Q5-22-34-36Q-25-72 0-92ZM-29-27Q-9-18 17-25Q-8 8-47 7Q-42-10-29-27Z"
          />
          <path className="lang-canopy-3" d="M0-92Q-8-79-10-63L-25-56Q-16-80 0-92Z" />
        </g>
      )}
    </g>
  );
}

export function LanguageChooser({
  suggested = null,
  onChoose,
  paused: pausedProp,
  onPauseChange,
}: LanguageChooserProps) {
  const headingId = useId();
  const [ownPaused, setOwnPaused] = useState(false);
  const [preview, setPreview] = useState<{ locale: LearnerLocale; count: number } | null>(null);
  const paused = pausedProp ?? ownPaused;
  const active = preview?.locale ?? null;
  const count = preview?.count ?? 0;

  const togglePause = () => {
    const next = !paused;
    if (pausedProp === undefined) setOwnPaused(next);
    onPauseChange?.(next);
  };

  const showGreeting = (locale: LearnerLocale) => {
    setPreview((current) => ({
      locale,
      count: current?.locale === locale ? current.count + 1 : (current?.count ?? 0) + 1,
    }));
  };

  return (
    <section
      className={`lang-chooser${paused ? ' still' : ''}`}
      aria-labelledby={headingId}
      data-active={active ?? undefined}
    >
      <div className="lang-forest" aria-hidden="true">
        <span className="lang-sun" />
        <svg
          className="lang-hills"
          viewBox="0 0 360 300"
          preserveAspectRatio="xMidYMax slice"
          focusable="false"
        >
          <path className="lang-hill lang-hill--far" d="M0 210Q75 130 165 185T360 158V300H0Z" />
          <path className="lang-hill lang-hill--near" d="M0 254Q82 190 172 233T360 214V300H0Z" />
        </svg>
        <svg
          className="lang-trees"
          viewBox="0 0 360 280"
          preserveAspectRatio="xMidYMax slice"
          key={count}
          focusable="false"
        >
          <Tree x={30} scale={1.12} />
          <Tree x={326} scale={1.28} palm />
          <Tree x={82} scale={0.68} />
          <Tree x={286} scale={0.76} />
          <Tree x={186} scale={0.5} />
          <Tree x={132} scale={0.44} palm />
        </svg>
        <span className="lang-leaf lang-leaf--1" />
        <span className="lang-leaf lang-leaf--2" />
        <span className="lang-leaf lang-leaf--3" />
        <span className="lang-leaf lang-leaf--4" />
      </div>

      <div className="lang-chooser__inner">
        <header className="lang-top">
          <div className="logo lang-logo">
            <img src={logo} alt="Fluengo" />
            <img src={logoDark} alt="Fluengo" />
          </div>
          <button
            type="button"
            className="pause lang-pause"
            aria-pressed={paused}
            onClick={togglePause}
          >
            Pausar animações
          </button>
        </header>

        <div className="lang-host">
          <div
            className={`flui acenando lang-flui${active ? ' is-greeting' : ''}`}
            aria-hidden="true"
            key={`flui-${count}`}
          >
            <span className="sprite">
              <img alt="" src={flui} />
              <span className="wing">
                <img alt="" src={flui} />
              </span>
              <span className="blink" />
            </span>
          </div>
          {active && (
            <p className="lang-greeting" lang={active} role="status" key={`greeting-${count}`}>
              {greetings[active]}
            </p>
          )}
        </div>

        <h1 id={headingId} className="lang-question">
          <span lang="pt-BR">Qual idioma você fala?</span>
          <span lang="es-CO">¿Qué idioma hablas?</span>
        </h1>

        <div className="lang-options" role="group" aria-labelledby={headingId}>
          {options.map(({ locale, label }) => (
            <button
              key={locale}
              type="button"
              lang={locale}
              className="lang-option"
              data-suggested={suggested === locale ? 'true' : undefined}
              onFocus={() => showGreeting(locale)}
              onPointerEnter={() => showGreeting(locale)}
              onPointerDown={() => showGreeting(locale)}
              onTouchStart={() => showGreeting(locale)}
              onClick={() => {
                showGreeting(locale);
                onChoose(locale);
              }}
            >
              <span className="lang-option__label">{label}</span>
              {suggested === locale && <span className="lang-option__hint">Sugerido</span>}
            </button>
          ))}
        </div>

        <p className="lang-note">
          <span lang="pt-BR">Você pode trocar depois no seu perfil.</span>
          <span lang="es-CO">Puedes cambiarlo después en tu perfil.</span>
        </p>
      </div>
    </section>
  );
}
