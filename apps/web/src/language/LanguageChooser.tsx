import type { LearnerLocale } from '@fluengo/contracts';
import { useEffect, useId, useRef, useState } from 'react';
import flui from '../assets/flui-acenando.webp';
import logoDark from '../assets/logo-escuro.svg';
import logo from '../assets/logo.svg';
import { reducedMotion } from '../ui/motion.ts';
import { englishEnabled, italianUiEnabled, isLearnerLocale } from './device.ts';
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

const options = [
  { locale: 'pt-BR', label: 'Falo português', bubble: 'Oi!', hint: 'Sugerido para você' },
  { locale: 'es-CO', label: 'Hablo español', bubble: '¡Hola!', hint: 'Sugerido para ti' },
  { locale: 'it-IT', label: 'Parlo italiano', bubble: 'Ciao!', hint: 'Consigliato per te' },
  { locale: 'en-US', label: 'I speak English', bubble: 'Hello!', hint: 'Suggested for you' },
] as const satisfies readonly {
  locale: LearnerLocale;
  label: string;
  bubble: string;
  hint: string;
}[];

const greetings: Record<LearnerLocale, string> = {
  'pt-BR': 'Oi!',
  'es-CO': '¡Hola!',
  'it-IT': 'Ciao!',
  'en-US': 'Hello!',
};

const goCalls: Record<LearnerLocale, string> = {
  'pt-BR': 'Vamos!',
  'es-CO': '¡Vamos!',
  'it-IT': 'Andiamo!',
  'en-US': 'Let’s go!',
};

const pauseLabel = 'Pausar animações / Pausar animaciones';
const GO_DELAY_MS = 360;
const GREETING_WINDOW_MS = 450;

interface Speech {
  locale: LearnerLocale;
  kind: 'hello' | 'go';
  count: number;
}

function Tree({
  x,
  y,
  scale,
  palm = false,
}: {
  x: number;
  y: number;
  scale: number;
  palm?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className="lang-tree">
        <ellipse className="lang-tree-shadow" cx="0" cy="2" rx="27" ry="5" />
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
    </g>
  );
}

/** Retrato: árvores inteiras na faixa de baixo, cada tronco apoiado no relevo. */
function PortraitForest() {
  return (
    <svg
      className="lang-landscape__portrait"
      viewBox="0 0 350 200"
      preserveAspectRatio="xMidYMax slice"
      focusable="false"
    >
      <path className="lang-hill lang-hill--far" d="M0 152Q84 116 172 140T350 126V200H0Z" />
      <path
        className="lang-hill lang-hill--near"
        d="M0 176C40 166 78 161 128 169C165 176 195 171 235 170C275 168 305 161 350 164V200H0Z"
      />
      <Tree x={34} y={170} scale={0.62} />
      <Tree x={78} y={164} scale={0.42} />
      <Tree x={125} y={170} scale={0.55} />
      <Tree x={172} y={174} scale={0.4} palm />
      <Tree x={218} y={172} scale={0.45} />
      <Tree x={268} y={168} scale={0.58} palm />
      <Tree x={318} y={164} scale={0.46} />
      <path className="lang-hill lang-hill--front" d="M0 195Q88 179 176 191T350 185V200H0Z" />
    </svg>
  );
}

/** Tela larga: mais árvores, cada uma na sua altura do relevo. */
function WideForest() {
  return (
    <svg
      className="lang-landscape__wide"
      viewBox="0 0 1000 240"
      preserveAspectRatio="xMidYMax slice"
      focusable="false"
    >
      <path
        className="lang-hill lang-hill--far"
        d="M0 176Q130 124 250 152T510 132T770 150T1000 124V240H0Z"
      />
      <path
        className="lang-hill lang-hill--near"
        d="M0 208C90 196 150 190 235 202C310 214 360 210 430 202C510 192 570 198 650 208C730 218 790 206 860 198C915 192 960 198 1000 200V240H0Z"
      />
      <Tree x={58} y={204} scale={0.98} />
      <Tree x={132} y={196} scale={0.68} />
      <Tree x={218} y={204} scale={0.78} palm />
      <Tree x={306} y={213} scale={0.84} />
      <Tree x={392} y={208} scale={1.02} />
      <Tree x={474} y={200} scale={0.62} palm />
      <Tree x={556} y={204} scale={0.7} />
      <Tree x={638} y={209} scale={0.9} />
      <Tree x={724} y={215} scale={0.75} palm />
      <Tree x={806} y={210} scale={0.78} />
      <Tree x={886} y={200} scale={0.9} />
      <Tree x={946} y={201} scale={0.62} palm />
      <path
        className="lang-hill lang-hill--front"
        d="M0 230Q180 218 360 226T720 224T1000 220V240H0Z"
      />
    </svg>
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
  const [speech, setSpeech] = useState<Speech | null>(null);
  const [chosen, setChosen] = useState<LearnerLocale | null>(null);
  const lastGreeting = useRef<{ locale: LearnerLocale; at: number } | null>(null);
  const decided = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const paused = pausedProp ?? ownPaused;
  const active = speech?.locale ?? null;
  const count = speech?.count ?? 0;

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const togglePause = () => {
    const next = !paused;
    if (pausedProp === undefined) setOwnPaused(next);
    onPauseChange?.(next);
  };

  /** Vários eventos do mesmo toque (pointer, touch, foco) viram uma saudação só. */
  const greet = (locale: LearnerLocale) => {
    if (decided.current) return;
    const now = Date.now();
    const previous = lastGreeting.current;
    if (previous?.locale === locale && now - previous.at < GREETING_WINDOW_MS) return;
    lastGreeting.current = { locale, at: now };
    setSpeech((current) => ({ locale, kind: 'hello', count: (current?.count ?? 0) + 1 }));
  };

  const choose = (locale: LearnerLocale) => {
    if (decided.current) return;
    decided.current = true;
    setChosen(locale);
    lastGreeting.current = { locale, at: Date.now() };
    setSpeech((current) => ({ locale, kind: 'go', count: (current?.count ?? 0) + 1 }));
    if (reducedMotion() || paused) {
      onChoose(locale);
      return;
    }
    timer.current = setTimeout(() => {
      timer.current = undefined;
      onChoose(locale);
    }, GO_DELAY_MS);
  };

  return (
    <section
      className={`lang-chooser${paused ? ' still' : ''}`}
      aria-labelledby={headingId}
      data-active={active ?? undefined}
      data-speech={speech?.kind}
    >
      <div className="lang-forest" aria-hidden="true">
        <span className="lang-sun" />
        <div className="lang-landscape" key={count}>
          <PortraitForest />
          <WideForest />
        </div>
        <span className="lang-leaf lang-leaf--1" />
        <span className="lang-leaf lang-leaf--2" />
        <span className="lang-leaf lang-leaf--3" />
        <span className="lang-leaf lang-leaf--4" />
      </div>

      <div className="lang-chooser__inner">
        <header className="lang-top">
          <span className="logo lang-logo" role="img" aria-label="Fluengo">
            <img src={logo} alt="" aria-hidden="true" />
            <img src={logoDark} alt="" aria-hidden="true" />
          </span>
          <button
            type="button"
            className="pause lang-pause"
            aria-label={pauseLabel}
            title={pauseLabel}
            aria-pressed={paused}
            onClick={togglePause}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              {paused ? (
                <path d="M7 5v14l12-7Z" fill="currentColor" />
              ) : (
                <>
                  <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
                  <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
                </>
              )}
            </svg>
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
          <p
            className={`lang-greeting${speech?.kind === 'go' ? ' is-go' : ''}`}
            lang={speech?.locale}
            role="status"
            aria-live="polite"
            aria-atomic="true"
            style={
              speech ? { animationName: speech.count % 2 ? 'lang-pop-a' : 'lang-pop-b' } : undefined
            }
          >
            {speech
              ? speech.kind === 'go'
                ? goCalls[speech.locale]
                : greetings[speech.locale]
              : ''}
          </p>
        </div>

        <h1 id={headingId} className="lang-question">
          <span lang="pt-BR">Qual idioma você fala?</span>
          <span lang="es-CO">¿Qué idioma hablas?</span>
          {englishEnabled() && <span lang="en-US">Which language do you speak?</span>}
          {italianUiEnabled() && <span lang="it-IT">Che lingua parli?</span>}
        </h1>

        <div className="lang-options" role="group" aria-labelledby={headingId}>
          {options
            .filter((option) => isLearnerLocale(option.locale))
            .map((option) => {
              const isChosen = chosen === option.locale;
              return (
                <button
                  key={option.locale}
                  type="button"
                  lang={option.locale}
                  className="lang-option"
                  data-suggested={suggested === option.locale ? 'true' : undefined}
                  data-chosen={isChosen ? 'true' : undefined}
                  onFocus={() => greet(option.locale)}
                  onPointerEnter={() => greet(option.locale)}
                  onPointerDown={() => greet(option.locale)}
                  onTouchStart={() => greet(option.locale)}
                  onClick={() => choose(option.locale)}
                >
                  <span className="lang-option__art" aria-hidden="true">
                    <span className="lang-bubble" lang={option.locale}>
                      {option.bubble}
                    </span>
                    <span className="lang-art-mark" />
                  </span>
                  <span className="lang-option__copy">
                    <span className="lang-option__label">{option.label}</span>
                    {suggested === option.locale && (
                      <span className="lang-option__hint" lang={option.locale}>
                        {option.hint}
                      </span>
                    )}
                  </span>
                  {isChosen && (
                    <span className="lang-option__check" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
        </div>

        <p className="lang-note">
          <span lang="pt-BR">Você pode trocar depois no seu perfil.</span>
          <span lang="es-CO">Puedes cambiarlo después en tu perfil.</span>
          {englishEnabled() && <span lang="en-US">You can change it later in your profile.</span>}
          {italianUiEnabled() && <span lang="it-IT">Puoi cambiarla più tardi dal profilo.</span>}
        </p>
      </div>
    </section>
  );
}
