// Fila de envio guardada no aparelho. Cada evento fica preso ao dono (o id opaco da conta),
// nunca ao e-mail, para uma troca de conta não levar o progresso de uma pessoa para outra.
import {
  errorCodeSchema,
  syncEventSchema,
  type ErrorCode,
  type SyncEvent,
} from '@fluengo/contracts';

export const syncStorageKey = 'fluengo.sync.v1';

export type RejectCode = ErrorCode | 'INVALID_EVENT';

export interface RejectedEvent {
  eventId: string;
  code: RejectCode;
  rejectedAt: string;
  event: unknown;
}

export interface OwnerQueue {
  ownerId: string;
  events: SyncEvent[];
  rejected: RejectedEvent[];
}

export interface SyncData {
  owners: OwnerQueue[];
  /** Eventos de visitante já confirmados cuja remoção do armazenamento falhou. */
  guestDone: string[];
}

const empty = (): SyncData => ({ owners: [], guestDone: [] });
const unknownAt = new Date(0).toISOString();

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRejected(raw: unknown): RejectedEvent | undefined {
  if (!isObject(raw) || typeof raw.eventId !== 'string') return undefined;
  const parsedCode = errorCodeSchema.safeParse(raw.code);
  const code: RejectCode = parsedCode.success ? parsedCode.data : 'INVALID_EVENT';
  return {
    eventId: raw.eventId,
    code,
    rejectedAt: typeof raw.rejectedAt === 'string' ? raw.rejectedAt : unknownAt,
    event: raw.event,
  };
}

/** Um evento estragado não leva os outros: vira recusado com o motivo. */
function parseEvent(raw: unknown): SyncEvent | RejectedEvent {
  const parsed = syncEventSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return {
    eventId: isObject(raw) && typeof raw.eventId === 'string' ? raw.eventId : '',
    code: 'INVALID_EVENT',
    rejectedAt: unknownAt,
    event: raw,
  };
}

const isRejected = (value: SyncEvent | RejectedEvent): value is RejectedEvent => 'code' in value;

function parse(raw: string | null): SyncData {
  if (!raw) return empty();
  try {
    const saved: unknown = JSON.parse(raw);
    if (!isObject(saved)) return empty();
    const owners = new Map<string, OwnerQueue>();
    if (Array.isArray(saved.owners)) {
      for (const item of saved.owners) {
        if (!isObject(item) || typeof item.ownerId !== 'string' || !item.ownerId) continue;
        let queue = owners.get(item.ownerId);
        if (!queue) {
          queue = { ownerId: item.ownerId, events: [], rejected: [] };
          owners.set(item.ownerId, queue);
        }
        if (Array.isArray(item.events)) {
          for (const entry of item.events) {
            const parsed = parseEvent(entry);
            if (isRejected(parsed)) queue.rejected.push(parsed);
            else queue.events.push(parsed);
          }
        }
        if (Array.isArray(item.rejected)) {
          for (const entry of item.rejected) {
            const parsed = parseRejected(entry);
            if (parsed) queue.rejected.push(parsed);
          }
        }
      }
    }
    const guestDone = Array.isArray(saved.guestDone)
      ? [...new Set(saved.guestDone.filter((id): id is string => typeof id === 'string'))]
      : [];
    return { owners: [...owners.values()], guestDone };
  } catch {
    return empty();
  }
}

export function ensureQueue(data: SyncData, ownerId: string): OwnerQueue {
  let queue = data.owners.find((item) => item.ownerId === ownerId);
  if (!queue) {
    queue = { ownerId, events: [], rejected: [] };
    data.owners.push(queue);
  }
  return queue;
}

export function addOwnerEvent(
  data: SyncData,
  ownerId: string,
  event: SyncEvent,
): { duplicate: boolean } {
  const queue = ensureQueue(data, ownerId);
  const duplicate =
    queue.events.some((item) => item.eventId === event.eventId) ||
    queue.rejected.some((item) => item.eventId === event.eventId);
  if (!duplicate) queue.events.push(event);
  return { duplicate };
}

export function removeOwnerEvent(data: SyncData, ownerId: string, eventId: string): boolean {
  const queue = data.owners.find((item) => item.ownerId === ownerId);
  if (!queue) return false;
  const before = queue.events.length;
  queue.events = queue.events.filter((event) => event.eventId !== eventId);
  return queue.events.length !== before;
}

export function addRejectedEvent(data: SyncData, ownerId: string, rejected: RejectedEvent): void {
  const queue = ensureQueue(data, ownerId);
  if (rejected.eventId && queue.rejected.some((item) => item.eventId === rejected.eventId)) {
    return;
  }
  queue.rejected.push(rejected);
}

export function moveToRejected(
  data: SyncData,
  ownerId: string,
  eventId: string,
  event: unknown,
  code: RejectCode,
  rejectedAt: string,
): void {
  removeOwnerEvent(data, ownerId, eventId);
  addRejectedEvent(data, ownerId, { eventId, code, rejectedAt, event });
}

export interface SyncStore {
  readonly saved: boolean;
  read(): SyncData;
  update<T>(change: (data: SyncData) => T): { value: T; saved: boolean };
}

export function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

/**
 * Envolve o `Storage` com queda em memória: se o aparelho encher ou bloquear a gravação,
 * o que a pessoa fez continua na fila desta página e `saved` passa a ser `false`.
 */
export function createSyncStore(storage: Storage | undefined): SyncStore {
  const durable = storage !== undefined;
  const backing = storage ?? createMemoryStorage();
  let memory: SyncData | undefined;
  let savedFlag = durable;

  const clone = (data: SyncData): SyncData => structuredClone(data);

  function read(): SyncData {
    if (memory) return clone(memory);
    try {
      return parse(backing.getItem(syncStorageKey));
    } catch {
      savedFlag = false;
      memory = empty();
      return clone(memory);
    }
  }

  function write(data: SyncData): boolean {
    try {
      backing.setItem(syncStorageKey, JSON.stringify(data));
      memory = undefined;
      savedFlag = durable;
      return durable;
    } catch {
      memory = clone(data);
      savedFlag = false;
      return false;
    }
  }

  return {
    get saved() {
      return savedFlag;
    },
    read,
    update<T>(change: (data: SyncData) => T) {
      const data = read();
      const value = change(data);
      const saved = write(data);
      return { value, saved };
    },
  };
}
