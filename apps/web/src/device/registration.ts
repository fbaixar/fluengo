// Registro deste navegador no servidor (`docs/dispositivos.md`). O token fica no cookie `HttpOnly`,
// que o site não lê; aqui só se guarda a visita.
import {
  apiRoutes,
  deviceRegistrationResponseSchema,
  type LearnerLocale,
} from '@fluengo/contracts';
import { languageHeaders, uiLocale } from '../language/locale.ts';
import { createLock, type SyncLocks } from '../sync/lock.ts';

const visitKey = 'fluengo.device.visit';
/** Muda quando a visita em curso acaba: resposta pedida antes disso não vale mais. */
const epochKey = 'fluengo.device.epoch';
const appVersion = 'web';
const timeoutMs = 15_000;

export interface Device {
  /** Visita em curso, ou `null` enquanto o registro não respondeu. */
  visit(): string | null;
  /** Registra uma vez por abertura; `false` se não deu (a próxima chamada tenta de novo). */
  ready(): Promise<boolean>;
  /** Depois de entrar, sair ou excluir a conta e de um 409: esquece a visita e registra. */
  renew(): Promise<boolean>;
  /** Depois de um 401: registra de novo, junto com quem já estiver registrando. */
  recover(): Promise<boolean>;
  subscribe(listener: (visit: string) => void): () => void;
}

export interface DeviceOptions {
  storage?: Storage;
  send?: typeof fetch;
  locks?: SyncLocks | null;
  locale?: () => LearnerLocale;
  baseUrl?: string;
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function createDevice(options: DeviceOptions = {}): Device {
  const storage = options.storage ?? browserStorage();
  const send = options.send ?? ((input, init) => fetch(input, init));
  const base = options.baseUrl ?? import.meta.env?.VITE_API_URL ?? '/api';
  const locale = options.locale ?? uiLocale;
  const found = (globalThis as { navigator?: { locks?: SyncLocks } }).navigator?.locks;
  const locks = options.locks === null ? undefined : (options.locks ?? found);
  const withLock = createLock({
    ...(locks && { locks }),
    ...(storage && { storage }),
    now: () => Date.now(),
    name: 'fluengo.device-register',
  });

  const listeners = new Set<(visit: string) => void>();
  let memory: { visit: string | null; epoch: number } = { visit: null, epoch: 0 };

  function read(key: string): string | null | undefined {
    try {
      return storage ? storage.getItem(key) : undefined;
    } catch {
      return undefined;
    }
  }
  function write(key: string, value: string | null) {
    try {
      if (value === null) storage?.removeItem(key);
      else storage?.setItem(key, value);
    } catch {
      // Sem armazenamento, a visita vale só nesta página.
    }
  }
  const visit = () => {
    const saved = read(visitKey);
    return saved === undefined ? memory.visit : saved;
  };
  const epoch = () => Number(read(epochKey) ?? memory.epoch) || 0;

  async function request(): Promise<boolean> {
    // Outra entrada ou saída pode acontecer com o pedido no ar: aí pede de novo, poucas vezes.
    for (let tries = 0; tries < 3; tries++) {
      const asked = epoch();
      const response = await send(`${base}${apiRoutes.registerDevice.path}`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { ...languageHeaders(), 'content-type': 'application/json' },
        body: JSON.stringify({ client: 'web', appVersion, locale: locale() }),
      });
      if (!response.ok) return false;
      const parsed = deviceRegistrationResponseSchema.safeParse(await response.json());
      if (!parsed.success) return false;
      if (epoch() !== asked) continue;
      memory = { ...memory, visit: parsed.data.visit };
      write(visitKey, parsed.data.visit);
      for (const listener of [...listeners]) listener(parsed.data.visit);
      return true;
    }
    return false;
  }

  let current: Promise<boolean> | undefined;
  let registered = false;
  function run(): Promise<boolean> {
    // Uma aba por vez: a segunda já leva o cookie que a primeira recebeu.
    const promise: Promise<boolean> = withLock(request)
      .catch(() => false)
      .then((ok) => {
        if (current === promise) {
          current = undefined;
          registered = ok;
        }
        return ok;
      });
    current = promise;
    return promise;
  }

  return {
    visit,
    ready: () => current ?? (registered && visit() !== null ? Promise.resolve(true) : run()),
    renew() {
      memory = { visit: null, epoch: epoch() + 1 };
      write(epochKey, String(memory.epoch));
      write(visitKey, null);
      registered = false;
      return run();
    },
    recover() {
      registered = false;
      return current ?? run();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const thisDevice = createDevice();
