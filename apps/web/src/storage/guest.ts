// Tudo o que o visitante faz fica neste módulo, no próprio aparelho. Os eventos já estão no
// formato de POST /progress/sync, para subirem quando houver conta.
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
  shopCatalog,
  studyDays,
  totals,
  wear,
  weekProgress,
  type CommandResult,
  type ReviewCard,
  type StudyContext,
  type StudyEvent,
} from '@fluengo/learning';

const key = 'fluengo.guest.v1';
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
interface Data {
  course?: CourseId;
  sessions: Record<string, unknown>;
  events: SyncEvent[];
  ledger: LedgerEntry[];
  words: StudiedWord[];
  /** Meta semanal de cada curso. Só neste aparelho: o envio não tem evento para ela. */
  goals: Partial<Record<CourseId, number>>;
}

const empty = (): Data => ({
  sessions: {},
  events: [],
  ledger: [],
  words: [],
  goals: {},
});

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

const isWord = (w: unknown): w is StudiedWord => {
  const word = w as Partial<StudiedWord> | null;
  return (
    !!word &&
    courseIdSchema.safeParse(word.course).success &&
    [word.itemId, word.target, word.pt, word.dueOn].every((v) => typeof v === 'string') &&
    typeof word.box === 'number'
  );
};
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
      words: Array.isArray(saved.words) ? saved.words.filter(isWord) : [],
      goals: { ...(saved.goals as Data['goals'] | undefined) },
    };
  } catch {
    return empty();
  }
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
  /** Mudanças que ainda não chegaram ao aparelho, na ordem em que foram feitas. */
  let pending: ((data: Data) => void)[] = [];
  /** Último conteúdo lido ou gravado: é o que se mostra enquanto a leitura falha. */
  let known: string | null = null;

  /**
   * Lê o aparelho, aplica o pendente por cima e tenta gravar. Sem conseguir ler, não grava:
   * escrever sobre um conteúdo desconhecido apagaria o histórico.
   */
  function sync(): { data: Data; saved: boolean } {
    let readable = true;
    try {
      known = storage!.getItem(key);
    } catch {
      readable = false;
    }
    const data = parse(known);
    for (const change of pending) change(data);
    if (readable && pending.length > 0) {
      try {
        const next = JSON.stringify(data);
        storage!.setItem(key, next);
        known = next;
        pending = [];
      } catch {
        // Fica pendente para a próxima leitura ou gravação.
      }
    }
    return { data, saved: readable && pending.length === 0 };
  }

  const read = () => sync().data;

  /** `change` pode ser reaplicada sobre dados mais novos: nada de id ou hora gerados dentro dela. */
  function write(change: (data: Data) => void) {
    pending.push(change);
    sync();
  }

  const add = (data: Data, event: SyncEvent) => {
    if (data.events.some((item) => item.eventId === event.eventId)) return;
    data.events.push(syncEventSchema.parse(event));
  };

  /** Lança a atividade no livro com as regras de `learning` e devolve o XP que ela rendeu. */
  function study(data: Data, event: StudyEvent, units: StudyContext['units']) {
    const result = recordStudy(data.ledger, event, {
      timeZone: timeZone(),
      units,
      items: shopCatalog,
    });
    if (!result.ok) return 0;
    data.ledger = result.ledger;
    return 'xp' in result.entry ? result.entry.xp : 0;
  }

  /**
   * Compra, comida, roupa e nome: só vira evento o que as regras aceitam, e só vale se o aparelho
   * gravar. Sem isso a tela diria "salvo" para algo que some ao fechar a página.
   */
  function command(
    event: Extract<SyncEvent, { kind: 'buy' | 'feed' | 'wear' | 'name' }>,
    run: (ledger: LedgerEntry[]) => CommandResult,
  ) {
    let refused: string | undefined;
    const change = (data: Data) => {
      const result = run(data.ledger);
      if (!result.ok) refused = refusalCodes[result.reason];
      else if (!result.duplicate) {
        add(data, event);
        data.ledger = result.ledger;
      }
    };
    write(change);
    if (refused) throw new Refused(refused);
    if (pending.includes(change)) {
      pending = pending.filter((item) => item !== change);
      throw new Refused('NOT_SAVED');
    }
  }
  const stamp = () => ({ eventId: uuid(), occurredAt: now().toISOString() });

  return {
    /** `false` quando o progresso só existe enquanto a página estiver aberta. */
    saved: () => sync().saved,
    course: () => read().course,
    setCourse: (course: CourseId) => write((data) => void (data.course = course)),

    session: (lessonId: string): unknown => read().sessions[lessonId],
    saveSession: (session: LessonSession) =>
      write((data) => void (data.sessions[session.lessonId] = session)),
    clearSession: (lessonId: string) => write((data) => void delete data.sessions[lessonId]),

    recordAnswer(event: LessonEvent & { stepId: string; answer: Answer }) {
      const recorded: SyncEvent = { kind: 'answer', ...stamp(), ...event };
      write((data) => add(data, recorded));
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
      let xpAwarded = 0;
      let totalXp = 0;
      const sent = stamp();
      write((data) => {
        add(data, { kind: 'lessonCompleted', ...sent, ...event });
        xpAwarded = study(
          data,
          { kind: 'lesson', ...sent, course, lessonId: event.lessonId },
          units,
        );
        totalXp = totals(data.ledger).xp;
        const day = localDay(sent.occurredAt, timeZone());
        for (const { id, target, pt } of vocabulary) {
          if (data.words.some((w) => w.course === course && w.itemId === id)) continue;
          data.words.push({ ...newCard(id, day), course, target, pt });
        }
      });
      return { xpAwarded, totalXp };
    },

    completedLessonIds: () => [
      ...new Set(read().ledger.flatMap((e) => (e.kind === 'lesson' ? [e.lessonId] : []))),
    ],
    xp: () => totals(read().ledger).xp,
    ledger: (): readonly LedgerEntry[] => read().ledger,

    setWeeklyGoal: (course: CourseId, days: number) =>
      write((data) => void (data.goals[course] = days)),

    /** O mesmo resumo que o servidor faz para a conta, a partir do livro deste aparelho. */
    summary(detail: CourseDetail): ProgressSummary {
      const { ledger, goals } = read();
      const course = detail.course.id;
      const goal = goals[course] ?? defaultWeeklyGoal;
      const own = ledger.filter((entry) => 'course' in entry && entry.course === course);
      const completed = [...new Set(own.flatMap((e) => (e.kind === 'lesson' ? [e.lessonId] : [])))];
      const current =
        detail.units.find((unit) => unit.lessons.some((l) => !completed.includes(l.id))) ??
        detail.units.at(-1);
      const days = studyDays(ledger);
      const today = localDay(now().toISOString(), timeZone());
      const week = weekProgress(days, today, goal).days;
      const { xp, seeds, stage } = fluiState(ledger);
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
            nextAchievements: nextAchievements(ledger),
          },
        ],
      };
    },

    words: (course: CourseId) => read().words.filter((word) => word.course === course),
    reviewQueue(course: CourseId) {
      const { ledger } = read();
      const today = localDay(now().toISOString(), timeZone());
      const words = read().words.filter((word) => word.course === course);
      const doneToday = ledger.filter(
        (e) => e.kind === 'review' && e.course === course && e.day === today,
      ).length;
      return dailyQueue(words, today, doneToday).map(({ itemId, dueOn }) => {
        const { target, pt } = words.find((word) => word.itemId === itemId)!;
        return { itemId, vocabularyId: itemId, target, pt, dueOn };
      });
    },

    /** Como no servidor: uma resposta por item e por dia rende; antes do vencimento, não anda. */
    answerReview(request: ReviewRequest): AnswerResponse {
      let response: AnswerResponse | undefined;
      write((data) => {
        const word = data.words.find((item) => item.itemId === request.itemId);
        if (!word) return;
        const { result } = gradeText(request.text, [word.target]);
        const day = localDay(request.occurredAt, timeZone());
        const studied = data.ledger.find(
          (e) => e.kind === 'review' && e.itemId === word.itemId && e.day === day,
        );
        const sent = data.events.some((e) => e.eventId === request.eventId);
        if (!sent) add(data, { kind: 'review', ...request });
        let xpAwarded = 0;
        if (studied) {
          if (studied.eventId === request.eventId && 'xp' in studied) xpAwarded = studied.xp;
        } else {
          const { eventId, occurredAt, itemId } = request;
          xpAwarded = study(
            data,
            { kind: 'review', eventId, occurredAt, itemId, course: word.course },
            [],
          );
          if (day >= word.dueOn) Object.assign(word, reviewCard(word, result !== 'incorrect', day));
        }
        response = { eventId: request.eventId, result, xpAwarded };
      });
      if (!response) throw new Refused('NOT_FOUND');
      return response;
    },

    completeStory(event: {
      eventId: string;
      course: CourseId;
      storyId: string;
      occurredAt: string;
    }) {
      write((data) => {
        if (data.events.some((e) => e.eventId === event.eventId)) return;
        add(data, { kind: 'story', ...event });
        study(data, { kind: 'story', ...event }, []);
      });
    },

    buy(itemId: string) {
      const request = { ...stamp(), itemId };
      command({ kind: 'buy', ...request }, (ledger) => buy(ledger, request));
    },
    feed(itemId: string) {
      const request = { ...stamp(), itemId };
      command({ kind: 'feed', ...request }, (ledger) => feed(ledger, request));
    },
    wear(category: ShopCategory, itemId: string | null) {
      const request = { ...stamp(), category, itemId };
      command({ kind: 'wear', ...request }, (ledger) => wear(ledger, request));
    },
    rename(name: string) {
      const request = { ...stamp(), name };
      command({ kind: 'name', ...request }, (ledger) => rename(ledger, request));
    },

    /** Quantos eventos deste aparelho esperam o envio (tarefa 030). */
    unsent: () => read().events.length,

    /** Zera o progresso do visitante, mantendo o curso escolhido. */
    forget: () =>
      write((data) => {
        const { course } = data;
        Object.assign(data, empty(), course && { course });
      }),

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
