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

export interface GuestClaim {
  eventId: string;
  ownerId: string;
}

export interface OwnerQueue {
  ownerId: string;
  events: SyncEvent[];
  /** Eventos de visitante já presos a este dono e que sobem com `guest: true`. */
  guestEvents: SyncEvent[];
  rejected: RejectedEvent[];
}

export interface SyncData {
  owners: OwnerQueue[];
  /** Posse durável dos eventos de visitante, mesmo antes de saírem do armazenamento do visitante. */
  guestClaims: GuestClaim[];
  /** Compatibilidade: eventos de visitante confirmados cuja remoção falhou. */
  guestDone: string[];
  /** Eventos já confirmados/removidos; impedem que uma cópia antiga em memória os ressuscite. */
  confirmed: string[];
}

const empty = (): SyncData => ({
  owners: [],
  guestClaims: [],
  guestDone: [],
  confirmed: [],
});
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
          queue = { ownerId: item.ownerId, events: [], guestEvents: [], rejected: [] };
          owners.set(item.ownerId, queue);
        }
        const lists = [
          ['events', queue.events],
          ['guestEvents', queue.guestEvents],
        ] as const;
        for (const [field, destination] of lists) {
          if (!Array.isArray(item[field])) continue;
          for (const entry of item[field]) {
            const parsed = parseEvent(entry);
            if (isRejected(parsed)) queue.rejected.push(parsed);
            else destination.push(parsed);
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
    const claimMap = new Map<string, GuestClaim>();
    if (Array.isArray(saved.guestClaims)) {
      for (const entry of saved.guestClaims) {
        if (
          !isObject(entry) ||
          typeof entry.eventId !== 'string' ||
          !entry.eventId ||
          typeof entry.ownerId !== 'string' ||
          !entry.ownerId ||
          claimMap.has(entry.eventId)
        ) {
          continue;
        }
        claimMap.set(entry.eventId, { eventId: entry.eventId, ownerId: entry.ownerId });
      }
    }
    const strings = (value: unknown): string[] =>
      Array.isArray(value)
        ? [...new Set(value.filter((item): item is string => typeof item === 'string'))]
        : [];
    return {
      owners: [...owners.values()],
      guestClaims: [...claimMap.values()],
      guestDone: strings(saved.guestDone),
      confirmed: strings(saved.confirmed),
    };
  } catch {
    return empty();
  }
}

export function ensureQueue(data: SyncData, ownerId: string): OwnerQueue {
  let queue = data.owners.find((item) => item.ownerId === ownerId);
  if (!queue) {
    queue = { ownerId, events: [], guestEvents: [], rejected: [] };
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
    queue.guestEvents.some((item) => item.eventId === event.eventId) ||
    queue.rejected.some((item) => item.eventId === event.eventId);
  if (!duplicate) queue.events.push(event);
  return { duplicate };
}

export function addGuestEvent(data: SyncData, ownerId: string, event: SyncEvent): void {
  const queue = ensureQueue(data, ownerId);
  const duplicate =
    queue.events.some((item) => item.eventId === event.eventId) ||
    queue.guestEvents.some((item) => item.eventId === event.eventId) ||
    queue.rejected.some((item) => item.eventId === event.eventId);
  if (!duplicate) queue.guestEvents.push(event);
  if (!data.guestClaims.some((claim) => claim.eventId === event.eventId)) {
    data.guestClaims.push({ eventId: event.eventId, ownerId });
  }
}

export function removeOwnerEvent(data: SyncData, ownerId: string, eventId: string): boolean {
  const queue = data.owners.find((item) => item.ownerId === ownerId);
  if (!queue) return false;
  const before = queue.events.length + queue.guestEvents.length;
  queue.events = queue.events.filter((event) => event.eventId !== eventId);
  queue.guestEvents = queue.guestEvents.filter((event) => event.eventId !== eventId);
  return queue.events.length + queue.guestEvents.length !== before;
}

export function addConfirmedEvent(data: SyncData, eventId: string): void {
  if (eventId && !data.confirmed.includes(eventId)) data.confirmed.push(eventId);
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

function pendingEventIds(data: SyncData): Set<string> {
  const ids = new Set<string>();
  for (const queue of data.owners) {
    for (const event of queue.events) ids.add(event.eventId);
    for (const event of queue.guestEvents) ids.add(event.eventId);
  }
  return ids;
}

/**
 * Junta duas cópias por eventId. Evento confirmado em qualquer uma das cópias não volta, e
 * recusado também não; o que outra aba guardou enquanto esta só tinha memória é preservado.
 */
function mergeData(first: SyncData, second: SyncData): SyncData {
  const rejectedIds = new Set<string>();
  for (const source of [first, second]) {
    for (const queue of source.owners) {
      for (const rejected of queue.rejected) {
        if (rejected.eventId) rejectedIds.add(rejected.eventId);
      }
    }
  }
  const blocked = new Set([...first.confirmed, ...second.confirmed, ...rejectedIds]);
  const owners = new Map<string, OwnerQueue>();
  const ordered: OwnerQueue[] = [];
  const ownerFor = (ownerId: string) => {
    let queue = owners.get(ownerId);
    if (!queue) {
      queue = { ownerId, events: [], guestEvents: [], rejected: [] };
      owners.set(ownerId, queue);
      ordered.push(queue);
    }
    return queue;
  };
  for (const source of [first, second]) {
    for (const sourceQueue of source.owners) {
      const target = ownerFor(sourceQueue.ownerId);
      const seenEvents = new Set(
        [...target.events, ...target.guestEvents].map((event) => event.eventId),
      );
      for (const event of sourceQueue.events) {
        if (blocked.has(event.eventId) || seenEvents.has(event.eventId)) continue;
        seenEvents.add(event.eventId);
        target.events.push(event);
      }
      for (const event of sourceQueue.guestEvents) {
        if (blocked.has(event.eventId) || seenEvents.has(event.eventId)) continue;
        seenEvents.add(event.eventId);
        target.guestEvents.push(event);
      }
      const rejectedIdsHere = new Set(
        target.rejected.map((rejected) => rejected.eventId).filter(Boolean),
      );
      for (const rejected of sourceQueue.rejected) {
        if (rejected.eventId && rejectedIdsHere.has(rejected.eventId)) continue;
        if (rejected.eventId) rejectedIdsHere.add(rejected.eventId);
        target.rejected.push(rejected);
      }
    }
  }
  const claims = new Map<string, GuestClaim>();
  for (const source of [first, second]) {
    for (const claim of source.guestClaims) {
      if (!claims.has(claim.eventId)) claims.set(claim.eventId, claim);
    }
  }
  const guestDone = [...new Set([...first.guestDone, ...second.guestDone])];
  const confirmed = [...new Set([...first.confirmed, ...second.confirmed])];
  return {
    owners: ordered,
    guestClaims: [...claims.values()],
    guestDone,
    confirmed,
  };
}

export interface SyncStore {
  readonly saved: boolean;
  read(): SyncData;
  update<T>(change: (data: SyncData) => T): { value: T; saved: boolean };
  /** Só vale quando a gravação no aparelho realmente acontece; em falha não guarda a mudança. */
  tryUpdate<T>(change: (data: SyncData) => T): { value: T; saved: boolean };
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
 * o que a pessoa fez continua na fila desta página e `saved` passa a ser `false`. Quando a
 * gravação volta, a memória é fundida por eventId com o que outra aba guardou no aparelho.
 */
export function createSyncStore(storage: Storage | undefined): SyncStore {
  const durable = storage !== undefined;
  const backing = storage ?? createMemoryStorage();
  let memory: SyncData | undefined;
  let savedFlag = durable;

  const clone = (data: SyncData): SyncData => structuredClone(data);

  function readBacking(): SyncData | undefined {
    try {
      return parse(backing.getItem(syncStorageKey));
    } catch {
      savedFlag = false;
      return undefined;
    }
  }

  function read(): SyncData {
    const disk = readBacking();
    if (memory) return disk ? mergeData(memory, disk) : clone(memory);
    return disk ?? empty();
  }

  function commit<T>(
    change: (data: SyncData) => T,
    rollbackOnFailure: boolean,
  ): { value: T; saved: boolean } {
    const base = read();
    const data = clone(base);
    const before = pendingEventIds(data);
    const value = change(data);
    const after = pendingEventIds(data);
    for (const eventId of before) {
      if (!after.has(eventId)) addConfirmedEvent(data, eventId);
    }
    if (!durable) {
      savedFlag = false;
      memory = clone(rollbackOnFailure ? base : data);
      return { value, saved: false };
    }
    const disk = readBacking();
    const merged = disk ? mergeData(data, disk) : data;
    try {
      backing.setItem(syncStorageKey, JSON.stringify(merged));
      memory = undefined;
      savedFlag = true;
      return { value, saved: true };
    } catch {
      savedFlag = false;
      memory = clone(rollbackOnFailure ? base : merged);
      return { value, saved: false };
    }
  }

  return {
    get saved() {
      return savedFlag;
    },
    read,
    update<T>(change: (data: SyncData) => T) {
      return commit(change, false);
    },
    tryUpdate<T>(change: (data: SyncData) => T) {
      return commit(change, true);
    },
  };
}
