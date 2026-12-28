// Resumo da chamada: um pedido, e outra tentativa só por toque.
import {
  conversationPolicy,
  type ConversationMessage,
  type ConversationSummary,
  type CourseId,
} from '@fluengo/contracts';
import { useEffect, useState } from 'react';
import comemorando from '../assets/flui-comemorando.webp';
import { copy } from '../language/messages/call.ts';
import { Title } from '../ui/Title.tsx';
import { CallFailure } from './api.ts';
import { forgetSummary, requestSummary } from './summaryRequest.ts';

interface Props {
  callId: string;
  course: CourseId;
  messages: ConversationMessage[];
  reason: 'user' | 'time' | 'turns';
  again(): void;
  /** Por que não deu para ligar de novo. */
  warning: string;
}

const reasons = {
  get user() {
    return copy().encerrouChamada;
  },
  get time() {
    return copy().cincoMinutosAcabaram;
  },
  get turns() {
    return copy().limiteDeFalas;
  },
};

export function Summary({ callId, course, messages, reason, again, warning }: Props) {
  const spoke = messages.some((message) => message.from === 'student');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ConversationSummary | string | null>(null);

  useEffect(() => {
    if (!spoke) return;
    let gone = false;
    setResult(null);
    const body = { callId, course, messages: messages.slice(-conversationPolicy.maxMessages) };
    const request = requestSummary(body);
    request.result.then(
      (summary) => !gone && setResult(summary),
      (error: unknown) => {
        const message = error instanceof CallFailure ? error.message : '';
        if (!gone) setResult(message || copy().falhaResumo);
      },
    );
    return () => {
      gone = true;
      request.release();
    };
  }, [attempt]);

  return (
    <div className="call-summary">
      <Title focus>{copy().chamadaEncerrada}</Title>
      <img src={comemorando} alt="" />
      <p>{reasons[reason]}</p>
      {!spoke && <p>{copy().resumoIndisponivel}</p>}
      {spoke && result === null && <p role="status">{copy().preparandoResumo}</p>}
      {typeof result === 'string' && (
        <>
          <p role="alert">{result}</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              forgetSummary(callId);
              setAttempt(attempt + 1);
            }}
          >
            {copy().tentarResumoDeNovo}
          </button>
        </>
      )}
      {result && typeof result !== 'string' && (
        <>
          <h2>{copy().paraDizerMelhor}</h2>
          {result.corrections.length === 0 && <p>{copy().nadaACorrigir}</p>}
          {result.corrections.map((item) => (
            <dl key={item.said}>
              <dt>{copy().voceDisse}</dt>
              <dd>{item.said}</dd>
              <dt>{copy().melhorAssim}</dt>
              <dd>{item.better}</dd>
              <dt>{copy().porQue}</dt>
              <dd>{item.why}</dd>
            </dl>
          ))}
          {result.words.length > 0 && (
            <>
              <h2>{copy().palavrasDaConversa}</h2>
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
      {warning && <p role="alert">{warning}</p>}
      <button type="button" className="btn primary" onClick={again}>
        {copy().ligarDeNovo}
      </button>
    </div>
  );
}
