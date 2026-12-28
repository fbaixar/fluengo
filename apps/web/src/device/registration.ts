// Registro deste navegador no servidor (`docs/dispositivos.md`). O token fica no cookie `HttpOnly`,
// que o site não lê; aqui só se guarda a visita.
import {
  apiRoutes,
  deviceRegistrationResponseSchema,
  expectedUserHeader,
  type LearnerLocale,
} from '@fluengo/contracts';
import { languageHeaders, uiLocale } from '../language/locale.ts';
import { createLock, type SyncLocks } from '../sync/lock.ts';

const visitKey = 'fluengo.device.visit';
/** Muda quando a visita em curso acaba: resposta pedida antes disso não vale mais. */
const epochKey = 'fluengo.device.epoch';
const appVersion = 'web';
const timeoutMs = 15_000;

/** `refused`: o navegador não devolve o cookie do aparelho, então nada do visitante é salvo. */
export type Kept = 'unknown' | 'kept' | 'refused';

export interface Device {
  /** Se o servidor reconhece este navegador, conferido depois de registrar. */
  kept?(): Kept;
  /** Avisa quando `kept` muda. */
  watch?(listener: () => void): () => void;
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
  /** O aparelho não deixou gravar (cheio): o que não se lê de volta vale o da página. */
  let volatile = false;
  function write(key: string, value: string | null) {
    try {
      if (value === null) storage?.removeItem(key);
      else storage?.setItem(key, value);
    } catch {
      volatile = true;
      // Sem armazenamento, a visita vale só nesta página.
    }
  }
  const visit = () => {
    const saved = read(visitKey);
    if (saved === undefined || (volatile && saved === null)) return memory.visit;
    return saved;
  };
  const epoch = () => Number(read(epochKey) ?? memory.epoch) || 0;

  let kept: Kept = 'unknown';
  const watchers = new Set<() => void>();
  function setKept(next: Kept) {
    if (next === kept) return;
    kept = next;
    for (const watcher of [...watchers]) watcher();
  }

  /** O registro responde 200 mesmo sem o cookie ficar: só uma leitura em seguida prova. */
  async function check(): Promise<Kept> {
    try {
      const response = await send(`${base}${apiRoutes.flui.path}`, {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { ...languageHeaders(), [expectedUserHeader]: 'guest' },
      });
      if (response.status === 401) return 'refused';
      // 409: há uma sessão neste navegador, e ela só existe porque o cookie ficou.
      return response.ok || response.status === 409 ? 'kept' : 'unknown';
    } catch {
      return 'unknown';
    }
  }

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
      // A mesma visita de antes já prova que o aparelho foi reconhecido.
      const found = parsed.data.visit === visit() ? 'kept' : await check();
      if (epoch() !== asked) continue;
      setKept(found);
      if (found === 'refused') {
        memory = { ...memory, visit: null };
        write(visitKey, null);
        return false;
      }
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
    visit: () => (kept === 'refused' ? null : visit()),
    kept: () => kept,
    watch(listener) {
      watchers.add(listener);
      return () => void watchers.delete(listener);
    },
    // Sem cookie, cada registro criaria um aparelho novo: só recarregando a página.
    ready: () =>
      current ??
      (kept === 'refused'
        ? Promise.resolve(false)
        : registered && visit() !== null
          ? Promise.resolve(true)
          : run()),
    renew() {
      memory = { visit: null, epoch: epoch() + 1 };
      write(epochKey, String(memory.epoch));
      write(visitKey, null);
      registered = false;
      setKept('unknown');
      return run();
    },
    recover() {
      registered = false;
      return current ?? (kept === 'refused' ? Promise.resolve(false) : run());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const thisDevice = createDevice();
