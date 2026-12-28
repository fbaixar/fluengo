import { copy } from '../language/messages/data.ts';
// Um envio por vez, inclusive com duas abas abertas. Usa Web Locks quando o navegador tem;
// sem ele, uma reserva no próprio localStorage (ordem por senha e desempate pelo nome).
// A reserva só vale enquanto a aba estiver viva e expira sozinha se a aba fechar no meio.
export interface SyncLocks {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

export interface LockOptions {
  locks?: SyncLocks;
  storage?: Storage;
  now: () => number;
  settleMs?: number;
  pollMs?: number;
  leaseMs?: number;
  /** Outra trava que não a do envio. */
  name?: string;
}

/** Sem exclusão compartilhada garantida: quem chamou não pode enviar agora. */
export class LockUnavailableError extends Error {
  constructor() {
    super(copy().travaEntreAbas);
  }
}

const lockName = 'fluengo.progress-sync';
const claimPrefix = 'fluengo.sync.lock.';

function randomToken(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Claim {
  key: string;
  ticket: number;
  at: number;
}

export function createLock(options: LockOptions) {
  const { locks, now } = options;
  const name = options.name ?? lockName;
  const prefix = options.name ? `${options.name}.lock.` : claimPrefix;
  if (locks) {
    return <T>(task: () => Promise<T>): Promise<T> => locks.request(name, task);
  }

  const settleMs = options.settleMs ?? 8;
  const pollMs = options.pollMs ?? 8;
  const leaseMs = options.leaseMs ?? 60_000;
  const storage = options.storage;

  function readClaims(at: number): Claim[] {
    if (!storage) throw new LockUnavailableError();
    const claims: Claim[] = [];
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith(prefix)) keys.push(key);
    }
    for (const key of keys) {
      const raw = storage.getItem(key);
      if (!raw) continue;
      try {
        const value: unknown = JSON.parse(raw);
        if (
          typeof value === 'object' &&
          value !== null &&
          'ticket' in value &&
          'at' in value &&
          typeof value.ticket === 'number' &&
          typeof value.at === 'number'
        ) {
          if (at - value.at > leaseMs) storage.removeItem(key);
          else claims.push({ key, ticket: value.ticket, at: value.at });
        }
      } catch {
        // Reserva quebrada não segura ninguém.
      }
    }
    return claims;
  }

  function winner(claims: Claim[]): string | undefined {
    return [...claims].sort((a, b) =>
      a.ticket !== b.ticket ? a.ticket - b.ticket : a.key.localeCompare(b.key),
    )[0]?.key;
  }

  async function acquire(): Promise<string> {
    if (!storage) throw new LockUnavailableError();
    const key = prefix + randomToken();
    let ticket: number | undefined;
    let wrote = false;
    try {
      for (;;) {
        const at = now();
        const claims = readClaims(at);
        if (!wrote) {
          ticket = Math.max(0, ...claims.map((claim) => claim.ticket)) + 1;
          storage.setItem(key, JSON.stringify({ ticket, at }));
          wrote = true;
          await wait(settleMs);
          continue;
        }
        if (!claims.some((claim) => claim.key === key)) {
          wrote = false;
          continue;
        }
        // Mantém a reserva viva enquanto espera a vez.
        storage.setItem(key, JSON.stringify({ ticket, at }));
        if (winner(claims) === key) return key;
        await wait(pollMs);
      }
    } catch {
      try {
        storage.removeItem(key);
      } catch {
        // Nada mais a fazer se o armazenamento está bloqueado.
      }
      throw new LockUnavailableError();
    }
  }

  return async function withLock<T>(task: () => Promise<T>): Promise<T> {
    const key = await acquire();
    try {
      return await task();
    } finally {
      try {
        storage!.removeItem(key);
      } catch {
        // Se a gravação está bloqueada, a reserva expira pelo tempo.
      }
    }
  };
}
