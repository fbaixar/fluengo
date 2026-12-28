import { uiLocale } from '../language/locale.ts';
// Tudo o que o visitante faz fica neste módulo, no próprio aparelho. Os eventos já estão no
// formato de POST /progress/sync, para subirem quando houver conta.
//
// Não há valor compartilhado entre abas: cada evento tem a sua chave, por `eventId`, escrita uma
// vez com o que ele muda no mesmo valor; cada sessão tem a chave da lição, cada meta a do curso e o
// curso escolhido a dele. O livro, as palavras e a agenda de revisão são a reunião desses
// registros, refeita pelas regras de `learning`. Depois que o servidor responde, o evento sai da
// chave e o resto fica.
import {
  courseIdSchema,
  ledgerEntrySchema,
  syncEventSchema,
  type Answer,
  type AnswerResponse,
  type CourseDetail,
  type CourseId,
  type LedgerEntry,
  type LessonSession,
  type ProgressSummary,
  type ShopCategory,
  type SyncEvent,
  type Vocabulary,
} from '@fluengo/contracts';
import {
  buy,
  dailyQueue,
  feed,
  fluiState,
  gradeText,
  localDay,
  newCard,
  nextAchievements,
  recordStudy,
  rename,
  reviewCard,
  shopCatalogFor,
  studyDays,
  totals,
  wear,
  weekProgress,
  type CommandResult,
  type ReviewCard,
  type StudyContext,
  type StudyEvent,
} from '@fluengo/learning';

/** Chave do curso (`{ course }`) e começo das outras chaves do visitante. */
export const guestStorageKey = 'fluengo.guest.v1';
const sessionPrefix = `${guestStorageKey}.session.`;
const eventPrefix = `${guestStorageKey}.event.`;
/** Meta semanal de cada curso. Só neste aparelho: o envio não tem evento para ela. */
const goalPrefix = `${guestStorageKey}.goal.`;
/** Limite de eventos por lote no contrato. */
const batchSize = 200;
/** A mesma meta inicial do servidor. */
const defaultWeeklyGoal = 3;

/** Palavra estudada e a agenda de revisão dela, como o servidor guarda na conta. */
export type StudiedWord = ReviewCard & { course: CourseId; target: string; pt: string };
export type ReviewRequest = {
  eventId: string;
  itemId: string;
  text: string;
  occurredAt: string;
};

type StudyEntry = Extract<LedgerEntry, { kind: 'lesson' | 'review' | 'story' }>;
type Command = Extract<SyncEvent, { kind: 'buy' | 'feed' | 'wear' | 'name' }>;
type Word = Pick<Vocabulary, 'id' | 'target' | 'pt'>;

/** O que um evento muda no aparelho; fica mesmo depois de o evento sair. */
type Change =
  | {
      entry: StudyEntry;
      zone: string;
      /** Palavras que a lição põe na revisão. */
      words?: Word[];
      /** Resposta de revisão certa ou quase. */
      correct?: boolean;
    }
  | { command: Command };

interface GuestRecord {
  /** Posição estável entre abas: hora de criação e ordem de inclusão. */
  order: string;
  event?: SyncEvent;
  study?: Change;
}

/** Recusa das regras de `learning`, com o mesmo código que a API daria. */
export class Refused extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}
const refusalCodes: Record<Extract<CommandResult, { ok: false }>['reason'], string> = {
  conflict: 'EVENT_CONFLICT',
  'unknown-item': 'NOT_FOUND',
  'not-for-sale': 'NOT_FOR_SALE',
  'already-owned': 'ALREADY_OWNED',
  stage: 'STAGE_REQUIRED',
  achievement: 'ACHIEVEMENT_REQUIRED',
  balance: 'INSUFFICIENT_SEEDS',
  'not-owned': 'NOT_OWNED',
  category: 'WRONG_CATEGORY',
  name: 'NAME_REFUSED',
};

const isWord = (w: unknown): w is Word => {
  const word = w as Partial<Word> | null;
  return !!word && [word.id, word.target, word.pt].every((v) => typeof v === 'string');
};

function parseChange(raw: unknown): Change | undefined {
  const saved = raw as {
    entry?: unknown;
    zone?: unknown;
    words?: unknown;
    correct?: unknown;
    command?: unknown;
  } | null;
  const command = syncEventSchema.safeParse(saved?.command).data;
  if (command) {
    const { kind } = command;
    return kind === 'buy' || kind === 'feed' || kind === 'wear' || kind === 'name'
      ? { command }
      : undefined;
  }
  const entry = ledgerEntrySchema.safeParse(saved?.entry).data;
  const zone = saved?.zone;
  if (typeof zone !== 'string') return undefined;
  if (entry?.kind !== 'lesson' && entry?.kind !== 'review' && entry?.kind !== 'story')
    return undefined;
  return {
    entry,
    zone,
    ...(Array.isArray(saved!.words) && { words: saved!.words.filter(isWord) }),
    ...(typeof saved!.correct === 'boolean' && { correct: saved!.correct }),
  };
}

function parseRecord(raw: string | null): GuestRecord | undefined {
  try {
    const saved = JSON.parse(raw ?? 'null') as {
      order?: unknown;
      event?: unknown;
      study?: unknown;
    } | null;
    if (typeof saved?.order !== 'string') return undefined;
    const event = syncEventSchema.safeParse(saved.event).data;
    const study = parseChange(saved.study);
    return { order: saved.order, ...(event && { event }), ...(study && { study }) };
  } catch {
    return undefined;
  }
}

function studyEvent(entry: StudyEntry): StudyEvent {
  const { eventId, occurredAt, course } = entry;
  const base = { eventId, occurredAt, course };
  if (entry.kind === 'lesson') return { ...base, kind: 'lesson', lessonId: entry.lessonId };
  if (entry.kind === 'review') return { ...base, kind: 'review', itemId: entry.itemId };
  return { ...base, kind: 'story', storyId: entry.storyId };
}

function runCommand(ledger: LedgerEntry[], command: Command): CommandResult {
  if (command.kind === 'buy') return buy(ledger, command);
  if (command.kind === 'feed') return feed(ledger, command);
  if (command.kind === 'wear') return wear(ledger, command);
  return rename(ledger, command);
}

/**
 * Cada lançamento é refeito pelas regras sobre os anteriores: a mesma lição concluída em duas abas
 * não vale duas primeiras vezes, nem o bônus da unidade sai em dobro, nem a segunda compra passa sem
 * sementes. A revisão vale uma vez por item e por dia; antes do vencimento, não anda.
 */
function replay(records: GuestRecord[]) {
  let ledger: LedgerEntry[] = [];
  const words = new Map<string, StudiedWord>();
  for (const { study } of records) {
    if (!study) continue;
    try {
      if ('command' in study) {
        const result = runCommand(ledger, study.command);
        if (result.ok) ledger = result.ledger;
        continue;
      }
      const { entry, zone } = study;
      const day = localDay(entry.occurredAt, zone);
      const repeated =
        entry.kind === 'review' &&
        ledger.some((e) => e.kind === 'review' && e.itemId === entry.itemId && e.day === day);
      if (repeated) continue;
      const units =
        entry.kind === 'lesson' && entry.completedUnitId
          ? [{ id: entry.completedUnitId, course: entry.course, lessons: [entry.lessonId] }]
          : [];
      const result = recordStudy(ledger, studyEvent(entry), {
        timeZone: zone,
        units,
        items: shopCatalogFor(uiLocale()),
      });
      if (!result.ok) continue;
      ledger = result.ledger;
      for (const { id, target, pt } of study.words ?? []) {
        const key = `${entry.course}.${id}`;
        if (!words.has(key))
          words.set(key, { ...newCard(id, day), course: entry.course, target, pt });
      }
      if (entry.kind === 'review') {
        const key = `${entry.course}.${entry.itemId}`;
        const word = words.get(key);
        if (word && day >= word.dueOn)
          words.set(key, { ...word, ...reviewCard(word, study.correct === true, day) });
      }
    } catch {
      // Fuso estragado no aparelho: só este lançamento fica de fora.
    }
  }
  return { ledger, words: [...words.values()] };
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

  const state = () => replay(records());
  const ledger = () => state().ledger;
  const events = () => records().flatMap(({ event }) => (event ? [event] : []));
  const stamp = () => ({ eventId: uuid(), occurredAt: now().toISOString() });

  function add(event: SyncEvent, study?: Change) {
    const record: GuestRecord = {
      order: nextOrder(),
      event: syncEventSchema.parse(event),
      ...(study && { study }),
    };
    put(eventPrefix + event.eventId, JSON.stringify(record));
  }

  /** O lançamento que as regras dão agora, para guardar com o evento. */
  function study(
    before: LedgerEntry[],
    event: StudyEvent,
    units: StudyContext['units'],
  ): { entry: StudyEntry; zone: string } | undefined {
    const zone = timeZone();
    const result = recordStudy(before, event, {
      timeZone: zone,
      units,
      items: shopCatalogFor(uiLocale()),
    });
    return result.ok ? { entry: result.entry as StudyEntry, zone } : undefined;
  }

  /**
   * Compra, comida, roupa e nome: só vira evento o que as regras aceitam, e só vale se o aparelho
   * gravar. Sem isso a tela diria "salvo" para algo que some ao fechar a página.
   */
  function command(event: Command) {
    const result = runCommand(ledger(), event);
    if (!result.ok) throw new Refused(refusalCodes[result.reason]);
    if (result.duplicate) return;
    add(event, { command: event });
    if (pending.delete(eventPrefix + event.eventId)) throw new Refused('NOT_SAVED');
  }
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
        if (value !== null && mine.session(lessonId) === undefined)
          put(`${sessionPrefix}@${encodeURIComponent(owner)}.${lessonId}`, value);
        put(key, null);
      }
    },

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
    /** Esquece o curso escolhido sem apagar o progresso de cada curso. */
    clearCourse: () => put(guestStorageKey, JSON.stringify({})),

    ...lessons(null),

    recordAnswer(event: LessonEvent & { stepId: string; answer: Answer }) {
      add({ kind: 'answer', ...stamp(), ...event });
    },

    /** O XP mostrado é o das regras de `learning`; na conta, vale o que o servidor calcular. */
    completeLesson({
      course,
      units,
      vocabulary = [],
      ...event
    }: LessonEvent & {
      course: CourseId;
      units: StudyContext['units'];
      vocabulary?: readonly Vocabulary[];
    }) {
      const sent = stamp();
      const done = study(
        ledger(),
        { kind: 'lesson', ...sent, course, lessonId: event.lessonId },
        units,
      );
      const words = vocabulary.map(({ id, target, pt }) => ({ id, target, pt }));
      add({ kind: 'lessonCompleted', ...sent, ...event }, done && { ...done, words });
      const xpAwarded = done && 'xp' in done.entry ? done.entry.xp : 0;
      return { xpAwarded, totalXp: totals(ledger()).xp };
    },

    completedLessonIds: (course?: CourseId) => [
      ...new Set(
        ledger().flatMap((e) =>
          e.kind === 'lesson' && (course === undefined || e.course === course) ? [e.lessonId] : [],
        ),
      ),
    ],
    xp: () => totals(ledger()).xp,
    ledger: (): readonly LedgerEntry[] => ledger(),

    setWeeklyGoal: (course: CourseId, days: number) => put(goalPrefix + course, String(days)),

    /** O mesmo resumo que o servidor faz para a conta, a partir do livro deste aparelho. */
    summary(detail: CourseDetail): ProgressSummary {
      const all = ledger();
      const course = detail.course.id;
      flush();
      const goal = Number(get(goalPrefix + course)) || defaultWeeklyGoal;
      const own = all.filter((entry) => 'course' in entry && entry.course === course);
      const completed = [...new Set(own.flatMap((e) => (e.kind === 'lesson' ? [e.lessonId] : [])))];
      const current =
        detail.units.find((unit) => unit.lessons.some((l) => !completed.includes(l.id))) ??
        detail.units.at(-1);
      const days = studyDays(all);
      const today = localDay(now().toISOString(), timeZone());
      const week = weekProgress(days, today, goal).days;
      const { xp, seeds, stage } = fluiState(all, undefined, uiLocale());
      return {
        xp,
        seeds,
        stage,
        studyDays: days.length,
        daysThisWeek: week,
        courses: [
          {
            course,
            level: current?.level ?? 'pre-a1',
            xp: totals(own).xp,
            studyDays: days.length,
            weeklyGoal: goal,
            daysThisWeek: week,
            completedLessonIds: completed,
            nextAchievements: nextAchievements(all, uiLocale()),
          },
        ],
      };
    },

    words: (course: CourseId) => state().words.filter((word) => word.course === course),
    reviewQueue(course: CourseId) {
      const { ledger: all, words } = state();
      const today = localDay(now().toISOString(), timeZone());
      const own = words.filter((word) => word.course === course);
      const doneToday = all.filter(
        (e) => e.kind === 'review' && e.course === course && e.day === today,
      ).length;
      return dailyQueue(own, today, doneToday).map(({ itemId, dueOn }) => {
        const { target, pt } = own.find((word) => word.itemId === itemId)!;
        return { itemId, vocabularyId: itemId, target, pt, dueOn };
      });
    },

    /** Como no servidor: uma resposta por item e por dia rende; antes do vencimento, não anda. */
    answerReview(request: ReviewRequest): AnswerResponse {
      const { ledger: all, words } = state();
      const word = words.find((item) => item.itemId === request.itemId);
      if (!word) throw new Refused('NOT_FOUND');
      const { eventId, occurredAt, itemId } = request;
      const { result } = gradeText(request.text, [word.target]);
      const day = localDay(occurredAt, timeZone());
      const studied = all.find((e) => e.kind === 'review' && e.itemId === itemId && e.day === day);
      let xpAwarded = studied?.eventId === eventId && 'xp' in studied ? studied.xp : 0;
      // Reenvio: o registro já existe e não é regravado, mesmo que o evento já tenha saído.
      if (get(eventPrefix + eventId) === null) {
        const done = studied
          ? undefined
          : study(all, { kind: 'review', eventId, occurredAt, itemId, course: word.course }, []);
        add({ kind: 'review', ...request }, done && { ...done, correct: result !== 'incorrect' });
        if (done && 'xp' in done.entry) xpAwarded = done.entry.xp;
      }
      return { eventId, result, xpAwarded };
    },

    completeStory(event: {
      eventId: string;
      course: CourseId;
      storyId: string;
      occurredAt: string;
    }) {
      flush();
      if (get(eventPrefix + event.eventId) !== null) return;
      add({ kind: 'story', ...event }, study(ledger(), { kind: 'story', ...event }, []));
    },

    buy: (itemId: string) => command({ kind: 'buy', ...stamp(), itemId }),
    feed: (itemId: string) => command({ kind: 'feed', ...stamp(), itemId }),
    wear: (category: ShopCategory, itemId: string | null) =>
      command({ kind: 'wear', ...stamp(), category, itemId }),
    rename: (name: string) => command({ kind: 'name', ...stamp(), name }),

    /** Quantos eventos deste aparelho esperam o envio (tarefa 030). */
    unsent: () => events().length,

    /**
     * Zera o que já subiu, mantendo o curso escolhido. Evento sem resposta do servidor fica,
     * inclusive o que outra aba acabou de gravar.
     */
    forget() {
      for (const key of keys(eventPrefix)) {
        const record = parseRecord(get(key));
        if (record && !record.event) put(key, null);
      }
      for (const key of [...guestSessionKeys(), ...keys(goalPrefix)]) put(key, null);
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
