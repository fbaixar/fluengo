import { copy } from '../language/messages/review.ts';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import type { AnswerResponse, ReviewItem } from '@fluengo/contracts';
import type { reviewAnswerRequestSchema } from '@fluengo/contracts';
import {
  audienceHtmlLang,
  targetHtmlLang,
  targetLanguageName,
  type CourseLike,
} from '../language/course.ts';
import {
  defaultEventId,
  gradeReview,
  hintFor,
  isGuardedTap,
  limitQueue,
  REVIEW_ATTEMPTS,
  type ReviewGrade,
  type TapPoint,
} from './reviewLogic.ts';
import './review.css';

export type ReviewAnswerRequest = ReturnType<typeof reviewAnswerRequestSchema.parse>;
export type ReviewAnswerResponse = AnswerResponse;

export interface ReviewSessionProps {
  /**
   * Itens de `reviewQueue`; a tela usa no máximo 20 por dia. A primeira fila não vazia
   * fica congelada durante a sessão e mudanças posteriores são ignoradas até terminar.
   * Um `itemId` com resposta (desta sessão ou de `pending`) não aceita outra: ele só
   * volta numa fila nova, depois de encerrada a sessão, com `dueOn` mais novo.
   */
  items: readonly ReviewItem[];
  /** Envia `reviewAnswer` (`POST /review/answers`). Rejeição mantém a resposta para reenvio. */
  onSubmit: (request: ReviewAnswerRequest) => Promise<ReviewAnswerResponse>;
  /**
   * Chamada exatamente uma vez por resposta nova, ANTES de qualquer chamada a `onSubmit`,
   * para o aplicativo gravar o pedido no armazenamento do aparelho. Pode lançar ou
   * rejeitar; nesse caso a tela não diz que a resposta está guardada. Reenvios da mesma
   * resposta e pendências antigas não chamam `onHold` de novo. A tela não grava nada sozinha.
   */
  onHold: (request: ReviewAnswerRequest) => void | Promise<void>;
  /**
   * Chamada quando o servidor aceita a resposta (quando `onSubmit` resolve), com o
   * `eventId` do pedido, para o aplicativo remover a pendência do armazenamento.
   */
  onSettled: (eventId: string) => void | Promise<void>;
  /**
   * Pendências antigas lidas do armazenamento do aparelho. Cada pedido é reenviado com
   * o mesmo `eventId` (sem chamar `onHold` de novo); se falhar, pode ser reenviado de
   * novo pelo botão (inclusive com a fila vazia) ou quando a conexão voltar, e
   * `onSettled` é chamado ao ser aceito. Um item pendente sai da fila quando quer que a
   * pendência chegue.
   */
  pending?: readonly ReviewAnswerRequest[];
  course?: CourseLike;
  /** `false` simula sem conexão; sem a prop, acompanha `navigator.onLine`. */
  online?: boolean;
  now?: () => Date;
  createEventId?: () => string;
  onExit?: () => void;
}

type Phase = 'answering' | 'hint' | 'result' | 'summary' | 'empty';
type Failure = 'offline' | 'server' | null;

interface PendingEntry {
  request: ReviewAnswerRequest;

  holding: boolean;
  held: boolean;
  sending: boolean;
  failure: Failure;
}

/** O que está sendo digitado, preso ao item: se o item sair da fila, o rascunho não vale. */
interface Draft {
  itemId: string;
  input: string;
  attempts: number;
  notice: string;
}

interface Answer {
  eventId: string;
  outcome: ReviewGrade;
}

interface SessionState {
  draft: Draft;
  /** Item cujo resultado está na tela, até "Continuar". */
  resultId: string | null;
  /** Respostas desta sessão, por `itemId`. */
  answers: Record<string, Answer>;
  pending: Record<string, PendingEntry>;
  responses: Record<string, ReviewAnswerResponse>;
}

const emptyDraft = (itemId = ''): Draft => ({ itemId, input: '', attempts: 0, notice: '' });

function newSession(pending: Record<string, PendingEntry> = {}): SessionState {
  return { draft: emptyDraft(), resultId: null, answers: {}, pending, responses: {} };
}
function useIsOnline(override: boolean | undefined): boolean {
  const [online, setOnline] = useState(
    () => override ?? (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
  );
  useEffect(() => {
    if (override !== undefined) return;
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    setOnline(navigator.onLine !== false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, [override]);
  return override ?? online;
}

function resultCopy(item: ReviewItem, outcome: ReviewGrade) {
  if (outcome === 'correct') {
    return {
      className: 'fr-right',
      icon: '✓',
      title: copy().acerto,
      text: `“${item.target}” significa “${item.pt}”.`,
    };
  }
  if (outcome === 'accent') {
    return {
      className: 'fr-accent',
      icon: '!',
      title: copy().quase,
      text: copy().soFaltouOAcentoSignifica(item.target, item.target, item.pt),
    };
  }
  return {
    className: 'fr-wrong',
    icon: '×',
    title: copy().aindaNao,
    text: copy().aRespostaCertaESignifica(item.target, item.target, item.pt),
  };
}

function failureCopy(entry: PendingEntry): string {
  if (entry.failure === 'offline') {
    return entry.held
      ? copy().suaRespostaEstaGuardadaParaEnviar
      : copy().naoFoiPossivelSalvarSuaResposta;
  }
  return entry.held ? copy().naoDeuParaEnviarAgoraSua : copy().naoDeuParaEnviarNemSalvar;
}

export function ReviewSession({
  items,
  onSubmit,
  onHold,
  onSettled,
  pending: pendingProp,
  course = 'en',
  online,
  now,
  createEventId,
  onExit,
}: ReviewSessionProps) {
  const titleId = useId();
  const inputId = useId();
  const noticeId = useId();

  const pendingList = pendingProp ?? [];
  const pendingKey = pendingList.map((request) => request.eventId).join('\u0000');

  // A regra da sessão: um `itemId` com resposta nunca aceita outra. `answeredRef` guarda o
  // `dueOn` sob o qual ele foi respondido (`null` enquanto nenhuma fila o mostrou) e só um
  // `dueOn` mais novo, numa fila adotada depois de encerrada a sessão, o libera.
  const answeredRef = useRef(new Map<string, string | null>());
  const knownEventsRef = useRef(new Set<string>());
  const answered = answeredRef.current;
  for (const request of pendingList) {
    if (knownEventsRef.current.has(request.eventId)) continue;
    knownEventsRef.current.add(request.eventId);
    if (!answered.has(request.itemId)) answered.set(request.itemId, null);
  }
  const sight = (list: readonly ReviewItem[]) => {
    for (const item of list) {
      if (answered.get(item.itemId) === null) answered.set(item.itemId, item.dueOn);
    }
  };
  const isOpen = (item: ReviewItem) => {
    const dueOn = answered.get(item.itemId);
    return dueOn === undefined || (dueOn !== null && item.dueOn > dueOn);
  };

  const [queue, setQueue] = useState<ReviewItem[]>(() => {
    sight(items);
    return limitQueue(items.filter(isOpen));
  });
  sight(queue);
  sight(items);
  const incomingQueue = limitQueue(items.filter(isOpen));
  const incomingKey = incomingQueue.map((item) => `${item.itemId}@${item.dueOn}`).join('\u0000');
  const isOnline = useIsOnline(online);
  const targetLang = targetHtmlLang(course);
  const audienceLang = audienceHtmlLang(course);
  const languageName = targetLanguageName(course);

  const [state, setState] = useState<SessionState>(() => newSession());
  const stateRef = useRef(state);
  stateRef.current = state;

  // Fila ativa: o que foi respondido aqui continua contando; o que foi respondido fora sai.
  const visible = queue.filter((item) => state.answers[item.itemId] || !answered.has(item.itemId));
  const item = state.resultId
    ? visible.find((candidate) => candidate.itemId === state.resultId)
    : visible.find((candidate) => !state.answers[candidate.itemId]);
  const draft = item && state.draft.itemId === item.itemId ? state.draft : emptyDraft(item?.itemId);
  const phase: Phase = state.resultId
    ? 'result'
    : item
      ? draft.attempts > 0
        ? 'hint'
        : 'answering'
      : visible.length > 0
        ? 'summary'
        : 'empty';
  const endedRef = useRef(false);
  endedRef.current = phase === 'summary' || phase === 'empty';
  const incomingQueueRef = useRef(incomingQueue);
  incomingQueueRef.current = incomingQueue;
  const onlineRef = useRef(isOnline);
  onlineRef.current = isOnline;
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const onHoldRef = useRef(onHold);
  onHoldRef.current = onHold;
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;
  const pendingPropRef = useRef(pendingList);
  pendingPropRef.current = pendingList;
  const seenPendingRef = useRef(new Set<string>());
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const tapRef = useRef<TapPoint | null>(null);
  const inflightRef = useRef(new Set<string>());
  const [session, setSession] = useState(0);
  const shownKey = `${session}\u0000${item?.itemId ?? phase}`;
  const lastShown = useRef(shownKey);

  const lastIncomingKey = useRef(incomingKey);
  useEffect(() => {
    if (lastIncomingKey.current === incomingKey) return;
    lastIncomingKey.current = incomingKey;
    const incoming = incomingQueueRef.current;
    if (incoming.length === 0 || !endedRef.current) return;
    for (const next of incoming) answeredRef.current.delete(next.itemId);
    setQueue(incoming);
    setSession((value) => value + 1);
    setState((latest) => newSession(latest.pending));
    tapRef.current = null;
  }, [incomingKey]);
  const send = useCallback((id: string, request: ReviewAnswerRequest) => {
    if (inflightRef.current.has(id)) return;

    if (!onlineRef.current) {
      setState((current) => {
        const entry = current.pending[id];
        if (!entry) return current;
        return {
          ...current,
          pending: { ...current.pending, [id]: { ...entry, sending: false, failure: 'offline' } },
        };
      });
      return;
    }

    inflightRef.current.add(id);
    setState((current) => {
      const entry = current.pending[id];
      if (!entry) return current;
      return {
        ...current,
        pending: {
          ...current.pending,
          [id]: { ...entry, sending: true, failure: null },
        },
      };
    });

    let promise: Promise<ReviewAnswerResponse>;
    try {
      promise = Promise.resolve(onSubmitRef.current(request));
    } catch (error) {
      promise = Promise.reject(error);
    }

    promise.then(
      (response) => {
        inflightRef.current.delete(id);
        try {
          const settled = onSettledRef.current(id);
          if (settled && typeof (settled as PromiseLike<void>).then === 'function') {
            Promise.resolve(settled).catch(() => undefined);
          }
        } catch {
          // O servidor já aceitou; a falha ao limpar o armazenamento não desfaz a resposta.
        }
        if (!mountedRef.current) return;
        setState((current) => {
          const entry = current.pending[id];
          if (!entry) return current;
          const nextPending = { ...current.pending };
          delete nextPending[id];
          const { itemId } = entry.request;
          const responses =
            current.answers[itemId]?.eventId === id
              ? { ...current.responses, [itemId]: response }
              : current.responses;
          return { ...current, pending: nextPending, responses };
        });
      },
      () => {
        inflightRef.current.delete(id);
        if (!mountedRef.current) return;
        setState((current) => {
          const entry = current.pending[id];
          if (!entry) return current;
          return {
            ...current,
            pending: {
              ...current.pending,
              [id]: {
                ...entry,
                sending: false,
                failure: onlineRef.current ? 'server' : 'offline',
              },
            },
          };
        });
      },
    );
  }, []);

  const wasOnline = useRef(isOnline);
  useEffect(() => {
    const cameBack = isOnline && !wasOnline.current;
    wasOnline.current = isOnline;
    if (!cameBack) return;
    for (const entry of Object.values(stateRef.current.pending)) {
      if (entry.failure !== null && !entry.sending && !entry.holding) {
        send(entry.request.eventId, entry.request);
      }
    }
  }, [isOnline, send]);

  useEffect(() => {
    const fresh: ReviewAnswerRequest[] = [];
    for (const request of pendingPropRef.current) {
      if (seenPendingRef.current.has(request.eventId)) continue;
      seenPendingRef.current.add(request.eventId);
      fresh.push(request);
    }
    if (fresh.length === 0) return;
    setState((current) => {
      const nextPending = { ...current.pending };
      for (const request of fresh) {
        if (nextPending[request.eventId]) continue;
        nextPending[request.eventId] = {
          request,
          holding: false,
          held: true,
          sending: false,
          failure: null,
        };
      }
      return { ...current, pending: nextPending };
    });
    for (const request of fresh) send(request.eventId, request);
  }, [pendingKey, send]);

  useEffect(() => {
    if (lastShown.current === shownKey) return;
    lastShown.current = shownKey;
    headingRef.current?.focus();
  }, [shownKey]);

  useEffect(() => {
    if (phase === 'hint') inputRef.current?.focus();
    if (phase === 'result') resultRef.current?.focus();
  }, [phase]);

  const finish = (item: ReviewItem, outcome: ReviewGrade, text: string, attempts: number) => {
    const id = createEventId ? createEventId() : defaultEventId();
    answeredRef.current.set(item.itemId, item.dueOn);
    knownEventsRef.current.add(id);
    seenPendingRef.current.add(id);
    const request: ReviewAnswerRequest = {
      eventId: id,
      itemId: item.itemId,
      text,
      occurredAt: (now ? now() : new Date()).toISOString(),
    };
    setState((current) => ({
      ...current,
      draft: { itemId: item.itemId, input: text, attempts, notice: '' },
      resultId: item.itemId,
      answers: { ...current.answers, [item.itemId]: { eventId: id, outcome } },
      pending: {
        ...current.pending,
        [id]: { request, holding: true, held: false, sending: false, failure: null },
      },
    }));

    void (async () => {
      let held = true;
      try {
        await Promise.resolve(onHoldRef.current(request));
      } catch {
        held = false;
      }
      if (!mountedRef.current) return;
      setState((current) => {
        const entry = current.pending[id];
        if (!entry) return current;
        return {
          ...current,
          pending: {
            ...current.pending,
            [id]: { ...entry, holding: false, held },
          },
        };
      });
      send(id, request);
    })();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!item || phase === 'result' || answeredRef.current.has(item.itemId)) return;
    const text = draft.input;
    if (text.trim() === '') {
      setState((current) => ({
        ...current,
        draft: { ...draft, notice: copy().digiteUmaResposta },
      }));
      return;
    }
    const outcome = gradeReview(text, item);
    const attempts = draft.attempts + 1;
    if (outcome === 'incorrect' && attempts < REVIEW_ATTEMPTS) {
      setState((current) => ({ ...current, draft: { ...draft, attempts, notice: '' } }));
      return;
    }
    finish(item, outcome, text, attempts);
  };

  const handleCheckClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const point = { detail: event.detail, clientX: event.clientX, clientY: event.clientY };
    if (phase === 'hint' && isGuardedTap(tapRef.current, point, Date.now())) {
      event.preventDefault();
      return;
    }
    if (event.detail !== 0) {
      tapRef.current = { time: Date.now(), x: event.clientX, y: event.clientY };
    }
  };

  const handleContinue = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const point = { detail: event.detail, clientX: event.clientX, clientY: event.clientY };
    if (isGuardedTap(tapRef.current, point, Date.now())) {
      event.preventDefault();
      return;
    }
    tapRef.current = null;
    setState((current) => ({ ...current, resultId: null }));
  };

  const retryAll = () => {
    for (const entry of Object.values(state.pending)) {
      if (!entry.sending && !entry.holding) send(entry.request.eventId, entry.request);
    }
  };
  const offlineNotice = !isOnline ? (
    <p className="fr-offline" role="status">
      {copy().voceEstaSemConexaoPodeResponder}
    </p>
  ) : null;

  if (phase === 'empty') {
    const pendingEntries = Object.values(state.pending);
    const pendingCount = pendingEntries.length;
    const pendingBusy = pendingEntries.some((entry) => entry.sending || entry.holding);
    const failedMessages = [
      ...new Set(
        pendingEntries
          .filter((entry) => !entry.holding && !entry.sending && entry.failure !== null)
          .map(failureCopy),
      ),
    ];
    return (
      <section className="fr-review" aria-labelledby={titleId}>
        {offlineNotice}
        <div className="fr-head">
          <p className="fr-kicker">{copy().revisaoDoDia}</p>
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="fr-title">
            {pendingCount === 0 ? copy().nadaParaRevisarHoje : copy().respostasAguardandoEnvio}
          </h2>
        </div>
        {pendingCount === 0 ? (
          <p className="fr-text">{copy().voceEstaEmDiaVolteAmanha}</p>
        ) : (
          <div className="fr-pending" role="status">
            <p>
              {pendingCount === 1
                ? copy().respostaAguardandoEnvio
                : copy().totalPendente(pendingCount)}
            </p>
            {pendingBusy && <p>{copy().enviandoSuaResposta}</p>}
            {!pendingBusy && failedMessages.map((message) => <p key={message}>{message}</p>)}
            <button
              type="button"
              className="fr-secondary"
              onClick={retryAll}
              disabled={pendingBusy}
            >
              {pendingBusy ? copy().enviando : copy().tentarDeNovo}
            </button>
          </div>
        )}
        {onExit && (
          <div className="fr-actions">
            <button type="button" className="fr-secondary" onClick={onExit}>
              {copy().voltar}
            </button>
          </div>
        )}
      </section>
    );
  }

  if (phase === 'summary' || !item) {
    const results = visible.map(
      ({ itemId }) => state.responses[itemId]?.result ?? state.answers[itemId]?.outcome,
    );
    const correct = results.filter((value) => value === 'correct' || value === 'accent').length;
    const incorrect = results.filter((value) => value === 'incorrect').length;
    const xpAwarded = Object.values(state.responses).reduce(
      (total, response) => total + response.xpAwarded,
      0,
    );
    const pendingEntries = Object.values(state.pending);
    const pendingCount = pendingEntries.length;
    const pendingBusy = pendingEntries.some((entry) => entry.sending || entry.holding);
    const pendingUnheld = pendingEntries.some((entry) => !entry.holding && !entry.held);

    return (
      <section className="fr-review" aria-labelledby={titleId}>
        {offlineNotice}
        <div className="fr-head">
          <p className="fr-kicker">{copy().revisaoDoDia}</p>
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="fr-title">
            {copy().revisaoConcluida}
          </h2>
        </div>
        <p className="fr-text">{copy().voceRevisou(visible.length)}</p>
        <ul className="fr-summary">
          <li>
            {copy().acertos} {correct}
          </li>
          <li>
            {copy().paraRever} {incorrect}
          </li>
          {xpAwarded > 0 && (
            <li>
              {copy().xpRecebido} {xpAwarded}
            </li>
          )}
        </ul>
        {pendingCount > 0 && (
          <div className="fr-pending" role="status">
            <p>
              {pendingCount === 1
                ? copy().respostaAguardandoEnvio
                : copy().totalPendente(pendingCount)}
            </p>
            {!isOnline && (
              <p>
                {pendingUnheld
                  ? copy().semConexaoParteDasRespostasNao
                  : copy().semConexaoElasSeraoEnviadasQuando}
              </p>
            )}
            <button
              type="button"
              className="fr-secondary"
              onClick={retryAll}
              disabled={pendingBusy || !isOnline}
            >
              {pendingBusy ? copy().enviando : copy().tentarEnviarDeNovo}
            </button>
          </div>
        )}
        <div className="fr-actions">
          {onExit && (
            <button type="button" className="fr-primary" onClick={onExit}>
              {copy().voltar}
            </button>
          )}
        </div>
      </section>
    );
  }

  const given = state.resultId ? state.answers[item.itemId] : undefined;
  const pending = given ? state.pending[given.eventId] : undefined;
  const response = state.responses[item.itemId];
  const feedback = given ? resultCopy(item, given.outcome) : null;
  const position = visible.indexOf(item);
  return (
    <section className="fr-review" aria-labelledby={titleId}>
      {offlineNotice}
      <div className="fr-head">
        <p className="fr-kicker">{copy().revisaoDoDia}</p>
        <h2 id={titleId} ref={headingRef} tabIndex={-1} className="fr-title">
          {copy().comoSeDiz} <span lang={audienceLang}>“{item.pt}”</span>?
        </h2>
        <p className="fr-meta">
          {position + 1} {copy().de} {visible.length}
        </p>
        <progress
          className="fr-progress"
          max={visible.length}
          value={position}
          aria-label={copy().progressoDaRevisao}
        />
      </div>

      {phase !== 'result' && (
        <form className="fr-form" onSubmit={handleSubmit} noValidate>
          <p className="fr-text">
            {copy().escrevaEm} {languageName}.
          </p>
          <label className="fr-label" htmlFor={inputId}>
            {copy().suaRespostaEm} {languageName}
          </label>
          <input
            id={inputId}
            ref={inputRef}
            className="fr-input"
            type="text"
            lang={targetLang}
            value={draft.input}
            maxLength={500}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby={draft.notice ? noticeId : undefined}
            onChange={(event) => {
              const value = event.target.value;
              setState((current) => ({
                ...current,
                draft: { ...draft, input: value, notice: '' },
              }));
            }}
          />
          {draft.notice && (
            <p className="fr-notice" id={noticeId} role="status">
              {draft.notice}
            </p>
          )}
          {phase === 'hint' && (
            <div className="fr-feedback fr-hint" role="status">
              <strong>{copy().dica}</strong>
              <p>{hintFor(item.target, audienceLang)}</p>
            </div>
          )}
          <div className="fr-actions">
            <button type="submit" className="fr-primary" onClick={handleCheckClick}>
              {phase === 'hint' ? copy().tentarDeNovo : copy().conferir}
            </button>
          </div>
        </form>
      )}

      {phase === 'result' && feedback && (
        <>
          <div
            ref={resultRef}
            tabIndex={-1}
            className={`fr-feedback ${feedback.className}`}
            role="status"
          >
            <strong>
              <span aria-hidden="true">{feedback.icon} </span>
              {feedback.title}
            </strong>
            <p>{feedback.text}</p>
            <p className="fr-answer">
              {copy().suaResposta}
              {draft.input}”.
            </p>
          </div>

          {pending?.holding && (
            <p className="fr-sending" role="status">
              {copy().preparandoSuaResposta}
            </p>
          )}
          {pending && !pending.holding && pending.sending && (
            <p className="fr-sending" role="status">
              {copy().enviandoSuaResposta}
            </p>
          )}
          {pending && !pending.holding && !pending.sending && pending.failure && (
            <div className="fr-send-error" role="status">
              <p>{failureCopy(pending)}</p>
              <button
                type="button"
                className="fr-secondary"
                onClick={() => send(pending.request.eventId, pending.request)}
              >
                {copy().tentarDeNovo}
              </button>
            </div>
          )}
          {!pending && response && (
            <p className="fr-sent" role="status">
              {copy().respostaEnviada}
            </p>
          )}

          <div className="fr-actions">
            <button type="button" className="fr-primary" onClick={handleContinue}>
              {copy().continuar}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
