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
  /** Quando voltou do resumo para o aviso; 0 na primeira vez. */
  const [returned, setReturned] = useState(0);

  const online = useOnline();
  const [warning, setWarning] = useState('');

  // Saiu da tela: microfone e voz desligam.
  useEffect(() => () => active.current?.dispose(), []);
  useEffect(() => {
    if (!online) return;
    let gone = false;
    setWarning('');
    setStatus(undefined);
    void conversation.status().then((found) => !gone && setStatus(found));
    return () => void (gone = true);
  }, [online]);

  /** Cada chamada pede a própria autorização: ligar de novo volta ao aviso. */
  function again() {
    setCurrent(undefined);
    setReturned(Date.now());
  }

  /** Confere antes de abrir voz e microfone. */
  function connect() {
    // O segundo toque de um toque duplo em Ligar de novo não autoriza nada.
    if (Date.now() - returned < 600) return;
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
    return <Running {...current} course={course.id} again={again} />;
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
      <Title focus={returned > 0}>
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
      {warning && <p role="alert">{warning}</p>}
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
}: {
  call: Call;
  callId: string;
  course: CourseId;
  again(): void;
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
    />
  );
}
