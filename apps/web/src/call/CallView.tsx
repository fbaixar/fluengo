// A chamada em andamento: Flui na floresta, legenda grande e os controles.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import acenando from '../assets/flui-acenando.webp';
import pensando from '../assets/flui-pensando.webp';
import { Title } from '../ui/Title.tsx';
import type { Call, CallState, Notice } from './machine.ts';

const status: Record<CallState['phase'], string> = {
  idle: '',
  calling: 'Chamando…',
  speaking: 'O Flui está falando',
  listening: 'Ouvindo você',
  typing: 'Sua vez de escrever',
  thinking: 'O Flui está pensando',
  paused: 'Em pausa',
  ended: 'Chamada encerrada',
};

const notices: Record<NonNullable<Notice>, string> = {
  silence: 'Não ouvi nada. Toque quando quiser falar.',
  denied: 'Sem acesso ao microfone. Escreva a sua resposta.',
  unsupported: 'Este navegador não reconhece fala. Escreva a sua resposta.',
  background: 'A chamada parou enquanto você estava fora.',
  offline: 'Sem conexão. Confira a internet e tente de novo.',
  limit: 'O Flui precisa descansar um pouco.',
  unavailable: 'O Flui não conseguiu responder.',
};

/** O rosto muda por estado: pensativo, atento (inclinado, no CSS) ou falando com o bico. */
function Face({ phase }: { phase: CallState['phase'] }) {
  const src = phase === 'thinking' ? pensando : acenando;
  return (
    <span className="call-flui">
      <img src={src} alt="" />
      {phase === 'speaking' && <img className="call-jaw" src={src} alt="" />}
    </span>
  );
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Sem toque na tela ela apagaria no meio da conversa. Onde não houver, tudo segue. */
function useScreenAwake(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let lock: WakeLockSentinel | undefined;
    let gone = false;
    const ask = () => {
      if (document.hidden) return;
      void navigator.wakeLock
        ?.request('screen')
        .then((got) => {
          if (gone) void got.release();
          else lock = got;
        })
        .catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, [on]);
}

function Forest() {
  return (
    <svg className="call-forest" viewBox="0 0 320 180" preserveAspectRatio="xMidYMax slice">
      <circle className="call-sun" cx="262" cy="40" r="20" />
      <path className="call-far" d="M0 120Q70 70 150 112T320 96V180H0Z" />
      {[22, 62, 262, 300].map((x, i) => (
        <g className="call-tree" key={x} style={{ animationDelay: `${i * -0.7}s` }}>
          <path d={`M${x} ${62 + (i % 2) * 14}l24 46h-12l18 36h-60l18-36h-12Z`} />
          <rect x={x - 3} y="140" width="6" height="22" />
        </g>
      ))}
      <path className="call-near" d="M0 154Q90 132 180 156T320 146V180H0Z" />
    </svg>
  );
}

export function CallView({ call }: { call: Call }) {
  const state = useSyncExternalStore(call.subscribe, call.state);
  const [help, setHelp] = useState(false);
  const [translated, setTranslated] = useState(false);
  const [still, setStill] = useState(false);
  const [typed, setTyped] = useState('');
  const { phase, caption, suggestion, notice } = state;
  const typing = phase === 'typing';
  useScreenAwake(phase !== 'ended');
  // No celular Encerrar fica onde estava Ligar de novo: o segundo toque de um toque duplo não vale.
  const [openedAt] = useState(Date.now);
  const hangUp = () => {
    if (Date.now() - openedAt >= 600) call.hangUp();
  };
  const text = useRef<HTMLDivElement>(null);
  // Fala nova começa a ser lida do começo.
  useEffect(() => {
    if (text.current) text.current.scrollTop = 0;
  }, [caption]);

  useEffect(() => {
    const visibility = () => call.hidden(document.hidden);
    const leave = () => call.hidden(true);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', leave);
    };
  }, [call]);

  const toggle = (label: string, on: boolean, act: () => void, disabled = false) => (
    <button
      type="button"
      className="call-toggle"
      aria-pressed={on}
      disabled={disabled}
      onClick={act}
    >
      {label}
    </button>
  );

  return (
    <div className="call">
      <div className="call-head">
        <Title focus>
          Chamada com o Flui <small>Teste</small>
        </Title>
        <p>
          <span className="sr-only">Tempo restante: </span>
          {clock(state.secondsLeft)}
        </p>
      </div>

      <div className={`call-scene ${phase}${still ? ' still' : ''}`}>
        <div aria-hidden="true">
          <Forest />
          <span className="call-rings" />
          <Face phase={phase} />
        </div>
        <button
          type="button"
          className="pause"
          aria-pressed={still}
          onClick={() => setStill(!still)}
        >
          Pausar movimento
        </button>
      </div>

      <p className="call-status" role="status">
        {status[phase]}
        {state.muted && ' · microfone desligado'}
      </p>
      {/* Só este trecho rola: os botões ficam sempre à vista. */}
      <div className="call-text" ref={text} tabIndex={0} role="region" aria-label="Legenda">
        {notice && (
          <p className="call-notice" role="alert">
            {state.detail || notices[notice]}
          </p>
        )}
        {state.noVoice && (
          <p className="call-notice">Sem voz deste idioma no aparelho: acompanhe pela legenda.</p>
        )}

        <div className="call-caption" aria-live="polite">
          {caption && <p className="big">{caption.text}</p>}
          {caption && translated && <p>{caption.translation}</p>}
        </div>
        {help && suggestion && (
          <p className="call-help">
            Você pode responder: <strong>{suggestion.text}</strong>
            {translated && <span> ({suggestion.translation})</span>}
          </p>
        )}
        {state.heard && <p className="call-heard">Você: {state.heard}</p>}
        {import.meta.env.DEV && state.latencyMs !== null && (
          <p className="call-latency">Espera até a voz: {state.latencyMs} ms</p>
        )}
      </div>

      {typing && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            call.type(typed);
            setTyped('');
          }}
        >
          <label htmlFor="call-typed">Sua resposta</label>
          <input
            id="call-typed"
            value={typed}
            maxLength={500}
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
          />
          <button type="submit" className="btn primary">
            Enviar
          </button>
        </form>
      )}
      {phase === 'paused' && (
        <div className="call-resume">
          {state.canRetry && (
            <button type="button" className="btn primary" onClick={call.retry}>
              Tentar enviar de novo
            </button>
          )}
          <button
            type="button"
            className={state.canRetry ? 'btn' : 'btn primary'}
            onClick={call.resume}
          >
            Tocar para falar
          </button>
        </div>
      )}

      <div className="call-controls">
        {toggle('Me ajuda', help, () => setHelp(!help), !suggestion)}
        {toggle('Mais devagar', state.slow, call.toggleSlow)}
        {toggle('Tradução', translated, () => setTranslated(!translated))}
        {toggle('Mudo', state.muted, call.toggleMute)}
        <button type="button" className="call-end" onClick={hangUp}>
          Encerrar
        </button>
      </div>
    </div>
  );
}
