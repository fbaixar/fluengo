import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import type { AnswerResponse, CourseId, ReviewItem } from '@fluengo/contracts';
import type { reviewAnswerRequestSchema } from '@fluengo/contracts';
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
   * Itens de `reviewQueue`; a tela usa no máximo 20 por dia. Itens cujo `itemId` já
   * está em `pending` saem da fila antes de congelá-la. A primeira fila não vazia fica
   * congelada durante a sessão e mudanças posteriores são ignoradas até terminar; uma
   * fila que chega depois de uma vazia abre normalmente.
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
   * `onSettled` é chamado ao ser aceito. Os `itemId` pendentes saem da fila de `items`.
   */
  pending?: readonly ReviewAnswerRequest[];
  course?: CourseId;
  /** `false` simula sem conexão; sem a prop, acompanha `navigator.onLine`. */
  online?: boolean;
  now?: () => Date;
  createEventId?: () => string;
  onExit?: () => void;
}

type Phase = 'answering' | 'hint' | 'result' | 'summary';
type Failure = 'offline' | 'server' | null;

interface PendingEntry {
  request: ReviewAnswerRequest;
  /** Índice na fila congelada; `null` para pendência antiga ou de sessão anterior. */
  index: number | null;
  holding: boolean;
  held: boolean;
  sending: boolean;
  failure: Failure;
}

interface SessionState {
  index: number;
  phase: Phase;
  input: string;
  attempts: number;
  outcome: ReviewGrade | null;
  currentRequestId: string | null;
  notice: string;
  outcomes: Record<number, ReviewGrade>;
  pending: Record<string, PendingEntry>;
  responses: Record<number, ReviewAnswerResponse>;
}

function initialState(pending: Record<string, PendingEntry> = {}): SessionState {
  return {
    index: 0,
    phase: 'answering',
    input: '',
    attempts: 0,
    outcome: null,
    currentRequestId: null,
    notice: '',
    outcomes: {},
    pending: { ...pending },
    responses: {},
  };
}

function resetForNewSession(current: SessionState): SessionState {
  const pending: Record<string, PendingEntry> = {};
  for (const [id, entry] of Object.entries(current.pending)) {
    pending[id] = { ...entry, index: null };
  }
  return initialState(pending);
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
      title: 'Acerto!',
      text: `“${item.target}” significa “${item.pt}”.`,
    };
  }
  if (outcome === 'accent') {
    return {
      className: 'fr-accent',
      icon: '!',
      title: 'Quase!',
      text: `Só faltou o acento: “${item.target}”. “${item.target}” significa “${item.pt}”.`,
    };
  }
  return {
    className: 'fr-wrong',
    icon: '×',
    title: 'Ainda não',
    text: `A resposta certa é “${item.target}”. “${item.target}” significa “${item.pt}”.`,
  };
}

function failureCopy(entry: PendingEntry): string {
  if (entry.failure === 'offline') {
    return entry.held
      ? 'Sua resposta está guardada para enviar depois.'
      : 'Não foi possível salvar sua resposta no aparelho. Tente de novo quando a conexão voltar.';
  }
  return entry.held
    ? 'Não deu para enviar agora. Sua resposta está guardada.'
    : 'Não deu para enviar nem salvar sua resposta no aparelho. Tente de novo.';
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
  // Exclusão por sessão montada: cobre pendências antigas, respostas desta sessão e props
  // atrasadas de items/pending. Uma nova montagem (outra sessão/dia) começa sem exclusões.
  const excludedItemIds = useRef<Set<string>>(new Set());
  for (const request of pendingList) excludedItemIds.current.add(request.itemId);
  const withoutExcluded = (list: readonly ReviewItem[]) =>
    limitQueue(list.filter((item) => !excludedItemIds.current.has(item.itemId)));
  const [queue, setQueue] = useState<ReviewItem[]>(() => withoutExcluded(items));
  const queueKey = queue.map((item) => item.itemId).join('\u0000');
  const incomingQueue = withoutExcluded(items);
  const incomingKey = incomingQueue.map((item) => item.itemId).join('\u0000');
  const isOnline = useIsOnline(online);
  const targetLang = course === 'es-CO' ? 'es-CO' : 'en-US';
  const languageName = course === 'es-CO' ? 'espanhol' : 'inglês';

  const [state, setState] = useState<SessionState>(() => initialState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const queueRef = useRef(queue);
  queueRef.current = queue;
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
  const lastIndex = useRef(state.index);
  const lastSummary = useRef(false);
  const lastQueue = useRef(queueKey);

  const lastIncomingKey = useRef(incomingKey);
  useEffect(() => {
    if (lastIncomingKey.current === incomingKey) return;
    lastIncomingKey.current = incomingKey;
    const incoming = incomingQueueRef.current;
    if (incoming.length === 0) return;
    const frozen = queueRef.current;
    const current = stateRef.current;
    if (frozen.length === 0 || current.phase === 'summary') {
      setQueue(incoming);
      setState((latest) => resetForNewSession(latest));
      tapRef.current = null;
    }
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
          const responses =
            entry.index === null
              ? current.responses
              : { ...current.responses, [entry.index]: response };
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
          index: null,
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
    const becameSummary = state.phase === 'summary' && !lastSummary.current;
    const changedItem = lastIndex.current !== state.index || lastQueue.current !== queueKey;
    lastIndex.current = state.index;
    lastSummary.current = state.phase === 'summary';
    lastQueue.current = queueKey;
    if (changedItem || becameSummary) headingRef.current?.focus();
  }, [state.index, state.phase, queueKey]);

  useEffect(() => {
    if (state.phase === 'hint') inputRef.current?.focus();
    if (state.phase === 'result') resultRef.current?.focus();
  }, [state.phase]);

  const finish = (
    index: number,
    item: ReviewItem,
    outcome: ReviewGrade,
    text: string,
    attempts: number,
  ) => {
    excludedItemIds.current.add(item.itemId);
    const id = createEventId ? createEventId() : defaultEventId();
    const request: ReviewAnswerRequest = {
      eventId: id,
      itemId: item.itemId,
      text,
      occurredAt: (now ? now() : new Date()).toISOString(),
    };
    setState((current) => ({
      ...current,
      phase: 'result',
      attempts,
      outcome,
      notice: '',
      currentRequestId: id,
      outcomes: { ...current.outcomes, [index]: outcome },
      pending: {
        ...current.pending,
        [id]: {
          request,
          index,
          holding: true,
          held: false,
          sending: false,
          failure: null,
        },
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
    const item = queue[state.index];
    if (!item || state.phase === 'result' || state.phase === 'summary') return;
    const text = state.input;
    if (text.trim() === '') {
      setState((current) => ({ ...current, notice: 'Digite uma resposta.' }));
      return;
    }
    if (Object.values(state.pending).some((entry) => entry.request.itemId === item.itemId)) {
      setState((current) => ({
        ...current,
        notice: 'Essa palavra já tem uma resposta aguardando envio.',
      }));
      return;
    }
    const outcome = gradeReview(text, item);
    const attempts = state.attempts + 1;
    if (outcome === 'incorrect' && attempts < REVIEW_ATTEMPTS) {
      setState((current) => ({
        ...current,
        phase: 'hint',
        attempts,
        notice: '',
      }));
      return;
    }
    finish(state.index, item, outcome, text, attempts);
  };

  const handleCheckClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const point = { detail: event.detail, clientX: event.clientX, clientY: event.clientY };
    if (state.phase === 'hint' && isGuardedTap(tapRef.current, point, Date.now())) {
      event.preventDefault();
      return;
    }
    if (event.detail !== 0) {
      tapRef.current = { time: Date.now(), x: event.clientX, y: event.clientY };
    }
  };

  const advance = () => {
    setState((current) => {
      if (current.index + 1 >= queue.length) {
        return { ...current, phase: 'summary', currentRequestId: null };
      }
      return {
        ...current,
        index: current.index + 1,
        phase: 'answering',
        input: '',
        attempts: 0,
        outcome: null,
        currentRequestId: null,
        notice: '',
      };
    });
  };

  const handleContinue = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const point = { detail: event.detail, clientX: event.clientX, clientY: event.clientY };
    if (isGuardedTap(tapRef.current, point, Date.now())) {
      event.preventDefault();
      return;
    }
    tapRef.current = null;
    advance();
  };

  const retryAll = () => {
    for (const entry of Object.values(state.pending)) {
      if (!entry.sending && !entry.holding) send(entry.request.eventId, entry.request);
    }
  };

  const offlineNotice = !isOnline ? (
    <p className="fr-offline" role="status">
      Você está sem conexão. Pode responder e tentar enviar depois.
    </p>
  ) : null;

  if (queue.length === 0) {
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
          <p className="fr-kicker">Revisão do dia</p>
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="fr-title">
            {pendingCount === 0 ? 'Nada para revisar hoje' : 'Respostas aguardando envio'}
          </h2>
        </div>
        {pendingCount === 0 ? (
          <p className="fr-text">
            Você está em dia. Volte amanhã ou faça uma lição para continuar praticando.
          </p>
        ) : (
          <div className="fr-pending" role="status">
            <p>
              {pendingCount === 1
                ? '1 resposta aguardando envio.'
                : `${pendingCount} respostas aguardando envio.`}
            </p>
            {pendingBusy && <p>Enviando sua resposta...</p>}
            {!pendingBusy && failedMessages.map((message) => <p key={message}>{message}</p>)}
            <button
              type="button"
              className="fr-secondary"
              onClick={retryAll}
              disabled={pendingBusy}
            >
              {pendingBusy ? 'Enviando...' : 'Tentar de novo'}
            </button>
          </div>
        )}
        {onExit && (
          <div className="fr-actions">
            <button type="button" className="fr-secondary" onClick={onExit}>
              Voltar
            </button>
          </div>
        )}
      </section>
    );
  }

  if (state.phase === 'summary') {
    const results = queue.map(
      (_, index) => state.responses[index]?.result ?? state.outcomes[index],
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
          <p className="fr-kicker">Revisão do dia</p>
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="fr-title">
            Revisão concluída
          </h2>
        </div>
        <p className="fr-text">
          Você revisou {queue.length} {queue.length === 1 ? 'palavra' : 'palavras'}.
        </p>
        <ul className="fr-summary">
          <li>Acertos: {correct}</li>
          <li>Para rever: {incorrect}</li>
          {xpAwarded > 0 && <li>XP recebido: {xpAwarded}</li>}
        </ul>
        {pendingCount > 0 && (
          <div className="fr-pending" role="status">
            <p>
              {pendingCount === 1
                ? '1 resposta aguardando envio.'
                : `${pendingCount} respostas aguardando envio.`}
            </p>
            {!isOnline && (
              <p>
                {pendingUnheld
                  ? 'Sem conexão. Parte das respostas não foi salva no aparelho.'
                  : 'Sem conexão. Elas serão enviadas quando a conexão voltar.'}
              </p>
            )}
            <button
              type="button"
              className="fr-secondary"
              onClick={retryAll}
              disabled={pendingBusy || !isOnline}
            >
              {pendingBusy ? 'Enviando...' : 'Tentar enviar de novo'}
            </button>
          </div>
        )}
        <div className="fr-actions">
          {onExit && (
            <button type="button" className="fr-primary" onClick={onExit}>
              Voltar
            </button>
          )}
        </div>
      </section>
    );
  }

  const item = queue[state.index]!;
  const pending = state.currentRequestId ? state.pending[state.currentRequestId] : undefined;
  const response = state.responses[state.index];
  const copy = state.outcome ? resultCopy(item, state.outcome) : null;

  return (
    <section className="fr-review" aria-labelledby={titleId}>
      {offlineNotice}
      <div className="fr-head">
        <p className="fr-kicker">Revisão do dia</p>
        <h2 id={titleId} ref={headingRef} tabIndex={-1} className="fr-title">
          Como se diz <span lang="pt-BR">“{item.pt}”</span>?
        </h2>
        <p className="fr-meta">
          {state.index + 1} de {queue.length}
        </p>
        <progress
          className="fr-progress"
          max={queue.length}
          value={state.index}
          aria-label="Progresso da revisão"
        />
      </div>

      {state.phase !== 'result' && (
        <form className="fr-form" onSubmit={handleSubmit} noValidate>
          <p className="fr-text">Escreva em {languageName}.</p>
          <label className="fr-label" htmlFor={inputId}>
            Sua resposta em {languageName}
          </label>
          <input
            id={inputId}
            ref={inputRef}
            className="fr-input"
            type="text"
            lang={targetLang}
            value={state.input}
            maxLength={500}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby={state.notice ? noticeId : undefined}
            onChange={(event) => {
              const value = event.target.value;
              setState((current) => ({ ...current, input: value, notice: '' }));
            }}
          />
          {state.notice && (
            <p className="fr-notice" id={noticeId} role="status">
              {state.notice}
            </p>
          )}
          {state.phase === 'hint' && (
            <div className="fr-feedback fr-hint" role="status">
              <strong>Dica</strong>
              <p>{hintFor(item.target)}</p>
            </div>
          )}
          <div className="fr-actions">
            <button type="submit" className="fr-primary" onClick={handleCheckClick}>
              {state.phase === 'hint' ? 'Tentar de novo' : 'Conferir'}
            </button>
          </div>
        </form>
      )}

      {state.phase === 'result' && copy && (
        <>
          <div
            ref={resultRef}
            tabIndex={-1}
            className={`fr-feedback ${copy.className}`}
            role="status"
          >
            <strong>
              <span aria-hidden="true">{copy.icon} </span>
              {copy.title}
            </strong>
            <p>{copy.text}</p>
            <p className="fr-answer">Sua resposta: “{state.input}”.</p>
          </div>

          {pending?.holding && (
            <p className="fr-sending" role="status">
              Preparando sua resposta...
            </p>
          )}
          {pending && !pending.holding && pending.sending && (
            <p className="fr-sending" role="status">
              Enviando sua resposta...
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
                Tentar de novo
              </button>
            </div>
          )}
          {!pending && response && (
            <p className="fr-sent" role="status">
              Resposta enviada.
            </p>
          )}

          <div className="fr-actions">
            <button type="button" className="fr-primary" onClick={handleContinue}>
              Continuar
            </button>
          </div>
        </>
      )}
    </section>
  );
}
