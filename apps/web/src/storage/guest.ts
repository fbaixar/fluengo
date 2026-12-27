// Tudo o que o visitante faz fica neste módulo, no próprio aparelho. Os eventos já estão no
// formato de POST /progress/sync, para subirem quando houver conta.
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

const key = 'fluengo.guest.v1';
/** Limite de eventos por lote no contrato. */
const batchSize = 200;

interface Data {
  course?: CourseId;
  sessions: Record<string, unknown>;
  events: SyncEvent[];
  ledger: LedgerEntry[];
}

const empty = (): Data => ({ sessions: {}, events: [], ledger: [] });

/** Item inválido sai sozinho: um estrago não leva o resto do progresso. */
function valid<T>(list: unknown, schema: { safeParse(v: unknown): { data?: T } }): T[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const { data } = schema.safeParse(item);
    return data === undefined ? [] : [data];
  });
}

function parse(raw: string | null): Data {
  if (!raw) return empty();
  try {
    const saved = JSON.parse(raw) as Partial<Record<keyof Data, unknown>>;
    const course = courseIdSchema.safeParse(saved.course).data;
    return {
      ...(course && { course }),
      sessions: { ...(saved.sessions as Record<string, unknown> | undefined) },
      events: valid(saved.events, syncEventSchema),
      ledger: valid(saved.ledger, ledgerEntrySchema),
    };
  } catch {
    return empty();
  }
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
  /** Só é usada quando o aparelho não deixa ler ou gravar. */
  let memory: Data | undefined = storage ? undefined : empty();

  function read(): Data {
    if (memory) return memory;
    try {
      return parse(storage!.getItem(key));
    } catch {
      return (memory = empty());
    }
  }

  function write(change: (data: Data) => void) {
    const data = read();
    change(data);
    try {
      storage!.setItem(key, JSON.stringify(data));
      memory = undefined;
    } catch {
      memory = data;
    }
  }

  const add = (data: Data, event: SyncEvent) => {
    data.events.push(syncEventSchema.parse(event));
  };

  return {
    /** `false` quando o progresso só existe enquanto a página estiver aberta. */
    saved: () => memory === undefined,
    course: () => read().course,
    setCourse: (course: CourseId) => write((data) => void (data.course = course)),

    session: (lessonId: string): unknown => read().sessions[lessonId],
    saveSession: (session: LessonSession) =>
      write((data) => void (data.sessions[session.lessonId] = session)),
    clearSession: (lessonId: string) => write((data) => void delete data.sessions[lessonId]),

    recordAnswer(event: LessonEvent & { stepId: string; answer: Answer }) {
      write((data) =>
        add(data, {
          kind: 'answer',
          eventId: uuid(),
          occurredAt: new Date().toISOString(),
          ...event,
        }),
      );
    },

    /** O XP mostrado é o das regras de `learning`; na conta, vale o que o servidor calcular. */
    completeLesson({
      course,
      units,
      ...event
    }: LessonEvent & { course: CourseId; units: StudyContext['units'] }) {
      let xpAwarded = 0;
      let totalXp = 0;
      write((data) => {
        const eventId = uuid();
        const occurredAt = new Date().toISOString();
        add(data, { kind: 'lessonCompleted', eventId, occurredAt, ...event });
        const result = recordStudy(
          data.ledger,
          { kind: 'lesson', eventId, occurredAt, course, lessonId: event.lessonId },
          { timeZone: timeZone(), units, items: [] },
        );
        if (result.ok) {
          data.ledger = result.ledger;
          xpAwarded = 'xp' in result.entry ? result.entry.xp : 0;
        }
        totalXp = totals(data.ledger).xp;
      });
      return { xpAwarded, totalXp };
    },

    completedLessonIds: () => [
      ...new Set(read().ledger.flatMap((e) => (e.kind === 'lesson' ? [e.lessonId] : []))),
    ],
    xp: () => totals(read().ledger).xp,

    syncBatches(zone: string = timeZone()) {
      const { events } = read();
      return Array.from({ length: Math.ceil(events.length / batchSize) }, (_, index) => ({
        guest: true,
        timeZone: zone,
        events: events.slice(index * batchSize, (index + 1) * batchSize),
      }));
    },
  };
}

export type GuestStore = ReturnType<typeof createGuestStore>;
export const guestStore = createGuestStore();
