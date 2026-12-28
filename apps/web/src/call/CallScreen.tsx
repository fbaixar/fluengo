// Aviso antes de ligar, a chamada e o resumo.
import type { ConversationStatus, CourseId } from '@fluengo/contracts';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import acenando from '../assets/flui-acenando.webp';
import { Title } from '../ui/Title.tsx';
import { conversation } from './api.ts';
import { CallView } from './CallView.tsx';
import { createDeviceCall } from './device.ts';
import type { Call } from './machine.ts';
import { Summary } from './Summary.tsx';
import './call.css';

export function CallScreen({ course }: { course: CourseId }) {
  const [status, setStatus] = useState<ConversationStatus>();
  const [current, setCurrent] = useState<{ call: Call; callId: string }>();
  const active = useRef<Call>(undefined);

  useEffect(() => {
    let gone = false;
    void conversation.status().then((found) => !gone && setStatus(found));
    return () => {
      gone = true;
      // Saiu da tela: microfone e voz desligam.
      active.current?.dispose();
    };
  }, []);

  function connect() {
    // Clique duplo: a chamada em andamento vale.
    const running = active.current?.state().phase;
    if (!status || (running && running !== 'ended')) return;
    const next = createDeviceCall(course, status);
    active.current = next.call;
    // Dentro do toque: o Android só libera a voz assim.
    next.call.start();
    setCurrent(next);
  }

  if (current) return <Running {...current} course={course} again={connect} />;
  if (!status) return <p role="status">Carregando…</p>;
  if (!status.enabled) {
    return (
      <>
        <Title>Conversa com o Flui</Title>
        <p>A chamada de voz não está disponível agora.</p>
        <Link className="link" to="/praticar">
          Voltar para Praticar
        </Link>
      </>
    );
  }
  return (
    <div className="call-intro">
      <Title>
        Conversar com o Flui <small>Teste</small>
      </Title>
      <img src={acenando} alt="" />
      <p>Fale sobre o que quiser, por até 5 minutos. Há um pequeno atraso entre as falas.</p>
      <h2>Antes de ligar</h2>
      <ul>
        <li>O navegador pode enviar a sua voz a um servidor para transcrever.</li>
        <li>
          O texto vai para a IA do Google, que pode usá-lo para melhorar os produtos dela. Pessoas
          podem revisar o que foi enviado.
        </li>
        <li>Não diga nem escreva dados pessoais.</li>
        <li>Só para maiores de 18 anos, como pedem os termos da IA.</li>
      </ul>
      <button type="button" className="btn primary" onClick={connect}>
        Entendi, ligar
      </button>
      <Link className="link" to="/praticar">
        Agora não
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
