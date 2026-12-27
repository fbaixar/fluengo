// Tudo o que o visitante faz fica neste módulo, no próprio aparelho. Os eventos já estão no
// formato de POST /progress/sync, para subirem quando houver conta.
//
// Não há valor compartilhado entre abas: cada resposta ou lição concluída tem a sua chave, por
// `eventId`, escrita uma vez com o lançamento do livro no mesmo valor; cada sessão tem a chave da
// lição e o curso a dele. O livro mostrado é a reunião dos lançamentos, refeita pelas regras de
// `learning`. Depois que o servidor responde, o evento sai da chave e o lançamento fica.
import {
  courseIdSchema,
  ledgerEntrySchema,
  syncEventSchema,
  type Answer,
  type CourseId,
  type LedgerEntry,
  type LessonSession,
  type SyncEvent,
} from '@fluengo/contracts';
import { recordStudy, totals, type StudyContext } from '@fluengo/learning';

/** Chave do curso (`{ course }`) e começo das outras chaves do visitante. */
export const guestStorageKey = 'fluengo.guest.v1';
const sessionPrefix = `${guestStorageKey}.session.`;
const eventPrefix = `${guestStorageKey}.event.`;
/** Limite de eventos por lote no contrato. */
const batchSize = 200;

type LessonEntry = Extract<LedgerEntry, { kind: 'lesson' }>;

interface GuestRecord {
  /** Posição estável entre abas: hora de criação e ordem de inclusão. */
  order: string;
  event?: SyncEvent;
  study?: { entry: LessonEntry; zone: string };
}

function parseRecord(raw: string | null): GuestRecord | undefined {
  try {
    const saved = JSON.parse(raw ?? 'null') as {
      order?: unknown;
      event?: unknown;
      study?: { entry?: unknown; zone?: unknown };
    } | null;
    if (typeof saved?.order !== 'string') return undefined;
    const event = syncEventSchema.safeParse(saved.event).data;
    const entry = ledgerEntrySchema.safeParse(saved.study?.entry).data;
    const zone = saved.study?.zone;
    return {
      order: saved.order,
      ...(event && { event }),
      ...(entry?.kind === 'lesson' && typeof zone === 'string' && { study: { entry, zone } }),
    };
  } catch {
    return undefined;
  }
}

/**
 * Cada lançamento é refeito por `recordStudy` sobre os anteriores: a mesma lição concluída em duas
 * abas não vale duas primeiras vezes, nem o bônus da unidade sai em dobro.
 */
function replay(records: GuestRecord[]): LedgerEntry[] {
  return records.reduce<LedgerEntry[]>((ledger, { study }) => {
    if (!study) return ledger;
    const { eventId, occurredAt, course, lessonId, completedUnitId } = study.entry;
    const units = completedUnitId ? [{ id: completedUnitId, course, lessons: [lessonId] }] : [];
    try {
      const result = recordStudy(
        ledger,
        { kind: 'lesson', eventId, occurredAt, course, lessonId },
        { timeZone: study.zone, units, items: [] },
      );
      return result.ok ? result.ledger : ledger;
    } catch {
      // Fuso estragado no aparelho: só este lançamento fica de fora.
      return ledger;
    }
  }, []);
}

let lastTime = 0;
let sequence = 0;
function nextOrder(): string {
  lastTime = Math.max(Date.now(), lastTime);
  sequence += 1;
  return `${lastTime.toString(36).padStart(11, '0')}-${sequence.toString(36).padStart(7, '0')}`;
}

/** `crypto.randomUUID` só existe em contexto seguro; a prévia em rede local é http. */
function uuid(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function deviceStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export interface LessonEvent {
  lessonId: string;
  lessonVersion: string;
}

export function createGuestStore(storage: Storage | undefined = deviceStorage()) {
  /**
   * Gravações que ainda não couberam no aparelho. `before` é o que a chave tinha quando foi feita:
   * se outra aba gravou nela depois, vale a da outra. `undefined` quando não deu para ler.
   */
  const pending = new Map<string, { value: string | null; before: string | null | undefined }>();
  /** Último conteúdo visto de cada chave: é o que se mostra enquanto a leitura falha. */
  const known = new Map<string, string>();

  /** `undefined` quando não deu para ler. */
  function disk(key: string): string | null | undefined {
    try {
      const raw = storage!.getItem(key);
      if (raw === null) known.delete(key);
      else known.set(key, raw);
      return raw;
    } catch {
      return undefined;
    }
  }

  /** Sem conseguir ler, não grava: o que está lá é desconhecido. */
  function flush() {
    for (const [key, { value, before }] of pending) {
      const current = disk(key);
      if (current === undefined) continue;
      if (before !== undefined && current !== before) {
        pending.delete(key);
        continue;
      }
      try {
        if (value === null) storage!.removeItem(key);
        else storage!.setItem(key, value);
        pending.delete(key);
      } catch {
        // Fica pendente para a próxima leitura ou gravação.
      }
    }
  }

  function put(key: string, value: string | null) {
    const before = pending.has(key) ? pending.get(key)!.before : disk(key);
    pending.set(key, { value, before });
    flush();
  }

  function get(key: string): string | null {
    const change = pending.get(key);
    if (change) return change.value;
    const raw = disk(key);
    return raw === undefined ? (known.get(key) ?? null) : raw;
  }

  function records(): (GuestRecord & { eventId: string })[] {
    flush();
    const keys = new Set([...pending.keys(), ...known.keys()]);
    try {
      for (let index = 0; index < storage!.length; index++) {
        const key = storage!.key(index);
        if (key) keys.add(key);
      }
    } catch {
      // Sem listar, ficam as chaves já vistas.
    }
    return [...keys]
      .filter((key) => key.startsWith(eventPrefix))
      .flatMap((key) => {
        const record = parseRecord(get(key));
        return record ? [{ ...record, eventId: key.slice(eventPrefix.length) }] : [];
      })
      .sort((a, b) => a.order.localeCompare(b.order) || a.eventId.localeCompare(b.eventId));
  }

  const ledger = () => replay(records());
  const events = () => records().flatMap(({ event }) => (event ? [event] : []));

  function add(event: SyncEvent, study?: GuestRecord['study']) {
    const record: GuestRecord = {
      order: nextOrder(),
      event: syncEventSchema.parse(event),
      ...(study && { study }),
    };
    put(eventPrefix + event.eventId, JSON.stringify(record));
  }

  return {
    /** `false` quando o progresso só existe enquanto a página estiver aberta. */
    saved() {
      flush();
      return disk(guestStorageKey) !== undefined && pending.size === 0;
    },
    course() {
      flush();
      try {
        const saved = JSON.parse(get(guestStorageKey) ?? 'null') as { course?: unknown } | null;
        return courseIdSchema.safeParse(saved?.course).data;
      } catch {
        return undefined;
      }
    },
    setCourse: (course: CourseId) => put(guestStorageKey, JSON.stringify({ course })),

    session(lessonId: string): unknown {
      flush();
      try {
        return JSON.parse(get(sessionPrefix + lessonId) ?? 'null') ?? undefined;
      } catch {
        return undefined;
      }
    },
    saveSession: (session: LessonSession) =>
      put(sessionPrefix + session.lessonId, JSON.stringify(session)),
    clearSession: (lessonId: string) => put(sessionPrefix + lessonId, null),

    recordAnswer(event: LessonEvent & { stepId: string; answer: Answer }) {
      add({ kind: 'answer', eventId: uuid(), occurredAt: new Date().toISOString(), ...event });
    },

    /** O XP mostrado é o das regras de `learning`; na conta, vale o que o servidor calcular. */
    completeLesson({
      course,
      units,
      ...event
    }: LessonEvent & { course: CourseId; units: StudyContext['units'] }) {
      const eventId = uuid();
      const occurredAt = new Date().toISOString();
      const zone = timeZone();
      const result = recordStudy(
        ledger(),
        { kind: 'lesson', eventId, occurredAt, course, lessonId: event.lessonId },
        { timeZone: zone, units, items: [] },
      );
      const entry = result.ok && result.entry.kind === 'lesson' ? result.entry : undefined;
      add({ kind: 'lessonCompleted', eventId, occurredAt, ...event }, entry && { entry, zone });
      return { xpAwarded: entry?.xp ?? 0, totalXp: totals(ledger()).xp };
    },

    completedLessonIds: () => [
      ...new Set(ledger().flatMap((e) => (e.kind === 'lesson' ? [e.lessonId] : []))),
    ],
    xp: () => totals(ledger()).xp,

    syncBatches(zone: string = timeZone()) {
      const all = events();
      return Array.from({ length: Math.ceil(all.length / batchSize) }, (_, index) => ({
        guest: true,
        timeZone: zone,
        events: all.slice(index * batchSize, (index + 1) * batchSize),
      }));
    },

    /** `true` enquanto o aparelho guarda o evento ainda sem resposta, ou quando não dá para saber. */
    onDevice(eventId: string): boolean {
      const raw = disk(eventPrefix + eventId);
      if (raw === undefined) return true;
      if (raw === null) return false;
      const record = parseRecord(raw);
      return !record || record.event !== undefined;
    },

    /**
     * O servidor respondeu: o evento sai e o lançamento fica, para XP e lições não voltarem.
     * `false` se o aparelho ainda não deixou gravar isso.
     */
    settle(eventId: string): boolean {
      const key = eventPrefix + eventId;
      const record = parseRecord(get(key));
      if (record?.event) {
        const { order, study } = record;
        put(key, study ? JSON.stringify({ order, study }) : null);
      } else flush();
      return !pending.has(key) && disk(key) !== undefined;
    },
  };
}

export type GuestStore = ReturnType<typeof createGuestStore>;
export const guestStore = createGuestStore();
