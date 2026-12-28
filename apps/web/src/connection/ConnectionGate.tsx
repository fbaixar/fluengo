// Atividade só começa com internet; se a conexão cair, pausa sem perder o que já estava na tela.
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { Flui } from '../ui/Flui.tsx';
import { useConnection, useConnectionText } from './ConnectionProvider.tsx';
import { ConnectionRequired } from './ConnectionScreen.tsx';

function PausedNotice() {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const restore = useRef<HTMLElement | null>(null);
  const { status, probing, check } = useConnection();
  const { locale, text } = useConnectionText();
  const server = status === 'server';

  useEffect(() => {
    const active = document.activeElement;
    restore.current = active instanceof HTMLElement ? active : null;
    headingRef.current?.focus();
    return () => {
      if (restore.current?.isConnected) restore.current.focus();
      restore.current = null;
    };
  }, []);

  return (
    <div className="conn-pause-overlay" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <section className="conn-card" lang={locale}>
        <Flui pose="pensando" />
        <h2 id={titleId} ref={headingRef} tabIndex={-1}>
          {server ? text.serverPauseTitle : text.pauseTitle}
        </h2>
        <p>{server ? text.serverPauseBody : text.pauseBody}</p>
        <p className="conn-hint">{text.pauseSaved}</p>
        <p className="conn-hint">{server ? text.serverAuto : text.offlineAuto}</p>
        <button
          type="button"
          className="btn primary"
          disabled={probing}
          onClick={() => void check(true)}
        >
          {probing ? text.retrying : text.retry}
        </button>
      </section>
    </div>
  );
}

export function ConnectionPause({ children }: { children: ReactNode }) {
  const { online } = useConnection();
  const paused = !online;
  const block = (event: ReactMouseEvent | ReactKeyboardEvent) => {
    if (!paused) return;
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <div className="conn-pause-wrap">
      <div
        className="conn-pause-content"
        {...(paused ? { inert: true, 'aria-hidden': true } : {})}
        onClickCapture={block}
        onKeyDownCapture={block}
      >
        {children}
      </div>
      {paused && <PausedNotice />}
    </div>
  );
}

export function ActivityGate({ children }: { children: ReactNode }) {
  const { online } = useConnection();
  const [started, setStarted] = useState(online);
  useEffect(() => {
    if (online) setStarted(true);
  }, [online]);
  const active = started || online;
  if (!active) return <ConnectionRequired />;
  return <ConnectionPause>{children}</ConnectionPause>;
}
