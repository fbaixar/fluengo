// Resumo da chamada: um pedido, e outra tentativa só por toque.
import {
  conversationPolicy,
  type ConversationMessage,
  type ConversationSummary,
  type CourseId,
} from '@fluengo/contracts';
import { useEffect, useState } from 'react';
import comemorando from '../assets/flui-comemorando.webp';
import { Title } from '../ui/Title.tsx';
import { CallFailure, conversation } from './api.ts';

interface Props {
  callId: string;
  course: CourseId;
  messages: ConversationMessage[];
  reason: 'user' | 'time' | 'turns';
  again(): void;
}

const reasons = {
  user: 'Você encerrou a chamada.',
  time: 'Os cinco minutos acabaram.',
  turns: 'A conversa chegou ao limite de falas.',
};

export function Summary({ callId, course, messages, reason, again }: Props) {
  const spoke = messages.some((message) => message.from === 'student');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ConversationSummary | string | null>(null);

  useEffect(() => {
    if (!spoke) return;
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 15_000);
    let gone = false;
    setResult(null);
    const body = { callId, course, messages: messages.slice(-conversationPolicy.maxMessages) };
    conversation.summary(body, controller.signal).then(
      (summary) => !gone && setResult(summary),
      (error: unknown) => {
        const message = error instanceof CallFailure ? error.message : '';
        if (!gone) setResult(message || 'Não deu para fazer o resumo agora.');
      },
    );
    return () => {
      gone = true;
      clearTimeout(deadline);
      controller.abort();
    };
  }, [attempt]);

  return (
    <div className="call-summary">
      <Title focus>Chamada encerrada</Title>
      <img src={comemorando} alt="" />
      <p>{reasons[reason]}</p>
      {!spoke && <p>Desta vez não houve falas para resumir.</p>}
      {spoke && result === null && <p role="status">Preparando o resumo…</p>}
      {typeof result === 'string' && (
        <>
          <p role="alert">{result}</p>
          <button type="button" className="btn" onClick={() => setAttempt(attempt + 1)}>
            Tentar o resumo de novo
          </button>
        </>
      )}
      {result && typeof result !== 'string' && (
        <>
          <h2>Para dizer melhor</h2>
          {result.corrections.length === 0 && <p>Nada a corrigir. Muito bem!</p>}
          {result.corrections.map((item) => (
            <dl key={item.said}>
              <dt>Você disse</dt>
              <dd>{item.said}</dd>
              <dt>Melhor assim</dt>
              <dd>{item.better}</dd>
              <dt>Por quê</dt>
              <dd>{item.why}</dd>
            </dl>
          ))}
          {result.words.length > 0 && (
            <>
              <h2>Palavras da conversa</h2>
              <ul>
                {result.words.map((item) => (
                  <li key={item.word}>
                    <strong>{item.word}</strong>: <span>{item.translation}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <button type="button" className="btn primary" onClick={again}>
        Ligar de novo
      </button>
    </div>
  );
}
