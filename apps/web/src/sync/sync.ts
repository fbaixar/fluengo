// Fila de envio do progresso do aparelho para POST /progress/sync.
// Sem tela: a tela observa `getState`/`subscribe` e informa com honestidade o que está guardado.
import { syncEventSchema, type ErrorCode, type SyncEvent } from '@fluengo/contracts';
import {
  createGuestStore,
  guestStore as defaultGuestStore,
  timeZone as deviceTimeZone,
  type GuestStore,
} from '../storage/guest.ts';
import { guestStorageKey, removeGuestEvent } from './guest-ack.ts';
import { createLock, LockUnavailableError, type SyncLocks } from './lock.ts';
import { createSender, type SessionOutcome, type SyncRequest } from './send.ts';
import {
  createSyncStore,
  maxSharedRetryMs,
  syncDonePrefix,
  syncEventPrefix,
  syncRejectedPrefix,
  syncRetryPrefix,
  syncStorageKey,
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

export type QueueResult = 'saved' | 'memory' | 'no-account';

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
   * `userId` é o id opaco de `GET /session` (nunca o e-mail); `null` ao sair.
   * Ao entrar ou criar conta, o visitante sobe primeiro com `guest: true`.
   */
  setAccount(userId: string | null): void;
  /** Valida pelo contrato e guarda para a conta atual; `memory` quando só coube na memória. */
  enqueue(event: SyncEvent): QueueResult;
  /** Envia agora até esvaziar ou até a primeira falha; a promessa resolve só no fim. */
  flush(): Promise<SyncState>;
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
  const guestStorage = options.guestStorage ?? rawStorage;
  const guest =
    options.guestStore ?? (options.storage ? createGuestStore(options.storage) : defaultGuestStore);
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

  const backoff = (attempt: number) =>
    Math.min(maxDelay, baseDelay * 2 ** Math.max(0, attempt - 1));

  function readGuestEvents(): SyncEvent[] {
    return guest.syncBatches(zone()).flatMap((batch) => batch.events);
  }

  function guestIsFree(eventId: string): boolean {
    return !store.findEventOwner(eventId) && !store.isDoneEvent(eventId);
  }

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
    const queueEvents = owner ? store.listEvents(owner) : [];
    const waitingGuest = owner ? guestEvents().length : 0;
    const pending = owner ? queueEvents.length + waitingGuest : 0;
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

  function guestEvents(): SyncEvent[] {
    return readGuestEvents().filter((event) => guestIsFree(event.eventId));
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

  /** Antes do primeiro envio, grava e confere a cópia na conta e só depois tira a original. */
  function claimGuestEvents(ownerId: string): boolean {
    const guestEvents = readGuestEvents();
    for (const event of guestEvents) {
      const copy = store.copyGuestEvent(ownerId, event);
      if (copy === 'failed') return false;
      if (copy === 'owned-other') continue;
      removeGuestEvent(guestStorage, event.eventId);
    }
    emit();
    return true;
  }

  function cleanupGuestAfterOwnerEvent(eventId: string): void {
    if (!removeGuestEvent(guestStorage, eventId)) store.markDone(eventId);
  }

  const failed = (
    failure: SyncFailure,
    pause: boolean,
    retryAfterMs: number | null = null,
  ): BatchOutcome => ({ kind: 'fail', failure, retryAfterMs, pause });

  async function confirmOwner(passOwner: string): Promise<BatchOutcome | undefined> {
    const controller = new AbortController();
    abortController = controller;
    let session: SessionOutcome;
    try {
      session = await checkSession(controller.signal);
    } finally {
      if (abortController === controller) abortController = null;
    }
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
      if (result.status === 'rejected') {
        const code: RejectCode = result.code ?? 'VALIDATION_FAILED';
        const rejectedAt = new Date(now()).toISOString();
        store.rejectEvent(targetOwner, event, code, rejectedAt);
        if (fromGuest) cleanupGuestAfterOwnerEvent(event.eventId);
        emit();
        continue;
      }
      // Um por um: só sai do aparelho o evento que o servidor confirmou.
      store.removeEvent(targetOwner, event.eventId);
      if (fromGuest) cleanupGuestAfterOwnerEvent(event.eventId);
      emit();
    }
    return complete;
  }

  async function runPass(passOwner: string): Promise<SyncState> {
    for (;;) {
      if (disposed || owner !== passOwner || paused) break;
      if (!isOnline()) {
        emit();
        break;
      }

      let outcome: BatchOutcome;
      try {
        outcome = await withLock<BatchOutcome>(async () => {
          if (disposed || owner !== passOwner || paused || !isOnline()) {
            return { kind: 'stop' };
          }
          const shared = loadSharedRetry(passOwner);
          if (shared) {
            return {
              kind: 'wait',
              failure: shared.failure,
              until: shared.until,
              attempts: shared.attempts,
            };
          }
          if (serverRetry && failure !== null && retryAt !== null && retryAt > now()) {
            return { kind: 'wait', failure, until: retryAt, attempts };
          }
          if (failure !== null && retryAt !== null) {
            failure = null;
            retryAt = null;
            serverRetry = false;
            cancelTimer();
            store.clearRetry(passOwner);
          }
          if (!store.migrateLegacy()) return failed('storage', true);

          const storedGuest = readGuestEvents();
          const needsGuest = storedGuest.some((event) => {
            const existing = store.findEventOwner(event.eventId);
            return existing === undefined || existing.ownerId === passOwner;
          });
          if (store.listEvents(passOwner).length === 0 && !needsGuest) {
            return { kind: 'done' };
          }
          if (needsGuest) {
            const denied = await confirmOwner(passOwner);
            if (denied) return denied;
            if (!claimGuestEvents(passOwner)) return failed('storage', true);
          }

          const queued = store.listEvents(passOwner);
          if (queued.length === 0) return { kind: 'done' };
          const guestQueue = queued.filter((item) => item.guest);
          const accountQueue = queued.filter((item) => !item.guest);
          let sent: SyncEvent[];
          let request: SyncRequest;
          let fromGuest: boolean;
          if (guestQueue.length > 0) {
            sent = guestQueue.slice(0, maxBatch).map((item) => item.event);
            request = { guest: true, timeZone: zone(), events: sent };
            fromGuest = true;
          } else {
            sent = accountQueue.slice(0, maxBatch).map((item) => item.event);
            request = { timeZone: zone(), events: sent };
            fromGuest = false;
          }

          // A verificação de sessão fica logo antes do POST, depois de toda migração.
          const denied = await confirmOwner(passOwner);
          if (denied) return denied;

          sending = true;
          emit();
          const controller = new AbortController();
          abortController = controller;
          try {
            const result = await sender(request, controller.signal);
            if (result.kind === 'aborted' || disposed || owner !== passOwner) {
              return { kind: 'stop' };
            }
            if (result.kind === 'ok') {
              const complete = applyResults(passOwner, sent, result.results, fromGuest);
              return complete ? { kind: 'again' } : failed('invalid-response', false);
            }
            if (result.kind === 'auth') return failed('auth', true);
            if (result.kind === 'rate-limit') {
              return failed('rate-limit', false, result.retryAfterMs);
            }
            if (result.kind === 'server') return failed('server', false, result.retryAfterMs);
            if (result.kind === 'invalid') return failed('invalid', true);
            if (result.kind === 'invalid-response') return failed('invalid-response', false);
            return failed(isOnline() ? 'network' : 'offline', false);
          } finally {
            if (abortController === controller) abortController = null;
            sending = false;
            emit();
          }
        });
      } catch (error) {
        if (error instanceof LockUnavailableError) outcome = failed('storage', false);
        else throw error;
      }

      if (outcome.kind === 'wait') {
        failure = outcome.failure;
        retryAt = outcome.until;
        attempts = outcome.attempts;
        serverRetry = outcome.failure === 'rate-limit' || outcome.failure === 'server';
        cancelTimer();
        emit();
        if (autoSync && retryAt > now()) armTimer(retryAt);
        break;
      }
      if (outcome.kind === 'again') {
        attempts = 0;
        failure = null;
        retryAt = null;
        serverRetry = false;
        cancelTimer();
        store.clearRetry(passOwner);
        emit();
        continue;
      }
      if (outcome.kind === 'done') {
        attempts = 0;
        failure = null;
        retryAt = null;
        serverRetry = false;
        cancelTimer();
        store.clearRetry(passOwner);
        emit();
        break;
      }
      if (outcome.kind === 'stop') break;

      cancelTimer();
      failure = outcome.failure;
      if (outcome.pause) {
        if (outcome.failure === 'auth' || outcome.failure === 'account-changed') paused = true;
        retryAt = null;
        serverRetry = false;
        store.clearRetry(passOwner);
        emit();
        break;
      }
      attempts += 1;
      const delay = Math.min(
        maxSharedRetryMs,
        Math.max(backoff(attempts), outcome.retryAfterMs ?? 0),
      );
      retryAt = now() + delay;
      const serverDeadline =
        (outcome.failure === 'rate-limit' || outcome.failure === 'server') &&
        outcome.retryAfterMs !== null;
      serverRetry = serverDeadline;
      if (serverDeadline) {
        store.saveRetry(passOwner, { until: retryAt, failure: outcome.failure, attempts });
      } else {
        store.clearRetry(passOwner);
      }
      emit();
      if (autoSync) armTimer(retryAt);
      break;
    }
    return state;
  }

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
        store.clearRetry(startedOwner);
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
          state.pending > 0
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
      store.clearRetry(myOwner);
    }
    emit();
    if (!isOnline()) return state;
    return startRun();
  }

  function setAccount(next: string | null): void {
    if (disposed) return;
    if (next === owner) {
      if (next !== null && (failure === 'auth' || failure === 'account-changed')) {
        paused = false;
        failure = null;
        retryAt = null;
        attempts = 0;
        serverRetry = false;
        cancelTimer();
        store.clearRetry(next);
        emit();
        requestAuto(0);
      } else if (next !== null) {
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
    if (next !== null) {
      const shared = loadSharedRetry(next);
      if (shared) {
        failure = shared.failure;
        retryAt = shared.until;
        attempts = shared.attempts;
        serverRetry = true;
      }
    }
    emit();
    if (next !== null) requestAuto(0);
  }

  function enqueue(raw: SyncEvent): QueueResult {
    const event = syncEventSchema.parse(raw);
    if (!owner) return 'no-account';
    const result = store.enqueueEvent(owner, event);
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
      store.clearRetry(owner);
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
      key === syncStorageKey ||
      key === guestStorageKey ||
      key.startsWith(syncEventPrefix) ||
      key.startsWith(syncRejectedPrefix) ||
      key.startsWith(syncRetryPrefix) ||
      key.startsWith(syncDonePrefix);
    if (!ours) return;
    if (owner !== null) {
      const shared = loadSharedRetry(owner);
      if (shared) {
        failure = shared.failure;
        retryAt = shared.until;
        attempts = shared.attempts;
        serverRetry = true;
      } else if (failure !== null && retryAt !== null) {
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
    enqueue,
    flush,
    getState: () => state,
    rejectedEvents,
    subscribe,
    dispose,
  };
}
