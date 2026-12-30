// Aviso antes de ligar, a chamada e o resumo.
import type { ConversationStatus, Course, CourseId } from '@fluengo/contracts';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import acenando from '../assets/flui-acenando.webp';
import { copy } from '../language/messages/call.ts';
import { Title } from '../ui/Title.tsx';
import { useOnline } from '../ui/useOnline.ts';
import { conversation } from './api.ts';
import { CallView } from './CallView.tsx';
import { createDeviceCall } from './device.ts';
import type { Call } from './machine.ts';
import { Summary } from './Summary.tsx';
import './call.css';

export function CallScreen({ course }: { course: Course }) {
  const [status, setStatus] = useState<ConversationStatus>();
  const [current, setCurrent] = useState<{ call: Call; callId: string }>();
  const active = useRef<Call>(undefined);

  const online = useOnline();
  const [warning, setWarning] = useState('');

  // Saiu da tela: microfone e voz desligam.
  useEffect(() => () => active.current?.dispose(), []);
  useEffect(() => {
    if (!online) return;
    let gone = false;
    setStatus(undefined);
    void conversation.status().then((found) => !gone && setStatus(found));
    return () => void (gone = true);
  }, [online]);

  /** Vale para a primeira chamada e para ligar de novo: confere antes de abrir voz e microfone. */
  function connect() {
    // Clique duplo: a chamada em andamento vale.
    const running = active.current?.state().phase;
    if (running && running !== 'ended') return;
    if (!navigator.onLine) return setWarning(copy().offline);
    if (!status?.enabled) return setWarning(copy().indisponivel);
    setWarning('');
    const next = createDeviceCall(course, status);
    active.current = next.call;
    // Dentro do toque: o Android só libera a voz assim.
    next.call.start();
    setCurrent(next);
  }

  if (current) {
    return <Running {...current} course={course.id} again={connect} warning={warning} />;
  }
  if (!online) {
    return (
      <>
        <Title>{copy().conversaTitulo}</Title>
        <p role="alert">{copy().offline}</p>
        <Link className="link" to="/praticar">
          {copy().voltarPraticar}
        </Link>
      </>
    );
  }
  if (!status) return <p role="status">{copy().carregando}</p>;
  if (!status.enabled) {
    return (
      <>
        <Title>{copy().conversaTitulo}</Title>
        <p>{copy().indisponivel}</p>
        <Link className="link" to="/praticar">
          {copy().voltarPraticar}
        </Link>
      </>
    );
  }
  return (
    <div className="call-intro">
      <Title>
        {copy().conversarTitulo} <small>{copy().teste}</small>
      </Title>
      <img src={acenando} alt="" />
      <p>{copy().faleAteCincoMinutos}</p>
      <h2>{copy().antesDeLigar}</h2>
      <ul>
        <li>{copy().avisoTranscricao}</li>
        <li>{copy().avisoGoogle}</li>
        <li>{copy().avisoDadosPessoais}</li>
        <li>{copy().avisoIdade}</li>
      </ul>
      <p>
        <strong>{copy().autorizacao}</strong>
      </p>
      <button type="button" className="btn primary" onClick={connect}>
        {copy().autorizarLigar}
      </button>
      <Link className="link" to="/praticar">
        {copy().agoraNao}
      </Link>
    </div>
  );
}

function Running({
  call,
  callId,
  course,
  again,
  warning,
}: {
  call: Call;
  callId: string;
  course: CourseId;
  again(): void;
  warning: string;
}) {
  const state = useSyncExternalStore(call.subscribe, call.state);
  if (state.phase !== 'ended') return <CallView key={callId} call={call} />;
  return (
    <Summary
      key={callId}
      callId={callId}
      course={course}
      messages={call.messages()}
      reason={state.endReason!}
      again={again}
      warning={warning}
    />
  );
}
