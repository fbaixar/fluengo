// Fila de envio do progresso do aparelho para POST /progress/sync, de contas e do visitante.
// Sem tela: a tela observa `getState`/`subscribe` e informa com honestidade o que está guardado.
import { syncEventSchema, type ErrorCode, type SyncEvent } from '@fluengo/contracts';
import { carryGuestStories } from '../stories/reading.ts';
import {
  createGuestStore,
  guestStorageKey,
  guestStore as defaultGuestStore,
  keepMs,
  timeZone as deviceTimeZone,
  type GuestStore,
} from '../storage/guest.ts';
import { createLock, LockUnavailableError, type SyncLocks } from './lock.ts';
import { createSender, type SendOutcome, type SessionOutcome, type SyncRequest } from './send.ts';
import {
  createSyncStore,
  maxSharedRetryMs,
  syncClaimPrefix,
  syncClosedPrefix,
  syncEventPrefix,
  syncRefusedPrefix,
  syncRejectedPrefix,
  syncRetryPrefix,
  type RejectedEvent,
  type RejectCode,
} from './storage.ts';

export type { RejectedEvent, RejectCode } from './storage.ts';

export type SyncStatus = 'idle' | 'sending' | 'pending' | 'failed';

export type SyncFailure =
  | 'offline'
  | 'network'
  | 'server'
  | 'rate-limit'
  | 'auth'
  | 'invalid'
  | 'invalid-response'
  | 'account-changed'
  | 'storage';

export interface SyncState {
  status: SyncStatus;
  pending: number;
  rejected: number;
  saved: boolean;
  failure: SyncFailure | null;
  retryAt: number | null;
}

export type QueueResult = 'saved' | 'memory';

/** O dono da fila sem conta, como o servidor o chama em `x-fluengo-expected-user`. */
const guestOwner = 'guest';

export interface SyncOptions {
  storage?: Storage;
  guestStorage?: Storage;
  guestStore?: GuestStore;
  send?: typeof fetch;
  baseUrl?: string;
  /** `null` força a alternativa sem Web Locks; omitido usa `navigator.locks` se existir. */
  locks?: SyncLocks | null;
  now?: () => number;
  timeZone?: () => string;
  isOnline?: () => boolean;
  autoSync?: boolean;
  /** A visita em curso deste aparelho. */
  visit?: () => string | null;
  /** O servidor não aceita mais a visita do visitante: registrar de novo. */
  onVisitClosed?: () => void;
  /** O aparelho não foi reconhecido: registra de novo. */
  onUnauthorized?: () => Promise<unknown>;
  retryBaseMs?: number;
  retryMaxMs?: number;
  requestTimeoutMs?: number;
  lockSettleMs?: number;
  lockPollMs?: number;
  lockLeaseMs?: number;
  onlineTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  focusTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  storageTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
}

export interface Sync {
  /**
   * `userId` é o id opaco de `GET /session` (nunca o e-mail); `null` é o visitante.
   * Ao entrar ou criar conta, o que o visitante ainda não enviou sobe primeiro com `guest: true`.
   */
  setAccount(userId: string | null): void;
  /** Na entrada: o que o visitante ainda não enviou passa a ser desta conta, na hora. */
  adopt(userId: string): void;
  /** Conta excluída: sai a fila dela, também a que ela herdou do visitante. */
  forget(userId: string): void;
  /** A visita chegou: grava nos eventos de visitante feitos antes da resposta. */
  stamp(visit: string): void;
  /** Valida pelo contrato e guarda para quem está usando; `memory` quando só coube na memória. */
  enqueue(event: SyncEvent): QueueResult;
  /** Envia agora até esvaziar ou até a primeira falha; a promessa resolve só no fim. */
  flush(): Promise<SyncState>;
  /** A visita em que um evento do visitante, ainda na fila, foi feito. */
  visitOf(eventId: string): string | undefined;
  getState(): SyncState;
  rejectedEvents(): RejectedEvent[];
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

const maxBatch = 200;
const allFailures: readonly SyncFailure[] = [
  'offline',
  'network',
  'server',
  'rate-limit',
  'auth',
  'invalid',
  'invalid-response',
  'account-changed',
  'storage',
];

function asFailure(value: string): SyncFailure | undefined {
  return allFailures.find((item) => item === value);
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function browserLocks(): SyncLocks | undefined {
  const found = (globalThis as { navigator?: { locks?: SyncLocks } }).navigator?.locks;
  if (!found) return undefined;
  return {
    request<T>(name: string, callback: () => Promise<T>): Promise<T> {
      return found.request(name, callback);
    },
  };
}

type BatchOutcome =
  | { kind: 'again' }
  | { kind: 'done' }
  | { kind: 'stop' }
  | { kind: 'wait'; failure: SyncFailure; until: number; attempts: number }
  | { kind: 'fail'; failure: SyncFailure; retryAfterMs: number | null; pause: boolean };

function sameState(a: SyncState, b: SyncState): boolean {
  return (
    a.status === b.status &&
    a.pending === b.pending &&
    a.rejected === b.rejected &&
    a.saved === b.saved &&
    a.failure === b.failure &&
    a.retryAt === b.retryAt
  );
}

export function createSync(options: SyncOptions = {}): Sync {
  const rawStorage = options.storage ?? browserStorage();
  const locks = options.locks === null ? undefined : (options.locks ?? browserLocks());
  const guestStorage = options.guestStorage ?? options.storage;
  const guest =
    options.guestStore ?? (guestStorage ? createGuestStore(guestStorage) : defaultGuestStore);
  const now = options.now ?? (() => Date.now());
  const store = createSyncStore(rawStorage, now);
  const zone = options.timeZone ?? deviceTimeZone;
  const isOnline =
    options.isOnline ??
    (() => {
      const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
      return nav?.onLine !== false;
    });
  const autoSync = options.autoSync ?? true;
  const baseDelay = options.retryBaseMs ?? 1000;
  const maxDelay = options.retryMaxMs ?? 60_000;
  const send =
    options.send ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const { sendSync: sender, checkSession } = createSender({
    send,
    baseUrl: options.baseUrl ?? import.meta.env?.VITE_API_URL ?? '/api',
    timeoutMs: options.requestTimeoutMs ?? 15_000,
    now,
  });
  const withLock = createLock({
    ...(locks ? { locks } : {}),
    ...(rawStorage ? { storage: rawStorage } : {}),
    now,
    ...(options.lockSettleMs === undefined ? {} : { settleMs: options.lockSettleMs }),
    ...(options.lockPollMs === undefined ? {} : { pollMs: options.lockPollMs }),
    ...(options.lockLeaseMs === undefined ? {} : { leaseMs: options.lockLeaseMs }),
  });
  const onlineTarget = options.onlineTarget ?? (typeof window !== 'undefined' ? window : undefined);
  const focusTarget = options.focusTarget ?? onlineTarget;
  const storageTarget =
    options.storageTarget ?? (typeof window !== 'undefined' ? window : undefined);

  const listeners = new Set<() => void>();

  let owner: string | null = null;
  let disposed = false;
  let failure: SyncFailure | null = null;
  let retryAt: number | null = null;
  let attempts = 0;
  let serverRetry = false;
  let paused = false;
  let sending = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timerAt = 0;
  let activeRun: Promise<SyncState> | null = null;
  let runOwner: string | null = null;
  let abortController: AbortController | null = null;
  /** Já registrou de novo por causa de um 401 do visitante, sem sucesso depois. */
  let reauthorized = false;

  const backoff = (attempt: number) =>
    Math.min(maxDelay, baseDelay * 2 ** Math.max(0, attempt - 1));

  const queueGuest = (ownerId: string) =>
    store.guestQueue(
      ownerId,
      () => {
        const events = guest.syncBatches(zone()).flatMap((batch) => batch.events);
        // Velho demais fica no aparelho, sem subir: nada sai sem o servidor confirmar.
        return events.filter(({ eventId }) => {
          const stamped = guest.stampedAt(eventId);
          return stamped === undefined || now() - stamped <= keepMs;
        });
      },
      guest.visitOf,
    );
  /** Do visitante, o que ele mesmo ainda pode enviar ou está esperando a visita. */
  const guestWaiting = () =>
    queueGuest(guestOwner).free.filter(({ eventId }) => {
      const visit = guest.visitOf(eventId);
      return visit === undefined || !store.closed(visit);
    });
  function loadSharedRetry(
    ownerId: string,
  ): { failure: SyncFailure; until: number; attempts: number } | null {
    const saved = store.loadRetry(ownerId, now());
    if (!saved) return null;
    const parsed = asFailure(saved.failure);
    if (!parsed) {
      store.clearRetry(ownerId);
      return null;
    }
    return { failure: parsed, until: saved.until, attempts: saved.attempts };
  }

  function buildState(): SyncState {
    const fromGuest = owner && owner !== guestOwner ? queueGuest(owner) : undefined;
    const waitingGuest = fromGuest
      ? fromGuest.mine.length + fromGuest.free.length
      : owner === guestOwner
        ? guestWaiting().length
        : 0;
    const pending = owner ? store.listEvents(owner).length + waitingGuest : 0;
    const rejected = owner ? store.listRejected(owner).length : 0;
    const status: SyncStatus = sending
      ? 'sending'
      : failure !== null
        ? 'failed'
        : pending > 0
          ? 'pending'
          : 'idle';
    const saved = store.saved && (waitingGuest === 0 || guest.saved());
    return {
      status,
      pending,
      rejected,
      saved,
      failure: owner ? failure : null,
      retryAt: owner ? retryAt : null,
    };
  }

  let state: SyncState = buildState();

  function emit(): void {
    if (disposed) return;
    const next = buildState();
    if (sameState(state, next)) return;
    state = next;
    for (const listener of [...listeners]) listener();
  }

  function cancelTimer(): void {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      timerAt = 0;
    }
  }

  function armTimer(at: number): void {
    if (disposed || !autoSync || owner === null || paused) return;
    const current = now();
    const target = Math.max(current, at);
    if (timer !== undefined) {
      if (timerAt <= target) return;
      clearTimeout(timer);
    }
    timerAt = target;
    timer = setTimeout(
      () => {
        timer = undefined;
        timerAt = 0;
        void automaticRun();
      },
      Math.max(0, target - current),
    );
  }

  function requestAuto(delay: number): void {
    if (disposed || !autoSync || owner === null || paused) return;
    if (!isOnline()) return;
    if (failure !== null && retryAt !== null && retryAt > now()) {
      armTimer(retryAt);
      return;
    }
    if (failure !== null && retryAt === null) return;
    armTimer(now() + delay);
  }

  async function automaticRun(): Promise<void> {
    if (disposed || owner === null || paused) return;
    if (activeRun) {
      armTimer(now() + 25);
      return;
    }
    if (!isOnline()) return;
    const shared = loadSharedRetry(owner);
    if (shared) {
      failure = shared.failure;
      retryAt = shared.until;
      attempts = shared.attempts;
      serverRetry = true;
      emit();
    }
    if (failure !== null && retryAt !== null && retryAt > now()) {
      armTimer(retryAt);
      return;
    }
    if (failure !== null && retryAt === null) return;
    await startRun();
  }

  const failed = (
    failure: SyncFailure,
    pause: boolean,
    retryAfterMs: number | null = null,
  ): BatchOutcome => ({ kind: 'fail', failure, retryAfterMs, pause });

  async function confirmOwner(
    passOwner: string,
    signal: AbortSignal,
  ): Promise<BatchOutcome | undefined> {
    const session: SessionOutcome = await checkSession(signal);
    if (disposed || owner !== passOwner) return { kind: 'stop' };
    if (session.kind === 'user') {
      return session.userId === passOwner ? undefined : failed('account-changed', true);
    }
    if (session.kind === 'none') return failed('account-changed', true);
    if (session.kind === 'aborted') return { kind: 'stop' };
    if (session.kind === 'auth') return failed('auth', true);
    if (session.kind === 'rate-limit') {
      return failed('rate-limit', false, session.retryAfterMs);
    }
    if (session.kind === 'server') return failed('server', false, session.retryAfterMs);
    if (session.kind === 'invalid') return failed('invalid', true);
    if (session.kind === 'invalid-response') return failed('invalid-response', false);
    return failed(isOnline() ? 'network' : 'offline', false);
  }

  function applyResults(
    targetOwner: string,
    sent: SyncEvent[],
    results: { eventId: string; status: 'applied' | 'duplicate' | 'rejected'; code?: ErrorCode }[],
    fromGuest: boolean,
  ): boolean {
    const byId = new Map(results.map((result) => [result.eventId, result]));
    let complete = true;
    for (const event of sent) {
      const result = byId.get(event.eventId);
      if (!result) {
        // Sem resposta para este evento: ele fica na fila; só apaga o que foi confirmado.
        complete = false;
        continue;
      }
      // Um por um: só sai do aparelho o evento que o servidor confirmou ou recusou.
      if (result.status === 'rejected') {
        const code: RejectCode = result.code ?? 'VALIDATION_FAILED';
        const rejectedAt = new Date(now()).toISOString();
        const stored = store.rejectEvent(targetOwner, event, code, rejectedAt);
        if (stored && fromGuest) store.settled(event.eventId, guest.settle(event.eventId));
      } else if (fromGuest) store.settled(event.eventId, guest.settle(event.eventId));
      else store.removeEvent(targetOwner, event.eventId);
    }
    // A posse só sai depois que os eventos saíram.
    if (fromGuest) store.releaseClaims(guest.onDevice);
    emit();
    return complete;
  }

  /** Um lote do visitante, de uma visita só. Só é chamada com a trava. */
  async function sendGuest(signal: AbortSignal): Promise<BatchOutcome> {
    if (!queueGuest(guestOwner).readable) return failed('storage', false);
    const ready = guestWaiting().filter(({ eventId }) => guest.visitOf(eventId) !== undefined);
    const first = ready[0];
    if (!first) return { kind: 'done' };
    const visit = guest.visitOf(first.eventId)!;
    const sent = ready.filter(({ eventId }) => guest.visitOf(eventId) === visit).slice(0, maxBatch);
    sending = true;
    emit();
    const request: SyncRequest = { timeZone: zone(), events: sent };
    const result = await sender(guestOwner, request, signal, visit);
    if (result.kind === 'aborted' || disposed || owner !== guestOwner) return { kind: 'stop' };
    if (result.kind === 'ok') {
      reauthorized = false;
      const complete = applyResults(guestOwner, sent, result.results, true);
      return complete ? { kind: 'again' } : failed('invalid-response', false);
    }
    if (result.kind === 'account-changed') {
      // Alguém entrou neste aparelho: o que era desta visita só sai por uma conta.
      store.closeVisit(visit);
      options.onVisitClosed?.();
      return { kind: 'again' };
    }
    if (result.kind === 'auth') {
      // Registra de novo uma vez; se continuar, espera como qualquer falha do servidor.
      if (reauthorized || !options.onUnauthorized) return failed('server', false);
      reauthorized = true;
      await options.onUnauthorized();
      return { kind: 'again' };
    }
    return failedSend(result);
  }

  function failedSend(
    result: Exclude<SendOutcome, { kind: 'ok' | 'account-changed' | 'aborted' | 'auth' }>,
  ): BatchOutcome {
    if (result.kind === 'rate-limit') return failed('rate-limit', false, result.retryAfterMs);
    if (result.kind === 'server') return failed('server', false, result.retryAfterMs);
    if (result.kind === 'invalid') return failed('invalid', true);
    if (result.kind === 'invalid-response') return failed('invalid-response', false);
    return failed(isOnline() ? 'network' : 'offline', false);
  }

  /** Um lote. Só é chamada com a trava. */
  async function attempt(passOwner: string): Promise<BatchOutcome> {
    if (disposed || owner !== passOwner || paused || !isOnline()) return { kind: 'stop' };
    const shared = loadSharedRetry(passOwner);
    if (shared) return { kind: 'wait', ...shared };
    if (serverRetry && failure !== null && retryAt !== null && retryAt > now()) {
      return { kind: 'wait', failure, until: retryAt, attempts };
    }
    // Com a trava não há prazo válido de outra aba: o que sobrou na chave está vencido.
    store.clearRetry(passOwner);
    if (failure !== null && retryAt !== null) {
      failure = null;
      retryAt = null;
      serverRetry = false;
      cancelTimer();
    }

    const controller = new AbortController();
    abortController = controller;
    try {
      if (passOwner === guestOwner) return await sendGuest(controller.signal);
      let visitor = queueGuest(passOwner);
      if (!visitor.readable) return failed('storage', false);
      if (visitor.free.length > 0) {
        const denied = await confirmOwner(passOwner, controller.signal);
        if (denied) return denied;
        // Relê depois da espera: a posse é o conjunto de agora, em uma gravação só.
        const { free } = queueGuest(passOwner);
        const ids = free.map((event) => event.eventId);
        // Com gravação pendente, algum deles pode existir só na memória desta aba.
        const volatile = !guest.saved();
        if (ids.length > 0 && !store.claim(passOwner, ids, volatile)) {
          return failed('storage', false);
        }
        if (ids.length > 0) carryGuestStories(passOwner);
        emit();
        visitor = queueGuest(passOwner);
        if (!visitor.readable) return failed('storage', false);
      }
      store.releaseClaims(guest.onDevice);
      // A conta que já tem a posse dos eventos do visitante é a dona das marcas também.
      if (visitor.mine.length > 0) carryGuestStories(passOwner);

      const fromGuest = visitor.mine.length > 0;
      // Um lote leva eventos de uma visita só; o da conta não leva visita.
      const visit = fromGuest ? guest.visitOf(visitor.mine[0]!.eventId) : undefined;
      let sent = (
        fromGuest
          ? visitor.mine.filter(({ eventId }) => guest.visitOf(eventId) === visit)
          : store.listEvents(passOwner).map((item) => item.event)
      ).slice(0, maxBatch);
      if (sent.length === 0) return { kind: 'done' };
      sending = true;
      emit();

      // Depois da resposta da sessão não há espera nem assinante até o POST.
      const denied = await confirmOwner(passOwner, controller.signal);
      if (denied) return denied;
      if (fromGuest) {
        // A posse é conferida de novo imediatamente antes do envio.
        const mine = new Set(queueGuest(passOwner).mine.map((event) => event.eventId));
        sent = sent.filter((event) => mine.has(event.eventId));
        if (sent.length === 0) return { kind: 'again' };
      }
      const request: SyncRequest = {
        ...(fromGuest && { guest: true }),
        timeZone: zone(),
        events: sent,
      };
      const result = await sender(passOwner, request, controller.signal, visit);
      if (result.kind === 'aborted' || disposed || owner !== passOwner) return { kind: 'stop' };
      if (result.kind === 'ok') {
        const complete = applyResults(passOwner, sent, result.results, fromGuest);
        return complete ? { kind: 'again' } : failed('invalid-response', false);
      }
      if (result.kind === 'account-changed') {
        // Mesmo que a conta já tenha voltado, só uma nova confirmação libera a fila.
        const session = await checkSession(controller.signal);
        if (controller.signal.aborted || disposed || owner !== passOwner) return { kind: 'stop' };
        // A sessão é a certa: a recusa é da visita, que é de outra pessoa. Espera pela dona.
        if (visit && session.kind === 'user' && session.userId === passOwner) {
          store.refuseVisit(passOwner, visit);
          return { kind: 'again' };
        }
        return failed('account-changed', true);
      }
      if (result.kind === 'auth') return failed('auth', true);
      return failedSend(result);
    } finally {
      if (abortController === controller) abortController = null;
      sending = false;
      emit();
    }
  }

  /**
   * Aplica o resultado do lote ainda com a trava, para o prazo do servidor estar gravado antes de
   * outra aba entrar. Devolve `true` se há outro lote a tentar.
   */
  function settle(passOwner: string, outcome: BatchOutcome): boolean {
    if (outcome.kind === 'stop' || owner !== passOwner) return false;
    if (outcome.kind === 'wait') {
      failure = outcome.failure;
      retryAt = outcome.until;
      attempts = outcome.attempts;
      serverRetry = outcome.failure === 'rate-limit' || outcome.failure === 'server';
      cancelTimer();
      emit();
      if (autoSync && retryAt > now()) armTimer(retryAt);
      return false;
    }
    cancelTimer();
    if (outcome.kind === 'again' || outcome.kind === 'done') {
      attempts = 0;
      failure = null;
      retryAt = null;
      serverRetry = false;
      emit();
      return outcome.kind === 'again';
    }
    failure = outcome.failure;
    if (outcome.pause) {
      if (outcome.failure === 'auth' || outcome.failure === 'account-changed') paused = true;
      retryAt = null;
      serverRetry = false;
      emit();
      return false;
    }
    attempts += 1;
    retryAt =
      now() + Math.min(maxSharedRetryMs, Math.max(backoff(attempts), outcome.retryAfterMs ?? 0));
    serverRetry =
      (outcome.failure === 'rate-limit' || outcome.failure === 'server') &&
      outcome.retryAfterMs !== null;
    if (serverRetry) {
      store.saveRetry(passOwner, { until: retryAt, failure: outcome.failure, attempts });
    }
    emit();
    if (autoSync) armTimer(retryAt);
    return false;
  }

  async function runPass(passOwner: string): Promise<SyncState> {
    let more = true;
    while (more) {
      if (disposed || owner !== passOwner || paused) break;
      if (!isOnline()) {
        emit();
        break;
      }
      try {
        more = await withLock(async () => settle(passOwner, await attempt(passOwner)));
      } catch (error) {
        if (!(error instanceof LockUnavailableError)) throw error;
        more = settle(passOwner, failed('storage', false));
      }
    }
    return state;
  }
  /** Há o que enviar agora? O que espera a visita não conta, senão o envio gira em falso. */
  const hasWork = () =>
    owner === guestOwner
      ? guestWaiting().some(({ eventId }) => guest.visitOf(eventId) !== undefined)
      : state.pending > 0;

  function startRun(): Promise<SyncState> {
    const startedOwner = owner;
    if (!startedOwner || disposed) return Promise.resolve(state);
    const ref: { promise?: Promise<SyncState> } = {};
    const promise = (async () => {
      try {
        await runPass(startedOwner);
      } catch {
        // Erro inesperado não pode perder a fila: trata como falha transitória.
        attempts += 1;
        failure = 'server';
        serverRetry = false;
        retryAt = now() + backoff(attempts);
        emit();
        if (autoSync) armTimer(retryAt);
      } finally {
        if (activeRun === ref.promise) {
          activeRun = null;
          runOwner = null;
        }
        sending = false;
        emit();
        if (!disposed && owner !== null && owner !== startedOwner) requestAuto(0);
        else if (
          !disposed &&
          owner === startedOwner &&
          failure === null &&
          autoSync &&
          isOnline() &&
          !paused &&
          hasWork()
        ) {
          requestAuto(0);
        }
      }
      return state;
    })();
    ref.promise = promise;
    activeRun = promise;
    runOwner = startedOwner;
    return promise;
  }

  async function flush(): Promise<SyncState> {
    const myOwner = owner;
    if (!myOwner) {
      emit();
      return state;
    }
    if (activeRun && runOwner === myOwner) return activeRun;
    if (activeRun) {
      try {
        await activeRun;
      } catch {
        // A passagem anterior termina sozinha; agora seguimos com a conta atual.
      }
    }
    if (disposed || owner !== myOwner) {
      emit();
      return state;
    }
    if (paused) {
      emit();
      return state;
    }
    const shared = loadSharedRetry(myOwner);
    if (shared) {
      failure = shared.failure;
      retryAt = shared.until;
      attempts = shared.attempts;
      serverRetry = true;
    }
    if (serverRetry && failure !== null && retryAt !== null && retryAt > now()) {
      cancelTimer();
      if (autoSync) armTimer(retryAt);
      emit();
      return state;
    }
    cancelTimer();
    if (failure !== null) {
      failure = null;
      retryAt = null;
      attempts = 0;
      serverRetry = false;
    }
    emit();
    if (!isOnline()) return state;
    return startRun();
  }

  function setAccount(userId: string | null): void {
    if (disposed) return;
    const next: string = userId ?? guestOwner;
    reauthorized = false;
    if (next === owner) {
      if (failure === 'auth' || failure === 'account-changed') {
        paused = false;
        failure = null;
        retryAt = null;
        attempts = 0;
        serverRetry = false;
        cancelTimer();
        emit();
        requestAuto(0);
      } else {
        const shared = loadSharedRetry(next);
        if (shared) {
          failure = shared.failure;
          retryAt = shared.until;
          attempts = shared.attempts;
          serverRetry = true;
          emit();
        } else if (serverRetry) {
          failure = null;
          retryAt = null;
          attempts = 0;
          serverRetry = false;
          emit();
        }
        requestAuto(0);
      }
      return;
    }
    owner = next;
    cancelTimer();
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
    failure = null;
    retryAt = null;
    attempts = 0;
    serverRetry = false;
    paused = false;
    sending = false;
    const shared = loadSharedRetry(next);
    if (shared) {
      failure = shared.failure;
      retryAt = shared.until;
      attempts = shared.attempts;
      serverRetry = true;
    }
    emit();
    requestAuto(0);
  }

  function adopt(userId: string): void {
    const ids = queueGuest(userId).free.map(({ eventId }) => eventId);
    if (ids.length > 0) store.claim(userId, ids, !guest.saved());
    emit();
  }

  function forget(userId: string): void {
    for (const eventId of store.forget(userId, (id) => guest.visitOf(id))) guest.settle(eventId);
    emit();
  }

  function stamp(visit: string): void {
    if (owner !== guestOwner) return;
    for (const { eventId } of queueGuest(guestOwner).free) guest.stamp(eventId, visit);
    emit();
    requestAuto(0);
  }

  function enqueue(raw: SyncEvent): QueueResult {
    const event = syncEventSchema.parse(raw);
    let result: QueueResult;
    if (owner === null || owner === guestOwner) {
      guest.add(event, options.visit?.() ?? null);
      result = guest.saved() ? 'saved' : 'memory';
    } else result = store.enqueueEvent(owner, event);
    emit();
    requestAuto(0);
    return result;
  }

  function rejectedEvents(): RejectedEvent[] {
    if (!owner) return [];
    return structuredClone(store.listRejected(owner));
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }

  function onOnline(): void {
    if (disposed || owner === null || paused) return;
    const shared = loadSharedRetry(owner);
    if (shared) {
      failure = shared.failure;
      retryAt = shared.until;
      attempts = shared.attempts;
      serverRetry = true;
    }
    // Voltar a conexão só antecipa espera de falha de rede; 429/503 continuam respeitando a espera.
    if (failure === 'network' || failure === 'offline') {
      cancelTimer();
      failure = null;
      retryAt = null;
      attempts = 0;
      serverRetry = false;
      emit();
    }
    if (failure !== null && retryAt === null) return;
    if (failure !== null && retryAt !== null && retryAt > now()) {
      if (autoSync) armTimer(retryAt);
      return;
    }
    if (autoSync) requestAuto(0);
  }

  function onFocus(): void {
    if (disposed || owner === null || paused) return;
    const shared = loadSharedRetry(owner);
    if (shared) {
      failure = shared.failure;
      retryAt = shared.until;
      attempts = shared.attempts;
      serverRetry = true;
      emit();
    }
    if (failure !== null && retryAt === null) return;
    if (failure !== null && retryAt !== null && retryAt > now()) {
      if (autoSync) armTimer(retryAt);
      return;
    }
    if (autoSync) requestAuto(0);
  }

  function onStorage(raw: Event): void {
    if (disposed) return;
    const key = (raw as StorageEvent).key;
    const ours =
      key === null ||
      key.startsWith(guestStorageKey) ||
      key.startsWith(syncEventPrefix) ||
      key.startsWith(syncRejectedPrefix) ||
      key.startsWith(syncRetryPrefix) ||
      key.startsWith(syncClaimPrefix) ||
      key.startsWith(syncClosedPrefix) ||
      key.startsWith(syncRefusedPrefix);
    if (!ours) return;
    if (owner !== null) {
      const shared = loadSharedRetry(owner);
      if (shared) {
        failure = shared.failure;
        retryAt = shared.until;
        attempts = shared.attempts;
        serverRetry = true;
      } else if (serverRetry) {
        failure = null;
        retryAt = null;
        attempts = 0;
        serverRetry = false;
      }
    }
    emit();
    if (owner !== null && !paused) requestAuto(0);
  }

  onlineTarget?.addEventListener('online', onOnline);
  focusTarget?.addEventListener('focus', onFocus);
  storageTarget?.addEventListener('storage', onStorage);

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    cancelTimer();
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
    onlineTarget?.removeEventListener('online', onOnline);
    focusTarget?.removeEventListener('focus', onFocus);
    storageTarget?.removeEventListener('storage', onStorage);
    listeners.clear();
  }

  return {
    setAccount,
    adopt,
    forget,
    stamp,
    enqueue,
    flush,
    visitOf: (eventId) => guest.visitOf(eventId),
    getState: () => state,
    rejectedEvents,
    subscribe,
    dispose,
  };
}
