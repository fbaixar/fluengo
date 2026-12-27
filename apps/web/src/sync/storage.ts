// Fila de envio guardada no aparelho. Cada evento, recusa e espera ficam em chaves próprias:
// incluir um evento nunca regrava os outros, e confirmar/recusar mexe só na chave daquele evento.
import {
  errorCodeSchema,
  syncEventSchema,
  type ErrorCode,
  type SyncEvent,
} from '@fluengo/contracts';
import { guestClaimPrefix } from '../storage/guest.ts';

export const syncEventPrefix = 'fluengo.sync.event.v2.';
export const syncRejectedPrefix = 'fluengo.sync.rejected.v2.';
export const syncRetryPrefix = 'fluengo.sync.retry.v2.';

/** Prazo maior que isto é tratado como corrompido/absurdo para não travar o envio. */
export const maxSharedRetryMs = 24 * 60 * 60 * 1000;

export type RejectCode = ErrorCode | 'INVALID_EVENT';

export interface RejectedEvent {
  eventId: string;
  code: RejectCode;
  rejectedAt: string;
  event: unknown;
}

export interface QueuedEvent {
  event: SyncEvent;
  guest: boolean;
  order: string;
}

export interface StoredEvent {
  ownerId: string;
  guest: boolean;
  order: string;
  event: SyncEvent;
}

export interface RetryState {
  until: number;
  failure: string;
  attempts: number;
}

export interface SyncStore {
  readonly saved: boolean;
  listEvents(ownerId: string): QueuedEvent[];
  enqueueEvent(ownerId: string, event: SyncEvent): 'saved' | 'memory';
  /** Eventos do visitante que ainda podem entrar na fila desta conta. */
  waitingGuest(ownerId: string, events: SyncEvent[]): SyncEvent[];
  /** Marca a posse, confere e só então copia para a fila; `false` se algo não coube. */
  claimGuestEvents(ownerId: string, events: SyncEvent[]): boolean;
  /** O servidor já respondeu por este evento: não é enviado de novo. */
  finishGuestEvent(ownerId: string, eventId: string): void;
  removeEvent(ownerId: string, eventId: string): boolean;
  rejectEvent(ownerId: string, event: SyncEvent, code: RejectCode, rejectedAt: string): boolean;
  listRejected(ownerId: string): RejectedEvent[];
  loadRetry(ownerId: string, now: number): RetryState | null;
  saveRetry(ownerId: string, state: RetryState): void;
  clearRetry(ownerId: string): void;
}

const unknownAt = new Date(0).toISOString();

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Sem pontos no valor para o nome da chave continuar dividindo em partes previsíveis. */
function encodePart(value: string): string {
  return encodeURIComponent(value).replace(/\./g, '%2E');
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function eventKeyName(ownerId: string, guest: boolean, order: string, eventId: string): string {
  return `${syncEventPrefix}${encodePart(ownerId)}.${guest ? '0' : '1'}.${order}.${encodePart(eventId)}`;
}

interface EventKeyParts {
  key: string;
  ownerId: string;
  guest: boolean;
  order: string;
  eventId: string;
}

function parseEventKeyName(key: string): EventKeyParts | undefined {
  if (!key.startsWith(syncEventPrefix)) return undefined;
  const parts = key.slice(syncEventPrefix.length).split('.');
  if (parts.length !== 4) return undefined;
  const [owner, flag, order, eventId] = parts as [string, string, string, string];
  if ((flag !== '0' && flag !== '1') || !order || !eventId) return undefined;
  try {
    return {
      key,
      ownerId: decodePart(owner),
      guest: flag === '0',
      order,
      eventId: decodePart(eventId),
    };
  } catch {
    return undefined;
  }
}

function rejectedKeyName(ownerId: string, eventId: string): string {
  return `${syncRejectedPrefix}${encodePart(ownerId)}.${encodePart(eventId)}`;
}

function retryKeyName(ownerId: string): string {
  return `${syncRetryPrefix}${encodePart(ownerId)}`;
}

function parseStoredEvent(raw: string | null, parts: EventKeyParts): SyncEvent | undefined {
  if (!raw) return undefined;
  try {
    const saved: unknown = JSON.parse(raw);
    if (!isObject(saved)) return undefined;
    if (
      saved.ownerId !== parts.ownerId ||
      saved.guest !== parts.guest ||
      saved.order !== parts.order
    ) {
      return undefined;
    }
    const parsed = syncEventSchema.safeParse(saved.event);
    if (!parsed.success || parsed.data.eventId !== parts.eventId) return undefined;
    return parsed.data;
  } catch {
    return undefined;
  }
}

function parseRejectedValue(raw: string | null): RejectedEvent | undefined {
  if (!raw) return undefined;
  try {
    const saved: unknown = JSON.parse(raw);
    if (!isObject(saved) || typeof saved.eventId !== 'string') return undefined;
    const parsedCode = errorCodeSchema.safeParse(saved.code);
    return {
      eventId: saved.eventId,
      code: parsedCode.success ? parsedCode.data : 'INVALID_EVENT',
      rejectedAt: typeof saved.rejectedAt === 'string' ? saved.rejectedAt : unknownAt,
      event: saved.event,
    };
  } catch {
    return undefined;
  }
}

function parseRetryValue(raw: string | null, now: number): RetryState | null {
  if (!raw) return null;
  try {
    const saved: unknown = JSON.parse(raw);
    if (
      !isObject(saved) ||
      typeof saved.until !== 'number' ||
      !Number.isFinite(saved.until) ||
      typeof saved.failure !== 'string' ||
      !saved.failure ||
      typeof saved.attempts !== 'number' ||
      !Number.isInteger(saved.attempts) ||
      saved.attempts < 0
    ) {
      return null;
    }
    const remaining = saved.until - now;
    if (remaining <= 0 || remaining > maxSharedRetryMs) return null;
    return { until: saved.until, failure: saved.failure, attempts: saved.attempts };
  } catch {
    return null;
  }
}

let orderTime = 0;
let orderSequence = 0;

function nextOrder(now: () => number): string {
  const time = Math.max(now(), orderTime);
  orderTime = time;
  orderSequence += 1;
  return `1${time.toString(36).padStart(11, '0')}-${orderSequence.toString(36).padStart(7, '0')}`;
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

export function createSyncStore(
  storage: Storage | undefined,
  now: () => number = () => Date.now(),
): SyncStore {
  const durable = storage !== undefined;
  const backing = storage ?? createMemoryStorage();
  let storageOk = durable;
  const memoryEvents = new Map<string, StoredEvent>();
  const memoryRemoved = new Set<string>();
  const memoryDone = new Set<string>();
  const memoryRejected = new Map<string, { ownerId: string; rejected: RejectedEvent }>();
  const takeOrder = () => nextOrder(now);

  function keysWithPrefix(prefix: string): string[] | undefined {
    try {
      const keys: string[] = [];
      for (let index = 0; index < backing.length; index++) {
        const key = backing.key(index);
        if (key?.startsWith(prefix)) keys.push(key);
      }
      return keys;
    } catch {
      storageOk = false;
      return undefined;
    }
  }

  function readItem(key: string): string | null | undefined {
    try {
      return backing.getItem(key);
    } catch {
      storageOk = false;
      return undefined;
    }
  }

  function persistMemoryEvents(): void {
    for (const [key, record] of [...memoryEvents]) {
      try {
        backing.setItem(key, JSON.stringify(record));
        memoryEvents.delete(key);
      } catch {
        storageOk = false;
        break;
      }
    }
  }

  function writeDurable(key: string, value: string): boolean {
    if (!durable) {
      storageOk = false;
      return false;
    }
    try {
      backing.setItem(key, value);
      storageOk = true;
      persistMemoryEvents();
      return true;
    } catch {
      storageOk = false;
      return false;
    }
  }

  function removeDurable(key: string): boolean {
    try {
      backing.removeItem(key);
      return true;
    } catch {
      storageOk = false;
      return false;
    }
  }

  /** `null` sem marca; `undefined` quando não deu para ler. Marca ilegível não é de ninguém. */
  function readClaim(eventId: string): { owner: string; done: boolean } | null | undefined {
    const raw = readItem(guestClaimPrefix + eventId);
    if (typeof raw !== 'string') return raw;
    try {
      const saved: unknown = JSON.parse(raw);
      if (isObject(saved) && typeof saved.owner === 'string') {
        return { owner: saved.owner, done: saved.done === true };
      }
    } catch {
      // Cai no retorno abaixo.
    }
    return { owner: '', done: true };
  }

  /** Grava e confere lendo de volta. */
  function writeVerified(key: string, value: string): boolean {
    if (writeDurable(key, value) && readItem(key) === value) return true;
    storageOk = false;
    removeDurable(key);
    return false;
  }

  function finishGuestEvent(ownerId: string, eventId: string): void {
    const value = JSON.stringify({ owner: ownerId, done: true });
    if (writeDurable(guestClaimPrefix + eventId, value)) memoryDone.delete(eventId);
    else memoryDone.add(eventId);
  }

  function waitingGuest(ownerId: string, events: SyncEvent[]): SyncEvent[] {
    if (events.length === 0) return [];
    const taken = rejectedIdsFor(ownerId);
    for (const item of listEvents(ownerId)) taken.add(item.event.eventId);
    return events.filter(({ eventId }) => {
      if (taken.has(eventId) || memoryDone.has(eventId)) return false;
      const claim = readClaim(eventId);
      return !claim || (claim.owner === ownerId && !claim.done);
    });
  }

  function claimGuestEvents(ownerId: string, events: SyncEvent[]): boolean {
    for (const event of events) {
      const claim = readClaim(event.eventId);
      if (claim === undefined) return false;
      if (claim === null) {
        const mark = JSON.stringify({ owner: ownerId, done: false });
        if (!writeVerified(guestClaimPrefix + event.eventId, mark)) return false;
      }
      const order = takeOrder();
      const record: StoredEvent = { ownerId, guest: true, order, event };
      const key = eventKeyName(ownerId, true, order, event.eventId);
      if (!writeVerified(key, JSON.stringify(record))) return false;
    }
    return true;
  }
  function rejectedIdsFor(ownerId: string): Set<string> {
    const prefix = `${syncRejectedPrefix}${encodePart(ownerId)}.`;
    const keys = keysWithPrefix(prefix) ?? [];
    const ids = new Set<string>();
    for (const key of keys) {
      try {
        ids.add(decodePart(key.slice(prefix.length)));
      } catch {
        // Chave quebrada não identifica evento.
      }
    }
    for (const entry of memoryRejected.values()) {
      if (entry.ownerId === ownerId && entry.rejected.eventId) {
        ids.add(entry.rejected.eventId);
      }
    }
    return ids;
  }

  function listEvents(ownerId: string): QueuedEvent[] {
    const prefix = `${syncEventPrefix}${encodePart(ownerId)}.`;
    const keys = keysWithPrefix(prefix) ?? [];
    const rejectedIds = rejectedIdsFor(ownerId);
    const found = new Map<string, QueuedEvent>();
    for (const key of keys) {
      if (memoryRemoved.has(key)) continue;
      const parts = parseEventKeyName(key);
      if (!parts || parts.ownerId !== ownerId) continue;
      if (rejectedIds.has(parts.eventId)) continue;
      // Sem a marca de posse desta conta, evento de visitante não é enviado.
      if (parts.guest) {
        const claim = readClaim(parts.eventId);
        if (claim?.owner !== ownerId || claim.done || memoryDone.has(parts.eventId)) continue;
      }
      const raw = readItem(key);
      if (raw === undefined) continue;
      const event = parseStoredEvent(raw ?? null, parts);
      if (!event) continue;
      found.set(parts.eventId, { event, guest: parts.guest, order: parts.order });
    }
    for (const [key, saved] of memoryEvents) {
      if (memoryRemoved.has(key)) continue;
      const parts = parseEventKeyName(key);
      if (!parts || parts.ownerId !== ownerId) continue;
      if (found.has(parts.eventId) || rejectedIds.has(parts.eventId)) continue;
      found.set(parts.eventId, {
        event: saved.event,
        guest: saved.guest,
        order: saved.order,
      });
    }
    return [...found.values()].sort((a, b) => {
      if (a.guest !== b.guest) return a.guest ? -1 : 1;
      return a.order.localeCompare(b.order) || a.event.eventId.localeCompare(b.event.eventId);
    });
  }

  function enqueueEvent(ownerId: string, event: SyncEvent): 'saved' | 'memory' {
    const order = takeOrder();
    const key = eventKeyName(ownerId, false, order, event.eventId);
    const record: StoredEvent = { ownerId, guest: false, order, event };
    if (writeDurable(key, JSON.stringify(record))) {
      for (const memoryKey of [...memoryEvents.keys()]) {
        const parts = parseEventKeyName(memoryKey);
        if (parts?.eventId === event.eventId) memoryEvents.delete(memoryKey);
      }
      return 'saved';
    }
    memoryEvents.set(key, record);
    return 'memory';
  }

  function removeEvent(ownerId: string, eventId: string): boolean {
    let ok = true;
    const prefix = `${syncEventPrefix}${encodePart(ownerId)}.`;
    const keys = keysWithPrefix(prefix);
    if (!keys) ok = false;
    for (const key of keys ?? []) {
      const parts = parseEventKeyName(key);
      if (!parts || parts.eventId !== eventId) continue;
      memoryEvents.delete(key);
      const raw = readItem(key);
      if (raw === undefined) {
        memoryRemoved.add(key);
        ok = false;
        continue;
      }
      if (raw !== null && !removeDurable(key)) {
        memoryRemoved.add(key);
        ok = false;
      }
    }
    for (const [key, record] of [...memoryEvents]) {
      if (record.ownerId === ownerId && record.event.eventId === eventId) {
        memoryEvents.delete(key);
      }
    }
    return ok;
  }

  function rejectEvent(
    ownerId: string,
    event: SyncEvent,
    code: RejectCode,
    rejectedAt: string,
  ): boolean {
    const key = rejectedKeyName(ownerId, event.eventId);
    const rejected: RejectedEvent = { eventId: event.eventId, code, rejectedAt, event };
    const stored = writeDurable(key, JSON.stringify(rejected));
    if (!stored) {
      memoryRejected.set(key, { ownerId, rejected });
      return false;
    }
    memoryRejected.delete(key);
    return removeEvent(ownerId, event.eventId);
  }

  function listRejected(ownerId: string): RejectedEvent[] {
    const prefix = `${syncRejectedPrefix}${encodePart(ownerId)}.`;
    const keys = keysWithPrefix(prefix) ?? [];
    const found = new Map<string, RejectedEvent>();
    for (const key of keys) {
      const raw = readItem(key);
      if (typeof raw !== 'string') continue;
      const parsed = parseRejectedValue(raw);
      if (!parsed) continue;
      if (parsed.eventId && found.has(parsed.eventId)) continue;
      found.set(parsed.eventId || key, parsed);
    }
    for (const entry of memoryRejected.values()) {
      if (entry.ownerId !== ownerId) continue;
      const id = entry.rejected.eventId;
      if (id && found.has(id)) continue;
      found.set(id || `${entry.rejected.rejectedAt}:${found.size}`, entry.rejected);
    }
    const eventPrefix = `${syncEventPrefix}${encodePart(ownerId)}.`;
    for (const key of keysWithPrefix(eventPrefix) ?? []) {
      const parts = parseEventKeyName(key);
      if (!parts || parts.ownerId !== ownerId) continue;
      if (found.has(parts.eventId)) continue;
      const raw = readItem(key);
      if (typeof raw !== 'string') continue;
      if (parseStoredEvent(raw, parts)) continue;
      found.set(parts.eventId, {
        eventId: parts.eventId,
        code: 'INVALID_EVENT',
        rejectedAt: unknownAt,
        event: raw,
      });
    }
    return [...found.values()];
  }

  /** Só lê: prazo vencido ou ilegível é ignorado, e quem limpa é o dono da trava. */
  function loadRetry(ownerId: string, at: number): RetryState | null {
    return parseRetryValue(readItem(retryKeyName(ownerId)) ?? null, at);
  }
  function saveRetry(ownerId: string, state: RetryState): void {
    writeDurable(retryKeyName(ownerId), JSON.stringify(state));
  }

  function clearRetry(ownerId: string): void {
    removeDurable(retryKeyName(ownerId));
  }

  return {
    get saved() {
      return (
        durable &&
        storageOk &&
        memoryEvents.size === 0 &&
        memoryRemoved.size === 0 &&
        memoryDone.size === 0 &&
        memoryRejected.size === 0
      );
    },
    listEvents,
    enqueueEvent,
    waitingGuest,
    claimGuestEvents,
    finishGuestEvent,
    removeEvent,
    rejectEvent,
    listRejected,
    loadRetry,
    saveRetry,
    clearRetry,
  };
}
