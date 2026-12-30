// Fila de envio guardada no aparelho. Cada evento, recusa, espera e posse ficam em chaves próprias:
// nenhuma gravação reescreve o que outra aba gravou.
//
// Posse do visitante: ao entrar numa conta, UMA chave nova guarda o dono e todos os eventos de
// visitante ainda sem dono. Ou ela coube, e o conjunto inteiro é dessa conta, ou não coube e nada
// é de ninguém nem é enviado; se a pessoa sai assim, quem entrar depois leva tudo. O que for
// respondido depois da posse é evento novo, livre para a próxima conta. Não há cópia: a fila do
// visitante é o próprio registro dele, filtrado pela posse. Se duas chaves citam o mesmo evento
// (só sem exclusão entre abas), vale a de menor nome. A chave some quando nenhum dos seus eventos
// está mais no aparelho.
import {
  errorCodeSchema,
  syncEventSchema,
  type ErrorCode,
  type SyncEvent,
} from '@fluengo/contracts';

export const syncEventPrefix = 'fluengo.sync.event.v2.';
export const syncRejectedPrefix = 'fluengo.sync.rejected.v2.';
export const syncRetryPrefix = 'fluengo.sync.retry.v2.';
export const syncClaimPrefix = 'fluengo.sync.claim.v1.';
/** Visita que o servidor já não aceita do visitante: só uma conta pode enviar. */
export const syncClosedPrefix = 'fluengo.sync.closed.v1.';
/** Visita que o servidor recusou desta conta: é de outra pessoa. */
export const syncRefusedPrefix = 'fluengo.sync.refused.v1.';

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
  order: string;
}

export interface StoredEvent {
  ownerId: string;
  order: string;
  event: SyncEvent;
}

export interface GuestQueue {
  /** Posse desta conta. */
  mine: SyncEvent[];
  /** Ainda de ninguém. */
  free: SyncEvent[];
  /** `false` quando não deu para ler as posses: nada do visitante pode sair. */
  readable: boolean;
}

interface Claim {
  key: string;
  owner: string;
  ids: string[];
  /** Citava evento que só existia na memória: sumir do aparelho não prova que foi resolvido. */
  volatile: boolean;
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
  /**
   * `events` é lido depois das posses: o que sumiu entre as duas leituras já foi resolvido. O que
   * a conta não pode enviar (visita de outra) não é dela nem está livre para ela.
   */
  guestQueue(
    ownerId: string,
    events: () => SyncEvent[],
    visitOf?: (eventId: string) => string | undefined,
  ): GuestQueue;
  closeVisit(visit: string): void;
  closed(visit: string): boolean;
  refuseVisit(ownerId: string, visit: string): void;
  /** Grava a posse em uma chave e confere; `false` se não coube. */
  claim(ownerId: string, eventIds: string[], volatile: boolean): boolean;
  releaseClaims(onDevice: (eventId: string) => boolean): void;
  /** O servidor respondeu por um evento de visitante; `persisted` se o aparelho registrou isso. */
  settled(eventId: string, persisted: boolean): void;
  removeEvent(ownerId: string, eventId: string): void;
  rejectEvent(ownerId: string, event: SyncEvent, code: RejectCode, rejectedAt: string): boolean;
  listRejected(ownerId: string): RejectedEvent[];
  loadRetry(ownerId: string, now: number): RetryState | null;
  saveRetry(ownerId: string, state: RetryState): void;
  clearRetry(ownerId: string): void;
  /**
   * Conta excluída: larga as posses e o que só estava na memória. Devolve os eventos de visitante
   * que eram dela, para saírem do aparelho; sem conseguir ler as posses, nenhum.
   */
  forget(ownerId: string, visitOf: (eventId: string) => string | undefined): string[];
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

function eventKeyName(ownerId: string, order: string, eventId: string): string {
  return `${syncEventPrefix}${encodePart(ownerId)}.${order}.${encodePart(eventId)}`;
}

interface EventKeyParts {
  key: string;
  ownerId: string;
  order: string;
  eventId: string;
}

function parseEventKeyName(key: string): EventKeyParts | undefined {
  if (!key.startsWith(syncEventPrefix)) return undefined;
  const parts = key.slice(syncEventPrefix.length).split('.');
  if (parts.length !== 3) return undefined;
  const [owner, order, eventId] = parts as [string, string, string];
  if (!order || !eventId) return undefined;
  try {
    return { key, ownerId: decodePart(owner), order, eventId: decodePart(eventId) };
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
    if (saved.ownerId !== parts.ownerId || saved.order !== parts.order) return undefined;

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
  /** Respondidos pelo servidor que o aparelho ainda não conseguiu registrar. */
  const unsettled = new Set<string>();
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

  /** `undefined` quando não deu para ler. Chave ilegível não cita evento nenhum. */
  function readClaims(): Claim[] | undefined {
    const keys = keysWithPrefix(syncClaimPrefix);
    if (!keys) return undefined;
    const claims: Claim[] = [];
    for (const key of keys.sort()) {
      const raw = readItem(key);
      if (raw === undefined) return undefined;
      try {
        const saved: unknown = JSON.parse(raw ?? 'null');
        if (isObject(saved) && typeof saved.owner === 'string' && Array.isArray(saved.ids)) {
          claims.push({
            key,
            owner: saved.owner,
            ids: saved.ids.filter((id) => typeof id === 'string'),
            volatile: saved.volatile === true,
          });
        }
      } catch {
        // Gravada em uma operação e conferida: só estraga por fora do app.
      }
    }
    return claims;
  }

  /** O que o aparelho não deixou gravar vale nesta página, para o envio não andar em círculo. */
  const marks = new Set<string>();
  const marked = (key: string) => marks.has(key) || typeof readItem(key) === 'string';
  function mark(key: string) {
    marks.add(key);
    writeDurable(key, '1');
  }
  const refusedKey = (ownerId: string, visit: string) =>
    `${syncRefusedPrefix}${encodePart(ownerId)}.${encodePart(visit)}`;
  const closedKey = (visit: string) => `${syncClosedPrefix}${encodePart(visit)}`;

  /** De quem é cada evento de visitante com posse. */
  function ownersOf(claims: Claim[], refused: (owner: string, eventId: string) => boolean) {
    const owners = new Map<string, string>();
    for (const claim of claims) {
      for (const id of claim.ids)
        if (!owners.has(id) && !refused(claim.owner, id)) owners.set(id, claim.owner);
    }
    return owners;
  }

  function forget(ownerId: string, visitOf: (eventId: string) => string | undefined): string[] {
    const claims = readClaims() ?? [];
    const owners = ownersOf(claims, (owner, eventId) => {
      const visit = visitOf(eventId);
      return visit !== undefined && marked(refusedKey(owner, visit));
    });
    for (const claim of claims) if (claim.owner === ownerId) removeDurable(claim.key);
    for (const [key, record] of [...memoryEvents])
      if (record.ownerId === ownerId) memoryEvents.delete(key);
    for (const [key, record] of [...memoryRejected])
      if (record.ownerId === ownerId) memoryRejected.delete(key);
    return [...owners].flatMap(([id, owner]) => (owner === ownerId ? [id] : []));
  }

  function guestQueue(
    ownerId: string,
    events: () => SyncEvent[],
    visitOf: (eventId: string) => string | undefined = () => undefined,
  ): GuestQueue {
    const claims = readClaims();
    const rejected = rejectedIdsFor(ownerId);
    const refused = (owner: string, eventId: string) => {
      const visit = visitOf(eventId);
      return visit !== undefined && marked(refusedKey(owner, visit));
    };
    const waiting = events().filter(
      ({ eventId }) =>
        !unsettled.has(eventId) && !rejected.has(eventId) && !refused(ownerId, eventId),
    );
    if (!claims) return { mine: [], free: waiting, readable: false };
    const owners = ownersOf(claims, refused);
    return {
      mine: waiting.filter((event) => owners.get(event.eventId) === ownerId),
      free: waiting.filter((event) => !owners.has(event.eventId)),
      readable: true,
    };
  }

  function claim(ownerId: string, eventIds: string[], volatile: boolean): boolean {
    const key = `${syncClaimPrefix}${takeOrder()}-${Math.random().toString(36).slice(2, 10)}`;
    const value = JSON.stringify({ owner: ownerId, ids: eventIds, volatile });
    if (writeDurable(key, value) && readItem(key) === value) return true;
    storageOk = false;
    removeDurable(key);
    return false;
  }

  function releaseClaims(onDevice: (eventId: string) => boolean): void {
    for (const item of readClaims() ?? []) {
      if (!item.volatile && !item.ids.some(onDevice)) removeDurable(item.key);
    }
  }

  function settled(eventId: string, persisted: boolean): void {
    if (persisted) unsettled.delete(eventId);
    else unsettled.add(eventId);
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
    const rejectedIds = rejectedIdsFor(ownerId);
    const skip = (id: string) => rejectedIds.has(id) || unsettled.has(id);
    const found = new Map<string, QueuedEvent>();
    for (const key of keysWithPrefix(prefix) ?? []) {
      const parts = parseEventKeyName(key);
      if (!parts || parts.ownerId !== ownerId || skip(parts.eventId)) continue;
      const event = parseStoredEvent(readItem(key) ?? null, parts);
      if (event) found.set(parts.eventId, { event, order: parts.order });
    }
    for (const { ownerId: owner, event, order } of memoryEvents.values()) {
      if (owner !== ownerId || found.has(event.eventId) || skip(event.eventId)) continue;
      found.set(event.eventId, { event, order });
    }
    return [...found.values()].sort(
      (a, b) => a.order.localeCompare(b.order) || a.event.eventId.localeCompare(b.event.eventId),
    );
  }

  function enqueueEvent(ownerId: string, event: SyncEvent): 'saved' | 'memory' {
    const order = takeOrder();
    const key = eventKeyName(ownerId, order, event.eventId);
    const record: StoredEvent = { ownerId, order, event };
    if (writeDurable(key, JSON.stringify(record))) {
      for (const [memoryKey, saved] of [...memoryEvents]) {
        if (saved.event.eventId === event.eventId) memoryEvents.delete(memoryKey);
      }
      return 'saved';
    }
    memoryEvents.set(key, record);
    return 'memory';
  }

  function removeEvent(ownerId: string, eventId: string): void {
    const keys = keysWithPrefix(`${syncEventPrefix}${encodePart(ownerId)}.`);
    let ok = keys !== undefined;
    for (const key of keys ?? []) {
      if (parseEventKeyName(key)?.eventId === eventId && !removeDurable(key)) ok = false;
    }
    for (const [key, record] of [...memoryEvents]) {
      if (record.ownerId === ownerId && record.event.eventId === eventId) memoryEvents.delete(key);
    }
    if (!ok) unsettled.add(eventId);
    else if (keys?.length) unsettled.delete(eventId);
  }

  function rejectEvent(
    ownerId: string,
    event: SyncEvent,
    code: RejectCode,
    rejectedAt: string,
  ): boolean {
    const key = rejectedKeyName(ownerId, event.eventId);
    const rejected: RejectedEvent = { eventId: event.eventId, code, rejectedAt, event };
    if (!writeDurable(key, JSON.stringify(rejected))) {
      memoryRejected.set(key, { ownerId, rejected });
      return false;
    }
    memoryRejected.delete(key);
    removeEvent(ownerId, event.eventId);
    return true;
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
        unsettled.size === 0 &&
        memoryRejected.size === 0
      );
    },
    listEvents,
    enqueueEvent,
    guestQueue,
    closeVisit: (visit) => mark(closedKey(visit)),
    closed: (visit) => marked(closedKey(visit)),
    refuseVisit: (ownerId, visit) => mark(refusedKey(ownerId, visit)),
    claim,
    releaseClaims,
    settled,
    removeEvent,
    rejectEvent,
    listRejected,
    loadRetry,
    saveRetry,
    clearRetry,
    forget,
  };
}
