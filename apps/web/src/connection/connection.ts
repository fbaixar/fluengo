// Confirma com o servidor se há conexão. `navigator.onLine` é só um aviso, nunca a prova.
import { networkEvent } from './network.ts';

export type ConnectionStatus = 'checking' | 'online' | 'offline' | 'server';
/** `silent`: ninguém respondeu nem recusou dentro do prazo. */
export type ProbeOutcome = 'ok' | 'offline' | 'server' | 'silent';
export type ProbeResult = boolean | ProbeOutcome;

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
  probe?: () => Promise<ProbeResult>;
  probeOnStart?: boolean;
  now?: () => number;
  minProbeGapMs?: number;
  heartbeatMs?: number;
  /** Há atividade aberta? Sem ela, a consulta periódica é a de `idleHeartbeatMs`. */
  activity?: () => boolean;
  idleHeartbeatMs?: number;
  /** Espera entre a primeira falha estando online e a consulta que confirma a queda. */
  confirmDelayMs?: number;
  retryDelaysMs?: readonly number[];
  events?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null;
  visibility?: () => DocumentVisibilityState;
  visibilityTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null;
}

const defaultRetryDelays = [3000, 6000, 12000, 20000, 30000] as const;
const apiBase = import.meta.env?.VITE_API_URL ?? '/api';
/** A mesma tolerância do cliente da API: rede lenta não é queda. */
export const healthTimeoutMs = 15_000;
/** Sem resposta até aqui, vai uma segunda consulta junto: um pedido perdido não vira queda. */
const hedgeDelayMs = 1000;

export function pingServer(
  send: typeof fetch = (...args) => fetch(...args),
  timeoutMs = healthTimeoutMs,
): Promise<ProbeOutcome> {
  const once = async (): Promise<ProbeOutcome> => {
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const response = await send(`${apiBase}/health`, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        headers: { accept: 'application/json' },
        signal,
      });
      return response.ok ? 'ok' : 'server';
    } catch {
      return signal.aborted ? 'silent' : 'offline';
    }
  };
  return new Promise((resolve) => {
    let waiting = 0;
    const failures: ProbeOutcome[] = [];
    const settle = (outcome: ProbeOutcome) => {
      clearTimeout(second);
      resolve(outcome);
    };
    const ask = () => {
      waiting += 1;
      void once().then((outcome) => {
        waiting -= 1;
        if (outcome === 'ok') return settle('ok');
        failures.push(outcome);
        if (waiting > 0) return;
        if (failures.includes('server')) settle('server');
        else settle(failures.every((failure) => failure === 'silent') ? 'silent' : 'offline');
      });
    };
    const second = setTimeout(ask, hedgeDelayMs);
    ask();
  });
}

function normalize(value: ProbeResult): ProbeOutcome {
  if (value === true) return 'ok';
  if (value === false) return 'offline';
  return value;
}

export function createConnection(options: ConnectionOptions = {}): Connection {
  const probe = options.probe ?? (() => pingServer());
  const probeOnStart = options.probeOnStart ?? false;
  const now = options.now ?? (() => Date.now());
  const minGap = options.minProbeGapMs ?? 1000;
  // Com a consulta de 15 s e a segunda 1 s depois, uma queda muda aparece em cerca de 20 s.
  const heartbeatMs = options.heartbeatMs ?? 5_000;
  const idleHeartbeatMs = options.idleHeartbeatMs ?? Math.max(20_000, heartbeatMs);
  const activity = options.activity ?? (() => true);
  const confirmDelayMs = options.confirmDelayMs ?? 1000;
  const retryDelays = options.retryDelaysMs ?? defaultRetryDelays;
  const events =
    options.events === undefined ? (typeof window !== 'undefined' ? window : null) : options.events;
  const visibility =
    options.visibility ??
    (() => (typeof document === 'undefined' ? 'visible' : document.visibilityState));
  const visibilityTarget =
    options.visibilityTarget === undefined
      ? typeof document !== 'undefined'
        ? document
        : null
      : options.visibilityTarget;

  const listeners = new Set<() => void>();
  let running = false;
  let bootChecked = false;
  let status: ConnectionStatus = probeOnStart ? 'checking' : 'online';
  let probing = false;
  let state: ConnectionState = { status, probing };
  let pendingFailure: 'offline' | 'server' | null = null;
  let inFlight: Promise<boolean> | null = null;
  let lastProbeAt = 0;
  /** Última resposta do servidor, por qualquer pedido: dispensa a consulta por um tempo. */
  let lastAnswerAt = 0;
  let retryIndex = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let confirmTimer: ReturnType<typeof setTimeout> | undefined;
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
  function clearConfirm(): void {
    if (confirmTimer !== undefined) {
      clearTimeout(confirmTimer);
      confirmTimer = undefined;
    }
  }
  function stopHeartbeat(): void {
    if (heartbeatTimer !== undefined) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = undefined;
    }
  }
  function startHeartbeat(): void {
    if (!running || heartbeatTimer !== undefined || visibility() === 'hidden') return;
    lastAnswerAt = now();
    heartbeatTimer = setInterval(
      () => {
        if (!running || status !== 'online' || visibility() === 'hidden') return;
        if (now() - lastAnswerAt < (activity() ? heartbeatMs : idleHeartbeatMs)) return;
        void checkNow(false, true);
      },
      Math.min(heartbeatMs, 1000),
    );
  }
  function scheduleRetry(advance: boolean): void {
    if (!running || visibility() === 'hidden' || retryTimer !== undefined) return;
    const delay = retryDelays[Math.min(retryIndex, retryDelays.length - 1)] ?? 30_000;
    if (advance) retryIndex += 1;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if (running && visibility() !== 'hidden' && status !== 'online') void checkNow(false, true);
    }, delay);
  }
  function scheduleConfirm(): void {
    if (!running || visibility() === 'hidden' || confirmTimer !== undefined) return;
    confirmTimer = setTimeout(() => {
      confirmTimer = undefined;
      if (!running || visibility() === 'hidden') return;
      if ((status === 'online' || status === 'checking') && pendingFailure !== null) {
        void checkNow(true, true);
      }
    }, confirmDelayMs);
  }
  function check(force = false): Promise<boolean> {
    return checkNow(force, false);
  }
  function checkNow(force: boolean, fromTimer: boolean): Promise<boolean> {
    if (!running) return Promise.resolve(status === 'online');
    if (inFlight) return inFlight;
    if (visibility() === 'hidden') return Promise.resolve(status === 'online');
    const at = now();
    const gap = fromTimer ? 0 : force ? Math.min(minGap, 250) : minGap;
    if (at - lastProbeAt < gap) return Promise.resolve(status === 'online');
    lastProbeAt = at;
    probing = true;
    emit();
    const run = (async () => {
      let outcome: ProbeOutcome;
      try {
        outcome = normalize(await probe());
      } catch {
        outcome = 'offline';
      }
      if (!running) return outcome === 'ok';
      probing = false;
      if (outcome === 'ok') {
        lastAnswerAt = now();
        pendingFailure = null;
        clearConfirm();
        clearRetry();
        retryIndex = 0;
        status = 'online';
        emit();
        return true;
      }
      if (status === 'online') {
        // O silêncio já veio de duas consultas com o prazo inteiro: não precisa de outra rodada.
        if (pendingFailure === null && outcome !== 'silent') {
          pendingFailure = outcome;
          scheduleConfirm();
        } else {
          pendingFailure = null;
          clearConfirm();
          status = outcome === 'server' ? 'server' : 'offline';
          retryIndex = 0;
          scheduleRetry(true);
        }
        emit();
        return false;
      }
      if (status === 'checking') {
        if (outcome === 'server') {
          if (pendingFailure === null) {
            pendingFailure = 'server';
            scheduleConfirm();
          } else {
            pendingFailure = null;
            clearConfirm();
            status = 'server';
            retryIndex = 0;
            scheduleRetry(true);
          }
        } else {
          pendingFailure = null;
          clearConfirm();
          status = 'offline';
          retryIndex = 0;
          scheduleRetry(true);
        }
        emit();
        return false;
      }
      pendingFailure = null;
      clearConfirm();
      status = outcome === 'server' ? 'server' : 'offline';
      scheduleRetry(true);
      emit();
      return false;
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
      lastAnswerAt = now();
      pendingFailure = null;
      clearConfirm();
      clearRetry();
      retryIndex = 0;
      status = 'online';
      emit();
      return;
    }
    pendingFailure = null;
    clearConfirm();
    status = 'offline';
    emit();
    scheduleRetry(false);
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
    if (!running) return;
    if (visibility() === 'hidden') {
      clearRetry();
      clearConfirm();
      pendingFailure = null;
      retryIndex = 0;
      stopHeartbeat();
      return;
    }
    startHeartbeat();
    void checkNow(true, true);
  }

  function start(): void {
    if (running) return;
    running = true;
    events?.addEventListener('online', onOnline);
    events?.addEventListener('offline', onOffline);
    events?.addEventListener(networkEvent, onNetwork);
    visibilityTarget?.addEventListener('visibilitychange', onVisibility);
    if (visibility() === 'hidden') return;
    startHeartbeat();
    if (status === 'offline' || status === 'server') scheduleRetry(false);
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
    visibilityTarget?.removeEventListener('visibilitychange', onVisibility);
    clearRetry();
    clearConfirm();
    stopHeartbeat();
    pendingFailure = null;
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
