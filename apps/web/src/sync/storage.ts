// Fila de envio guardada no aparelho. Cada evento, recusa e espera ficam em chaves próprias:
// incluir um evento nunca regrava os outros, e confirmar/recusar mexe só na chave daquele evento.
import {
  errorCodeSchema,
  syncEventSchema,
  type ErrorCode,
  type SyncEvent,
} from '@fluengo/contracts';

/** Formato antigo (uma chave só), lido e migrado por evento. */
export const syncStorageKey = 'fluengo.sync.v1';
export const syncEventPrefix = 'fluengo.sync.event.v2.';
export const syncRejectedPrefix = 'fluengo.sync.rejected.v2.';
export const syncRetryPrefix = 'fluengo.sync.retry.v2.';
export const syncDonePrefix = 'fluengo.sync.done.v2.';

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

export type CopyGuestResult = 'saved' | 'owned-same' | 'owned-other' | 'failed';

export interface SyncStore {
  readonly saved: boolean;
  listEvents(ownerId: string): QueuedEvent[];
  enqueueEvent(ownerId: string, event: SyncEvent): 'saved' | 'memory';
  /** Grava a cópia na conta, confere lendo de volta e só então o chamador remove a original. */
  copyGuestEvent(ownerId: string, event: SyncEvent): CopyGuestResult;
  findEventOwner(eventId: string): { ownerId: string; guest: boolean } | undefined;
  isDoneEvent(eventId: string): boolean;
  markDone(eventId: string): boolean;
  removeEvent(ownerId: string, eventId: string): boolean;
  rejectEvent(ownerId: string, event: SyncEvent, code: RejectCode, rejectedAt: string): boolean;
  listRejected(ownerId: string): RejectedEvent[];
  migrateLegacy(): boolean;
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

function doneKeyName(eventId: string): string {
  return `${syncDonePrefix}${encodePart(eventId)}`;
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

interface LegacyOwner {
  ownerId: string;
  events: { event: SyncEvent; guest: boolean }[];
  rejected: RejectedEvent[];
}

interface LegacyData {
  owners: LegacyOwner[];
  confirmed: string[];
  guestDone: string[];
}

function parseLegacyRejected(raw: unknown): RejectedEvent | undefined {
  if (!isObject(raw) || typeof raw.eventId !== 'string') return undefined;
  const parsedCode = errorCodeSchema.safeParse(raw.code);
  return {
    eventId: raw.eventId,
    code: parsedCode.success ? parsedCode.data : 'INVALID_EVENT',
    rejectedAt: typeof raw.rejectedAt === 'string' ? raw.rejectedAt : unknownAt,
    event: raw.event,
  };
}

function parseLegacyEvent(raw: unknown): SyncEvent | RejectedEvent {
  const parsed = syncEventSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return {
    eventId: isObject(raw) && typeof raw.eventId === 'string' ? raw.eventId : '',
    code: 'INVALID_EVENT',
    rejectedAt: unknownAt,
    event: raw,
  };
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === 'string'))]
    : [];
}

function parseLegacy(raw: string): LegacyData | undefined {
  try {
    const saved: unknown = JSON.parse(raw);
    if (!isObject(saved)) return undefined;
    const owners = new Map<string, LegacyOwner>();
    if (Array.isArray(saved.owners)) {
      for (const item of saved.owners) {
        if (!isObject(item) || typeof item.ownerId !== 'string' || !item.ownerId) continue;
        let owner = owners.get(item.ownerId);
        if (!owner) {
          owner = { ownerId: item.ownerId, events: [], rejected: [] };
          owners.set(item.ownerId, owner);
        }
        const lists = [
          ['events', false],
          ['guestEvents', true],
        ] as const;
        for (const [field, guest] of lists) {
          if (!Array.isArray(item[field])) continue;
          for (const entry of item[field]) {
            const parsed = parseLegacyEvent(entry);
            if ('code' in parsed) owner.rejected.push(parsed);
            else owner.events.push({ event: parsed, guest });
          }
        }
        if (Array.isArray(item.rejected)) {
          for (const entry of item.rejected) {
            const parsed = parseLegacyRejected(entry);
            if (parsed) owner.rejected.push(parsed);
          }
        }
      }
    }
    return {
      owners: [...owners.values()],
      confirmed: strings(saved.confirmed),
      guestDone: strings(saved.guestDone),
    };
  } catch {
    return undefined;
  }
}

function legacyOrder(index: number): string {
  return `0${index.toString(36).padStart(12, '0')}`;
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

  function isDone(eventId: string): boolean {
    if (memoryDone.has(eventId)) return true;
    const raw = readItem(doneKeyName(eventId));
    return raw !== undefined && raw !== null;
  }

  function markDone(eventId: string): boolean {
    if (writeDurable(doneKeyName(eventId), '1')) {
      memoryDone.delete(eventId);
      return true;
    }
    memoryDone.add(eventId);
    return false;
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

  function doneIds(): Set<string> {
    const keys = keysWithPrefix(syncDonePrefix) ?? [];
    const ids = new Set<string>();
    for (const key of keys) {
      try {
        ids.add(decodePart(key.slice(syncDonePrefix.length)));
      } catch {
        // Chave quebrada não identifica evento.
      }
    }
    return ids;
  }

  function listEvents(ownerId: string): QueuedEvent[] {
    const prefix = `${syncEventPrefix}${encodePart(ownerId)}.`;
    const keys = keysWithPrefix(prefix) ?? [];
    const done = doneIds();
    const rejectedIds = rejectedIdsFor(ownerId);
    const found = new Map<string, QueuedEvent>();
    for (const key of keys) {
      if (memoryRemoved.has(key)) continue;
      const parts = parseEventKeyName(key);
      if (!parts || parts.ownerId !== ownerId) continue;
      if (done.has(parts.eventId) || rejectedIds.has(parts.eventId)) continue;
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
      if (found.has(parts.eventId) || done.has(parts.eventId) || rejectedIds.has(parts.eventId)) {
        continue;
      }
      found.set(parts.eventId, {
        event: saved.event,
        guest: saved.guest,
        order: saved.order,
      });
    }
    const legacyRaw = readItem(syncStorageKey);
    if (typeof legacyRaw === 'string') {
      const legacy = parseLegacy(legacyRaw);
      const owner = legacy?.owners.find((item) => item.ownerId === ownerId);
      if (legacy && owner) {
        const legacyDone = new Set([...legacy.confirmed, ...legacy.guestDone]);
        const ownerRejected = new Set(owner.rejected.map((item) => item.eventId));
        let accountIndex = 0;
        let guestIndex = 0;
        for (const entry of owner.events) {
          const index = entry.guest ? guestIndex++ : accountIndex++;
          const id = entry.event.eventId;
          if (
            found.has(id) ||
            done.has(id) ||
            rejectedIds.has(id) ||
            legacyDone.has(id) ||
            ownerRejected.has(id)
          ) {
            continue;
          }
          found.set(id, {
            event: entry.event,
            guest: entry.guest,
            order: legacyOrder(index),
          });
        }
      }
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

  function findEvent(eventId: string): (EventKeyParts & { event: SyncEvent }) | undefined {
    const keys = keysWithPrefix(syncEventPrefix) ?? [];
    for (const key of keys) {
      if (memoryRemoved.has(key)) continue;
      const parts = parseEventKeyName(key);
      if (!parts || parts.eventId !== eventId) continue;
      const raw = readItem(key);
      if (typeof raw !== 'string') continue;
      const event = parseStoredEvent(raw, parts);
      if (event) return { ...parts, event };
    }
    return undefined;
  }

  function findEventOwner(eventId: string): { ownerId: string; guest: boolean } | undefined {
    const found = findEvent(eventId);
    return found ? { ownerId: found.ownerId, guest: found.guest } : undefined;
  }

  function copyGuestEvent(ownerId: string, event: SyncEvent): CopyGuestResult {
    if (isDone(event.eventId)) return 'owned-same';
    const existing = findEvent(event.eventId);
    if (existing) return existing.ownerId === ownerId ? 'owned-same' : 'owned-other';
    if (!durable) return 'failed';
    const order = takeOrder();
    const key = eventKeyName(ownerId, true, order, event.eventId);
    const record: StoredEvent = { ownerId, guest: true, order, event };
    try {
      backing.setItem(key, JSON.stringify(record));
    } catch {
      storageOk = false;
      return 'failed';
    }
    const parts: EventKeyParts = { key, ownerId, guest: true, order, eventId: event.eventId };
    const raw = readItem(key);
    const verified = raw !== undefined ? parseStoredEvent(raw ?? null, parts) : undefined;
    if (!verified) {
      removeDurable(key);
      return 'failed';
    }
    storageOk = true;
    return 'saved';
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
    const legacyRaw = readItem(syncStorageKey);
    if (typeof legacyRaw === 'string') {
      const legacy = parseLegacy(legacyRaw);
      const owner = legacy?.owners.find((item) => item.ownerId === ownerId);
      for (const rejected of owner?.rejected ?? []) {
        const key = rejected.eventId || `${rejected.rejectedAt}:${found.size}`;
        if (rejected.eventId && found.has(rejected.eventId)) continue;
        found.set(key, rejected);
      }
    }
    return [...found.values()];
  }

  function migrateLegacy(): boolean {
    const raw = readItem(syncStorageKey);
    if (raw === undefined) return false;
    if (raw === null) return true;
    if (!durable) return false;
    const legacy = parseLegacy(raw);
    if (!legacy) return removeDurable(syncStorageKey);
    const legacyDone = new Set([...legacy.confirmed, ...legacy.guestDone]);
    for (const eventId of legacyDone) {
      if (!writeDurable(doneKeyName(eventId), '1')) return false;
    }
    for (const owner of legacy.owners) {
      const rejectedIds = new Set(owner.rejected.map((item) => item.eventId).filter(Boolean));
      let accountIndex = 0;
      let guestIndex = 0;
      for (const entry of owner.events) {
        const index = entry.guest ? guestIndex++ : accountIndex++;
        const eventId = entry.event.eventId;
        if (legacyDone.has(eventId) || rejectedIds.has(eventId)) continue;
        const order = legacyOrder(index);
        const key = eventKeyName(owner.ownerId, entry.guest, order, eventId);
        const record: StoredEvent = {
          ownerId: owner.ownerId,
          guest: entry.guest,
          order,
          event: entry.event,
        };
        if (!writeDurable(key, JSON.stringify(record))) return false;
      }
      for (const [index, rejected] of owner.rejected.entries()) {
        const suffix = rejected.eventId || `invalid-${index}`;
        if (!writeDurable(rejectedKeyName(owner.ownerId, suffix), JSON.stringify(rejected))) {
          return false;
        }
      }
    }
    return removeDurable(syncStorageKey);
  }

  function loadRetry(ownerId: string, at: number): RetryState | null {
    const key = retryKeyName(ownerId);
    const raw = readItem(key);
    if (typeof raw !== 'string') return null;
    const parsed = parseRetryValue(raw, at);
    if (!parsed) {
      removeDurable(key);
      return null;
    }
    return parsed;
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
    copyGuestEvent,
    findEventOwner,
    isDoneEvent: isDone,
    markDone,
    removeEvent,
    rejectEvent,
    listRejected,
    migrateLegacy,
    loadRetry,
    saveRetry,
    clearRetry,
  };
}
