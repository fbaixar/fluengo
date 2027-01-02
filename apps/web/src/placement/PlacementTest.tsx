import { copy } from '../language/messages/placement.ts';
// Teste de nível. A correção é só do servidor: a tela nunca sabe nem diz se acertou.
import { type CourseDetail, type PlacementAnswerRequest } from '@fluengo/contracts';
import { learningConfig } from '@fluengo/learning';
import { useRef, useState } from 'react';
import flui from '../assets/flui-pensando.webp';
import { audienceHtmlLang, targetHtmlLang } from '../language/course.ts';
import { levelName } from '../stories/levels.ts';
import { useTapGuard } from '../stories/tapGuard.ts';
import { Title } from '../stories/Title.tsx';
import type { PlacementAnswerResponse, PlacementStartResponse } from './types.ts';
import './placement.css';

interface Props {
  notice?: string | undefined;
  detail: CourseDetail;
  /** As falhas levam o `code` da API ou o `kind` do cliente; sem nenhum, é falta de rede. */
  onStart: () => Promise<PlacementStartResponse>;
  onAnswer: (request: PlacementAnswerRequest) => Promise<PlacementAnswerResponse>;
  /** Pular ou sair do teste. */
  onSkip: () => void;
  /** Começar na lição escolhida, a sugerida ou outra. Nada fica trancado. */
  onChoose: (lessonId: string) => void;
}

type View =
  | { name: 'intro' }
  | ({ name: 'question' } & PlacementStartResponse)
  | ({ name: 'result' } & Extract<PlacementAnswerResponse, { done: true }>);

type Failure = 'offline' | 'limit' | 'expired' | 'unavailable' | 'other';

const messages: Record<Failure, string> = {
  get offline() {
    return copy().semConexaoQuandoAInternetVoltar;
  },
  get limit() {
    return copy().muitasTentativasSeguidasEspereAlgunsMinutos;
  },
  get expired() {
    return copy().estaTentativaVenceuRecomeceERapidinho;
  },
  get unavailable() {
    return copy().oTesteNaoEstaDisponivelAgora;
  },
  get other() {
    return copy().algoDeuErradoDoNossoLado;
  },
};

function classify(error: unknown, answering: boolean): Failure {
  const { code: sent, kind } = (error ?? {}) as { code?: unknown; kind?: unknown };
  // O cliente do site informa só o tipo da falha; o corpo da API traz o código.
  const code = sent ?? (kind === 'not-found' ? 'NOT_FOUND' : kind === 'offline' ? undefined : kind);
  if (typeof code !== 'string') return 'offline';
  if (code === 'RATE_LIMITED') return 'limit';
  if (code === 'NOT_FOUND') return answering ? 'expired' : 'unavailable';
  if (code === 'VALIDATION_FAILED' && answering) return 'expired';
  return 'other';
}

export function PlacementTest({ detail, notice, onStart, onAnswer, onSkip, onChoose }: Props) {
  const course = detail.course;
  const targetLang = targetHtmlLang(course);
  const audienceLang = audienceHtmlLang(course);
  const [view, setView] = useState<View>({ name: 'intro' });
  const [chosen, setChosen] = useState<string>();
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const [others, setOthers] = useState(false);
  /** O que falta entregar; o reenvio repete exatamente isto. */
  const pending = useRef<PlacementAnswerRequest>(undefined);
  const sending = useRef(false);
  const { guard, arm } = useTapGuard();

  const run = async <T,>(call: () => Promise<T>, apply: (value: T) => void, answering: boolean) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailure(undefined);
    try {
      apply(await call());
      pending.current = undefined;
      setChosen(undefined);
      setAsked(false);
      // A tela nova pode surgir sob o dedo de quem tocou duas vezes.
      arm();
    } catch (error) {
      setFailure(classify(error, answering));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const start = () => {
    pending.current = undefined;
    void run(onStart, (first) => setView({ name: 'question', ...first }), false);
  };

  const deliver = (request: PlacementAnswerRequest) => {
    pending.current = request;
    void run(
      () => onAnswer(request),
      (response) =>
        setView(
          response.done
            ? { name: 'result', ...response }
            : {
                name: 'question',
                attemptId: request.attemptId,
                number: response.number,
                question: response.question,
              },
        ),
      true,
    );
  };

  /** Com um envio em andamento ou por entregar, a resposta não muda. */
  const locked = busy || failure !== undefined;
  const ids = () => {
    const current = view as Extract<View, { name: 'question' }>;
    return { attemptId: current.attemptId, questionId: current.question.questionId };
  };
  const confirm = () => {
    if (locked) return;
    if (chosen === undefined) return setAsked(true);
    deliver({ ...ids(), optionId: chosen });
  };
  const dontKnow = () => {
    if (!locked) deliver({ ...ids(), dontKnow: true });
  };

  const alert = failure && (
    <div className="pl-alert" role="alert">
      <p>{messages[failure]}</p>
      {failure === 'expired' ? (
        <button type="button" className="pl-button" onClick={guard(start)}>
          {copy().recomecarOTeste}
        </button>
      ) : (
        view.name === 'question' &&
        failure !== 'unavailable' && (
          // Sem resposta por entregar, o que falhou foi o recomeço.
          <button
            type="button"
            className="pl-button"
            onClick={guard(() => (pending.current ? deliver(pending.current) : start()))}
          >
            {pending.current ? copy().enviarDeNovo : copy().tentarDeNovo}
          </button>
        )
      )}
    </div>
  );

  if (view.name === 'intro') {
    return (
      <main className="pl-screen">
        <img src={flui} alt="" />
        <Title>{copy().testeDeNivel}</Title>
        <p>{copy().introducao(learningConfig.placement.maxQuestions)}</p>
        {notice && !failure && <p role="alert">{notice}</p>}
        {alert}
        <div role="status">{busy && <p>{copy().preparandoOTeste}</p>}</div>
        {failure !== 'unavailable' && (
          <button
            type="button"
            className="pl-button pl-primary"
            aria-disabled={busy}
            onClick={guard(start)}
          >
            {failure ? copy().tentarDeNovo : notice ? copy().recomecarOTeste : copy().fazerOTeste}
          </button>
        )}
        <button type="button" className="pl-button" onClick={guard(onSkip)}>
          {copy().pularEComecarDoInicio}
        </button>
      </main>
    );
  }

  if (view.name === 'question') {
    const { question, number } = view;
    return (
      <main className="pl-screen" key="question">
        <div className="pl-top">
          <button type="button" className="pl-link" onClick={guard(onSkip)}>
            {copy().pularOTeste}
          </button>
        </div>
        <Title key={`${view.attemptId}-${question.questionId}`}>
          {copy().pergunta} {number} {copy().deAte} {learningConfig.placement.maxQuestions}
        </Title>
        <div className="pl-steps" aria-hidden="true">
          {Array.from({ length: learningConfig.placement.maxQuestions }, (_, i) => (
            <i key={i} className={i < number ? 'filled' : undefined} />
          ))}
        </div>
        <p id="pl-prompt" className="pl-prompt" lang={audienceLang}>
          {question.prompt}
        </p>
        <div className="pl-options" role="group" aria-labelledby="pl-prompt">
          {question.options.map((option) => (
            <button
              key={option.id}
              type="button"
              className="pl-button pl-option"
              lang={targetLang}
              aria-pressed={chosen === option.id}
              aria-disabled={locked}
              onClick={() => {
                if (locked) return;
                setChosen(option.id);
                setAsked(false);
              }}
            >
              {option.text}
            </button>
          ))}
        </div>
        <div className="pl-unknown">
          <button
            type="button"
            className="pl-button"
            aria-disabled={locked}
            onClick={guard(dontKnow)}
          >
            {copy().naoSei}
          </button>
        </div>
        <div role="status">
          {asked && <p>{copy().escolhaUmaAlternativaOuToqueEm}</p>}
          {busy && <p>{pending.current ? copy().enviando : copy().preparandoOTeste}</p>}
        </div>
        {alert}
        <button
          type="button"
          className="pl-button pl-primary"
          aria-disabled={locked}
          onClick={guard(confirm)}
        >
          {copy().continuar}
        </button>
      </main>
    );
  }

  const units = detail.units;
  const suggested = units
    .flatMap((unit) => unit.lessons.map((lesson) => ({ unit, lesson })))
    .find(({ lesson }) => lesson.id === view.suggestedLessonId);
  return (
    <main className="pl-screen" key="result">
      <img src={flui} alt="" />
      <Title>{copy().sugestaoDeComeco}</Title>
      <p>
        {copy().nivel} <strong>{levelName[view.level]}</strong>
      </p>
      {suggested && (
        <p className="pl-suggestion" lang={audienceLang}>
          {suggested.unit.title}: {suggested.lesson.title}
        </p>
      )}
      <p>{copy().eSoUmaSugestaoVocePode}</p>
      <button
        type="button"
        className="pl-button pl-primary"
        onClick={guard(() => onChoose(view.suggestedLessonId))}
      >
        {copy().comecarPorAqui}
      </button>
      <button
        type="button"
        className="pl-button"
        aria-expanded={others}
        onClick={guard(() => setOthers(!others))}
      >
        {copy().escolherOutroPonto}
      </button>
      {others && (
        <ul className="pl-points">
          {units.flatMap((unit) =>
            unit.lessons.map((lesson) => (
              <li key={lesson.id}>
                <button
                  type="button"
                  className="pl-button"
                  lang={audienceLang}
                  onClick={guard(() => onChoose(lesson.id))}
                >
                  <span>
                    {levelName[unit.level]} · {unit.title}
                  </span>
                  <strong>{lesson.title}</strong>
                </button>
              </li>
            )),
          )}
        </ul>
      )}
    </main>
  );
}
