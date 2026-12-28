// Confirma com o servidor se há conexão. `navigator.onLine` é só um aviso, nunca a prova.
import { networkEvent } from './network.ts';

export type ConnectionStatus = 'checking' | 'online' | 'offline';

export interface ConnectionState {
  status: ConnectionStatus;
  probing: boolean;
}

export interface Connection {
  getState(): ConnectionState;
  subscribe(listener: () => void): () => void;
  start(): void;
  dispose(): void;
  /** `force` antecipa a espera do evento ou do toque, sem repetir um pedido em andamento. */
  check(force?: boolean): Promise<boolean>;
  /** Uma resposta do servidor (ou a falta dela) já confirma o estado. */
  report(ok: boolean): void;
}

export interface ConnectionOptions {
  probe?: () => Promise<boolean>;
  probeOnStart?: boolean;
  now?: () => number;
  minProbeGapMs?: number;
  heartbeatMs?: number;
  retryDelaysMs?: readonly number[];
  events?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null;
  visibility?: () => DocumentVisibilityState;
}

const defaultRetryDelays = [3000, 6000, 12000, 20000, 30000] as const;
const apiBase = import.meta.env?.VITE_API_URL ?? '/api';

export async function pingServer(
  send: typeof fetch = (...args) => fetch(...args),
  timeoutMs = 4000,
): Promise<boolean> {
  try {
    const response = await send(`${apiBase}/health`, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function createConnection(options: ConnectionOptions = {}): Connection {
  const probe = options.probe ?? (() => pingServer());
  const probeOnStart = options.probeOnStart ?? false;
  const now = options.now ?? (() => Date.now());
  const minGap = options.minProbeGapMs ?? 1000;
  const heartbeatMs = options.heartbeatMs ?? 20_000;
  const retryDelays = options.retryDelaysMs ?? defaultRetryDelays;
  const events =
    options.events === undefined ? (typeof window !== 'undefined' ? window : null) : options.events;
  const visibility =
    options.visibility ??
    (() => (typeof document === 'undefined' ? 'visible' : document.visibilityState));

  const listeners = new Set<() => void>();
  let running = false;
  let bootChecked = false;
  let status: ConnectionStatus = probeOnStart ? 'checking' : 'online';
  let probing = false;
  let state: ConnectionState = { status, probing };
  let inFlight: Promise<boolean> | null = null;
  let lastProbeAt = 0;
  let retryIndex = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let heartbeatTimer: ReturnType<typeof setInterval> | undefined;

  function emit(): void {
    if (state.status === status && state.probing === probing) return;
    state = { status, probing };
    for (const listener of [...listeners]) listener();
  }
  function clearRetry(): void {
    if (retryTimer !== undefined) {
      clearTimeout(retryTimer);
      retryTimer = undefined;
    }
  }
  function scheduleRetry(): void {
    if (!running) return;
    clearRetry();
    const delay = retryDelays[Math.min(retryIndex, retryDelays.length - 1)] ?? 30_000;
    retryIndex += 1;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if (running && status !== 'online') void check(false);
    }, delay);
  }
  function check(force = false): Promise<boolean> {
    if (!running) return Promise.resolve(status === 'online');
    if (inFlight) return inFlight;
    const at = now();
    const gap = force ? Math.min(minGap, 250) : minGap;
    if (at - lastProbeAt < gap) return Promise.resolve(status === 'online');
    lastProbeAt = at;
    probing = true;
    emit();
    const run = (async () => {
      let ok: boolean;
      try {
        ok = await probe();
      } catch {
        ok = false;
      }
      if (!running) return ok;
      probing = false;
      if (ok) {
        retryIndex = 0;
        clearRetry();
        status = 'online';
      } else {
        status = 'offline';
        scheduleRetry();
      }
      emit();
      return ok;
    })();
    inFlight = run;
    void run.finally(() => {
      if (inFlight === run) inFlight = null;
    });
    return run;
  }
  function report(ok: boolean): void {
    if (!running) return;
    if (ok) {
      retryIndex = 0;
      clearRetry();
      status = 'online';
      emit();
      return;
    }
    status = 'offline';
    emit();
    scheduleRetry();
  }
  function onOnline(): void {
    void check(true);
  }
  function onOffline(): void {
    void check(true);
  }
  function onNetwork(event: Event): void {
    const ok = (event as CustomEvent<unknown>).detail;
    if (typeof ok === 'boolean') report(ok);
  }
  function onVisibility(): void {
    if (visibility() !== 'visible' || status !== 'online') return;
    if (now() - lastProbeAt >= heartbeatMs / 2) void check(false);
  }

  function start(): void {
    if (running) return;
    running = true;
    events?.addEventListener('online', onOnline);
    events?.addEventListener('offline', onOffline);
    events?.addEventListener(networkEvent, onNetwork);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    heartbeatTimer = setInterval(() => {
      if (running && status === 'online' && visibility() !== 'hidden') void check(false);
    }, heartbeatMs);
    if (status === 'offline') scheduleRetry();
    if (probeOnStart && !bootChecked) {
      bootChecked = true;
      void check(true);
    }
  }
  function dispose(): void {
    if (!running) return;
    running = false;
    events?.removeEventListener('online', onOnline);
    events?.removeEventListener('offline', onOffline);
    events?.removeEventListener(networkEvent, onNetwork);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
    clearRetry();
    if (heartbeatTimer !== undefined) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = undefined;
    }
    probing = false;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    start,
    dispose,
    check,
    report,
  };
}
