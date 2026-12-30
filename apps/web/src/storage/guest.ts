// O que o visitante ainda não enviou, a lição que ele pode retomar e o curso escolhido. O progresso
// em si vive no servidor (`docs/dispositivos.md`); aqui fica só a fila de POST /progress/sync.
//
// Não há valor compartilhado entre abas: cada evento tem a sua chave, por `eventId`, com a visita em
// que foi feito. Quem usava o site antes do registro de aparelho tem eventos nas mesmas chaves, sem
// visita: eles são a própria fila, e sobem uma vez, com os mesmos `eventId`.
import {
  courseIdSchema,
  syncEventSchema,
  type CourseId,
  type LessonSession,
  type SyncEvent,
} from '@fluengo/contracts';

/** Chave do curso (`{ course }`) e começo das outras chaves do visitante. */
export const guestStorageKey = 'fluengo.guest.v1';
const sessionPrefix = `${guestStorageKey}.session.`;
const eventPrefix = `${guestStorageKey}.event.`;
/** Meta semanal que a versão anterior guardava só no aparelho. */
const goalPrefix = `${guestStorageKey}.goal.`;
/** Limite de eventos por lote no contrato. */
const batchSize = 200;
/** O servidor esquece a visita depois disto; o que for mais velho não sobe mais. */
export const keepMs = 180 * 24 * 60 * 60 * 1000;

interface GuestRecord {
  /** Posição estável entre abas: hora de criação e ordem de inclusão. */
  order: string;
  event?: SyncEvent;
  /** Há um evento, mas o contrato não o aceita: o registro fica como está, sem ser enviado. */
  invalid?: true;
  /** A visita em que foi feito; não muda depois de gravada. */
  visit?: string;
  /** Quando a visita foi gravada: a fila não dura mais que o servidor lembra dela. */
  at?: number;
  /** Lançamento que a versão anterior guardava; só a história ainda importa. */
  study?: unknown;
}

export interface StoryRead {
  course: CourseId;
  storyId: string;
}

function parseRecord(raw: string | null): GuestRecord | undefined {
  try {
    const saved = JSON.parse(raw ?? 'null') as Record<string, unknown> | null;
    if (typeof saved?.order !== 'string') return undefined;
    const event = syncEventSchema.safeParse(saved.event).data;
    const { visit, at, study } = saved;
    return {
      order: saved.order,
      ...(event && { event }),
      ...(!event && saved.event !== undefined && { invalid: true as const }),
      ...(typeof visit === 'string' && { visit }),
      ...(typeof at === 'number' && { at }),
      ...(study !== undefined && { study }),
    };
  } catch {
    return undefined;
  }
}
let lastTime = 0;
let sequence = 0;
function nextOrder(): string {
  lastTime = Math.max(Date.now(), lastTime);
  sequence += 1;
  return `${lastTime.toString(36).padStart(11, '0')}-${sequence.toString(36).padStart(7, '0')}`;
}

/** `crypto.randomUUID` só existe em contexto seguro; a prévia em rede local é http. */
export function uuid(): string {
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

export function createGuestStore(
  storage: Storage | undefined = deviceStorage(),
  now: () => Date = () => new Date(),
) {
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

  /** Chaves do visitante que começam com `prefix`, no aparelho, na espera ou já vistas. */
  function keys(prefix: string): string[] {
    flush();
    const found = new Set([...pending.keys(), ...known.keys()]);
    try {
      for (let index = 0; index < storage!.length; index++) {
        const key = storage!.key(index);
        if (key) found.add(key);
      }
    } catch {
      // Sem listar, ficam as chaves já vistas.
    }
    return [...found].filter((key) => key.startsWith(prefix));
  }

  function records(): (GuestRecord & { eventId: string })[] {
    return keys(eventPrefix)
      .flatMap((key) => {
        const record = parseRecord(get(key));
        return record ? [{ ...record, eventId: key.slice(eventPrefix.length) }] : [];
      })
      .sort((a, b) => a.order.localeCompare(b.order) || a.eventId.localeCompare(b.eventId));
  }

  const events = () => records().flatMap(({ event }) => (event ? [event] : []));
  const expired = ({ at }: GuestRecord) => at !== undefined && now().getTime() - at > keepMs;
  const goalKey = (course: string, owner: string | null) =>
    owner ? `${goalPrefix}@${encodeURIComponent(owner)}.${course}` : goalPrefix + course;
  function goals(owner: string | null) {
    const prefix = goalKey('', owner);
    return keys(prefix).flatMap((key) => {
      const course = courseIdSchema.safeParse(key.slice(prefix.length)).data;
      const days = Number(get(key));
      return course && Number.isInteger(days) && days >= 1 && days <= 7 ? [{ course, days }] : [];
    });
  }
  const recordOf = (eventId: string) => parseRecord(get(eventPrefix + eventId));
  /** Lição em andamento de quem estuda; `null` é o visitante. Ninguém vê a de outra conta. */
  function lessons(owner: string | null) {
    const prefix = owner ? `${sessionPrefix}@${encodeURIComponent(owner)}.` : sessionPrefix;
    return {
      session(lessonId: string): unknown {
        flush();
        try {
          return JSON.parse(get(prefix + lessonId) ?? 'null') ?? undefined;
        } catch {
          return undefined;
        }
      },
      saveSession: (session: LessonSession) =>
        put(prefix + session.lessonId, JSON.stringify(session)),
      clearSession: (lessonId: string) => put(prefix + lessonId, null),
    };
  }
  const guestSessionKeys = () =>
    keys(sessionPrefix).filter((key) => !key.startsWith(`${sessionPrefix}@`));

  return {
    lessons,

    /** A lição começada como visitante passa à conta que entra; a que ela já tinha vale mais. */
    adoptLessons(owner: string) {
      const mine = lessons(owner);
      for (const key of guestSessionKeys()) {
        const value = get(key);
        const lessonId = key.slice(sessionPrefix.length);
        const target = `${sessionPrefix}@${encodeURIComponent(owner)}.${lessonId}`;
        if (value !== null && mine.session(lessonId) === undefined) put(target, value);
        // Só tira a do visitante depois de a outra estar gravada.
        if (!pending.has(target)) put(key, null);
      }
    },

    /** `false` quando o que falta enviar só existe enquanto a página estiver aberta. */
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
    /** Esquece o curso escolhido. */
    clearCourse: () => put(guestStorageKey, JSON.stringify({})),

    ...lessons(null),

    /** Guarda para o envio; `visit` é `null` enquanto o registro não respondeu. */
    add(event: SyncEvent, visit: string | null) {
      const parsed = syncEventSchema.parse(event);
      // Reenvio: o registro já existe e não é regravado.
      if (get(eventPrefix + parsed.eventId) !== null) return;
      const record: GuestRecord = {
        order: nextOrder(),
        event: parsed,
        ...(visit && { visit, at: now().getTime() }),
      };
      put(eventPrefix + parsed.eventId, JSON.stringify(record));
    },

    visitOf: (eventId: string) => recordOf(eventId)?.visit,

    /** Quando a visita foi gravada no evento. */
    stampedAt: (eventId: string) => recordOf(eventId)?.at,

    /** Só grava a visita em quem ainda não tem. */
    stamp(eventId: string, visit: string) {
      const record = recordOf(eventId);
      if (!record?.event || record.visit) return;
      put(eventPrefix + eventId, JSON.stringify({ ...record, visit, at: now().getTime() }));
    },

    /** Quantos eventos deste aparelho esperam o envio. */
    unsent: () => records().filter((record) => record.event && !expired(record)).length,

    /** Registros que ficam guardados aqui e não sobem: estragados ou velhos demais. */
    stuck: () => records().filter((record) => record.invalid || expired(record)).length,

    /**
     * O que a versão anterior calculava no aparelho sai, uma vez; ficam só os eventos sem resposta.
     * Devolve as histórias concluídas, para a marca de "lida".
     */
    takeLegacyStories(): StoryRead[] {
      return records().flatMap(({ study, eventId, invalid, ...record }) => {
        // Estragado: fica intacto, para dar para recuperar.
        if (study === undefined || invalid) return [];
        put(eventPrefix + eventId, record.event ? JSON.stringify(record) : null);
        const entry = (study as { entry?: Record<string, unknown> } | null)?.entry;
        const course = courseIdSchema.safeParse(entry?.course).data;
        return entry?.kind === 'story' && course && typeof entry.storyId === 'string'
          ? [{ course, storyId: entry.storyId }]
          : [];
      });
    },

    /** Metas que a versão anterior guardava só no aparelho. */
    legacyGoals: (owner: string | null = null) => goals(owner),
    dropGoal: (course: CourseId, owner: string | null = null) => put(goalKey(course, owner), null),
    /** A meta do visitante passa a quem entra; a que essa pessoa já esperava enviar vale mais. */
    adoptGoals(owner: string) {
      for (const { course, days } of goals(null)) {
        if (get(goalKey(course, owner)) === null) put(goalKey(course, owner), String(days));
        // Só tira a do visitante depois de a outra estar gravada.
        if (!pending.has(goalKey(course, owner))) put(goalKey(course, null), null);
      }
    },

    /**
     * Ao sair da conta: some a lição em andamento do visitante e o que a versão anterior guardava e
     * já tinha subido. Evento sem resposta do servidor fica.
     */
    forget() {
      for (const key of keys(eventPrefix)) {
        const record = parseRecord(get(key));
        if (record && !record.event && !record.invalid) put(key, null);
      }
      for (const key of guestSessionKeys()) put(key, null);
    },
    /** Conta excluída: saem as lições em andamento e as metas dela, também as que não couberam. */
    forgetOwner(owner: string) {
      const mine = `@${encodeURIComponent(owner)}.`;
      for (const key of [...keys(sessionPrefix + mine), ...keys(goalPrefix + mine)]) put(key, null);
    },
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
      return !record || record.event !== undefined || record.invalid === true;
    },

    /** O servidor respondeu: o evento sai. `false` se o aparelho ainda não deixou gravar isso. */
    settle(eventId: string): boolean {
      const key = eventPrefix + eventId;
      put(key, null);
      return !pending.has(key) && disk(key) !== undefined;
    },
  };
}

export type GuestStore = ReturnType<typeof createGuestStore>;
export const guestStore = createGuestStore();
