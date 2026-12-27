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
import { createLock, type SyncLocks } from './lock.ts';
import { createSender, type SyncRequest } from './send.ts';
import {
  addOwnerEvent,
  addRejectedEvent,
  createMemoryStorage,
  createSyncStore,
  moveToRejected,
  removeOwnerEvent,
  syncStorageKey,
  type SyncData,
  type RejectedEvent,
  type RejectCode,
} from './storage.ts';

export type { RejectedEvent, RejectCode } from './storage.ts';

export type SyncStatus = 'idle' | 'sending' | 'pending' | 'failed';

export type SyncFailure =
  'offline' | 'network' | 'server' | 'rate-limit' | 'auth' | 'invalid' | 'invalid-response';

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
  const lockStorage = rawStorage ?? createMemoryStorage();
  const locks = options.locks === null ? undefined : (options.locks ?? browserLocks());
  const guestStorage = options.guestStorage ?? rawStorage;
  const guest =
    options.guestStore ?? (options.storage ? createGuestStore(options.storage) : defaultGuestStore);
  const store = createSyncStore(rawStorage);
  const now = options.now ?? (() => Date.now());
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
  const sender = createSender({
    send,
    baseUrl: options.baseUrl ?? import.meta.env?.VITE_API_URL ?? '/api',
    timeoutMs: options.requestTimeoutMs ?? 15_000,
    now,
  });
  const withLock = createLock({
    ...(locks ? { locks } : {}),
    storage: lockStorage,
    now,
    ...(options.lockSettleMs === undefined ? {} : { settleMs: options.lockSettleMs }),
    ...(options.lockPollMs === undefined ? {} : { pollMs: options.lockPollMs }),
    ...(options.lockLeaseMs === undefined ? {} : { leaseMs: options.lockLeaseMs }),
  });
  const onlineTarget = options.onlineTarget ?? (typeof window !== 'undefined' ? window : undefined);
  const storageTarget =
    options.storageTarget ?? (typeof window !== 'undefined' ? window : undefined);

  const listeners = new Set<() => void>();
  const guestAcked = new Set<string>();

  let owner: string | null = null;
  let disposed = false;
  let failure: SyncFailure | null = null;
  let retryAt: number | null = null;
  let attempts = 0;
  let authPaused = false;
  let sending = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timerAt = 0;
  let activeRun: Promise<SyncState> | null = null;
  let runOwner: string | null = null;
  let abortController: AbortController | null = null;

  const backoff = (attempt: number) =>
    Math.min(maxDelay, baseDelay * 2 ** Math.max(0, attempt - 1));

  function pendingGuestEvents(data: SyncData): SyncEvent[] {
    const done = new Set([...data.guestDone, ...guestAcked]);
    return guest
      .syncBatches(zone())
      .flatMap((batch) => batch.events)
      .filter((event) => !done.has(event.eventId));
  }

  function buildState(): SyncState {
    const data = store.read();
    const queue = owner ? data.owners.find((item) => item.ownerId === owner) : undefined;
    const guestEvents = owner ? pendingGuestEvents(data) : [];
    const pending = owner ? (queue?.events.length ?? 0) + guestEvents.length : 0;
    const rejected = owner ? (queue?.rejected.length ?? 0) : 0;
    const status: SyncStatus = sending
      ? 'sending'
      : failure !== null
        ? 'failed'
        : pending > 0
          ? 'pending'
          : 'idle';
    const saved = store.saved && (guestEvents.length === 0 || guest.saved());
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
    if (disposed || !autoSync || owner === null || authPaused) return;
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
    if (disposed || !autoSync || owner === null || authPaused) return;
    if (!isOnline()) return;
    if (failure !== null && retryAt !== null && retryAt > now()) {
      armTimer(retryAt);
      return;
    }
    armTimer(now() + delay);
  }

  async function automaticRun(): Promise<void> {
    if (disposed || owner === null || authPaused) return;
    if (activeRun) {
      armTimer(now() + 25);
      return;
    }
    if (!isOnline()) return;
    if (failure !== null && retryAt !== null && retryAt > now()) {
      armTimer(retryAt);
      return;
    }
    await startRun();
  }

  function confirmGuestEvent(eventId: string): void {
    guestAcked.add(eventId);
    const removed = removeGuestEvent(guestStorage, eventId);
    if (removed) {
      const data = store.read();
      if (data.guestDone.includes(eventId)) {
        store.update((current) => {
          current.guestDone = current.guestDone.filter((id) => id !== eventId);
        });
      }
    } else {
      store.update((current) => {
        if (!current.guestDone.includes(eventId)) current.guestDone.push(eventId);
      });
    }
    emit();
  }

  function cleanupGuestDone(data: SyncData): void {
    if (data.guestDone.length === 0) return;
    const remaining: string[] = [];
    for (const eventId of data.guestDone) {
      const removed = removeGuestEvent(guestStorage, eventId);
      if (removed) guestAcked.add(eventId);
      else remaining.push(eventId);
    }
    if (remaining.length !== data.guestDone.length) {
      store.update((current) => {
        current.guestDone = remaining;
      });
    }
  }

  function applyResults(
    targetOwner: string,
    sent: SyncEvent[],
    results: { eventId: string; status: 'applied' | 'duplicate' | 'rejected'; code?: ErrorCode }[],
    isGuest: boolean,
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
        store.update((data) => {
          if (isGuest) {
            addRejectedEvent(data, targetOwner, {
              eventId: event.eventId,
              code,
              rejectedAt,
              event,
            });
          } else {
            moveToRejected(data, targetOwner, event.eventId, event, code, rejectedAt);
          }
        });
        emit();
        if (isGuest) confirmGuestEvent(event.eventId);
        continue;
      }
      if (isGuest) {
        confirmGuestEvent(event.eventId);
      } else {
        // Um por um: só sai do aparelho o evento que o servidor confirmou.
        store.update((data) => removeOwnerEvent(data, targetOwner, event.eventId));
        emit();
      }
    }
    return complete;
  }

  async function runPass(passOwner: string): Promise<SyncState> {
    for (;;) {
      if (disposed || owner !== passOwner || authPaused) break;
      if (!isOnline()) {
        emit();
        break;
      }

      const outcome = await withLock<BatchOutcome>(async () => {
        if (disposed || owner !== passOwner || authPaused || !isOnline()) {
          return { kind: 'stop' };
        }
        const initial = store.read();
        cleanupGuestDone(initial);
        const data = store.read();
        const guestEvents = pendingGuestEvents(data);
        let sent: SyncEvent[];
        let request: SyncRequest;
        let isGuest: boolean;
        if (guestEvents.length > 0) {
          sent = guestEvents.slice(0, maxBatch);
          request = { guest: true, timeZone: zone(), events: sent };
          isGuest = true;
        } else {
          const queue = data.owners.find((item) => item.ownerId === passOwner);
          if (!queue || queue.events.length === 0) {
            return { kind: 'done' };
          }
          sent = queue.events.slice(0, maxBatch);
          request = { timeZone: zone(), events: sent };
          isGuest = false;
        }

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
            const complete = applyResults(passOwner, sent, result.results, isGuest);
            return complete
              ? { kind: 'again' }
              : { kind: 'fail', failure: 'invalid-response', retryAfterMs: null, pause: false };
          }
          if (result.kind === 'auth') {
            return { kind: 'fail', failure: 'auth', retryAfterMs: null, pause: true };
          }
          if (result.kind === 'rate-limit') {
            return {
              kind: 'fail',
              failure: 'rate-limit',
              retryAfterMs: result.retryAfterMs,
              pause: false,
            };
          }
          if (result.kind === 'server') {
            return {
              kind: 'fail',
              failure: 'server',
              retryAfterMs: result.retryAfterMs,
              pause: false,
            };
          }
          if (result.kind === 'invalid') {
            return { kind: 'fail', failure: 'invalid', retryAfterMs: null, pause: true };
          }
          if (result.kind === 'invalid-response') {
            return { kind: 'fail', failure: 'invalid-response', retryAfterMs: null, pause: false };
          }
          return {
            kind: 'fail',
            failure: isOnline() ? 'network' : 'offline',
            retryAfterMs: null,
            pause: false,
          };
        } finally {
          if (abortController === controller) abortController = null;
          sending = false;
          emit();
        }
      });

      if (outcome.kind === 'again') {
        attempts = 0;
        failure = null;
        retryAt = null;
        cancelTimer();
        emit();
        continue;
      }
      if (outcome.kind === 'done') {
        attempts = 0;
        failure = null;
        retryAt = null;
        cancelTimer();
        emit();
        break;
      }
      if (outcome.kind === 'stop') break;

      cancelTimer();
      failure = outcome.failure;
      if (outcome.pause) {
        if (outcome.failure === 'auth') authPaused = true;
        retryAt = null;
        emit();
        break;
      }
      attempts += 1;
      const delay = Math.max(backoff(attempts), outcome.retryAfterMs ?? 0);
      retryAt = now() + delay;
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
          !authPaused &&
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
    if (authPaused) {
      emit();
      return state;
    }
    cancelTimer();
    failure = null;
    retryAt = null;
    attempts = 0;
    emit();
    if (!isOnline()) return state;
    return startRun();
  }

  function setAccount(next: string | null): void {
    if (disposed) return;
    if (next === owner) {
      if (next !== null && failure === 'auth') {
        authPaused = false;
        failure = null;
        retryAt = null;
        attempts = 0;
        cancelTimer();
        emit();
        requestAuto(0);
      } else if (next !== null) {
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
    authPaused = false;
    sending = false;
    emit();
    if (next !== null) requestAuto(0);
  }

  function enqueue(raw: SyncEvent): QueueResult {
    const event = syncEventSchema.parse(raw);
    if (!owner) return 'no-account';
    const ownerId = owner;
    const { saved } = store.update((data) => addOwnerEvent(data, ownerId, event));
    emit();
    requestAuto(0);
    return saved ? 'saved' : 'memory';
  }

  function rejectedEvents(): RejectedEvent[] {
    if (!owner) return [];
    const data = store.read();
    const queue = data.owners.find((item) => item.ownerId === owner);
    return queue ? structuredClone(queue.rejected) : [];
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }

  function onOnline(): void {
    if (disposed || owner === null || authPaused) return;
    cancelTimer();
    failure = null;
    retryAt = null;
    attempts = 0;
    emit();
    if (autoSync) requestAuto(0);
  }

  function onStorage(raw: Event): void {
    if (disposed) return;
    const key = (raw as StorageEvent).key;
    if (key !== null && key !== syncStorageKey && key !== guestStorageKey) return;
    emit();
    if (owner !== null && !authPaused) requestAuto(0);
  }

  onlineTarget?.addEventListener('online', onOnline);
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
