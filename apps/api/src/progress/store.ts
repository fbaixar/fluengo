// Guarda o progresso. As regras (XP, preços, limites, recusas) são todas de `@fluengo/learning`.
//
// Todo pedido que grava trava a linha do usuário: os da mesma pessoa entram em fila, e o livro
// lido depois da trava já tem o que o anterior gravou.
import { createHash } from 'node:crypto';
import {
  visitHeader,
  type CourseId,
  type LearnerLocale,
  type LedgerEntry,
  type Lesson,
  type Level,
  type SyncEvent,
  type Vocabulary,
} from '@fluengo/contracts';
import {
  buy,
  dailyQueue,
  feed,
  fluiState,
  guestLessonIds,
  gradeStep,
  gradeText,
  learningConfig,
  localDay,
  newCard,
  nextAchievements,
  parseFluiName,
  recordHelp,
  recordStudy,
  rename,
  reviewCard,
  shopCatalog,
  shopCatalogFor,
  studyDays,
  studyStreak,
  totals,
  wear,
  weekProgress,
  type CommandResult,
  type Refusal,
  type ReviewCard,
  type StudyContext,
  type StudyEvent,
} from '@fluengo/learning';
import { and, asc, eq } from 'drizzle-orm';
import type { Catalog } from '../catalog.ts';
import { enterWeek } from '../community/week.ts';
import type { Orm } from '../db/client.ts';
import {
  claimedVisits,
  devices,
  events,
  lessonVersions,
  reviewCards,
  studyProfiles,
  users,
  weeklyGoals,
  type Receipt,
} from '../db/schema.ts';
import { HttpError } from '../errors.ts';
import { defaultTimeZone, parseTimeZone, zoneFor, type StudiedDay } from './zone.ts';

/**
 * Quanto do passado vale. O que veio de antes conta na borda da janela, e o que veio do futuro
 * conta agora: o relógio do aparelho nunca abre mais dias do que isso, e ninguém perde a lição.
 */
export const pastDays = 30;
const defaultWeeklyGoal = 3;

const refusals = {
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
} as const satisfies Record<Refusal, string>;

export interface Outcome {
  status: 'applied' | 'duplicate';
  receipt: Receipt;
  /** Só quando o evento rendeu estudo agora: alimenta a estatística. */
  studied?: { course: CourseId; lesson: boolean };
}

/** De que visita o pedido diz ser o que ele grava. */
export interface Visit {
  id: string | undefined;
  guest: boolean;
}

interface Person {
  tx: Orm;
  userId: string;
  timeZone: string;
  ledger: LedgerEntry[];
  studied: StudiedDay[];
  seen: Map<string, { kind: string; receipt: Receipt }>;
  /** Quantos eventos o servidor recebeu desta pessoa nas últimas 24 horas. */
  recent: number;
  /** Quando existe, os eventos novos se juntam aqui para uma gravação só. */
  unsaved?: (typeof events.$inferInsert)[];
  /** Visitante gravando sem conta: só alcança o que é aberto a ele. */
  guest?: boolean;
  /** O que já passou para uma conta: só o identificador ficou no visitante. */
  claimed: number;
  /** Só na passagem do visitante: a hora em que o servidor recebeu o evento original. */
  recordedAt?: Date | null;
}

/** Na passagem, de quantos em quantos eventos o processo volta a atender os outros pedidos. */
const eventsPerTurn = 25;
const rowsPerInsert = 500;

/**
 * Teto de eventos novos por pessoa em 24 horas, contado pela hora do servidor. Cada pedido lê
 * tudo o que é da pessoa: sem teto, uma só encheria o banco e travaria a API. Um dia de estudo
 * muito longo fica abaixo da metade disto.
 */
export const eventsPerDay = 5000;
/**
 * Loja, comida, roupa e nome num lote: cada um refaz as contas do livro inteiro. O site e o app
 * mandam comando um a um, fora do lote; só quem chama a API na mão chega aqui.
 */
export const commandsPerBatch = 50;
/** Tudo o que um visitante guarda antes de criar a conta. As lições abertas, repetidas várias vezes, cabem com folga. */
export const guestEvents = 1000;
const isCommand = (event: SyncEvent) => ['buy', 'feed', 'wear', 'name'].includes(event.kind);

const chunks = <T>(rows: T[]) =>
  Array.from({ length: Math.ceil(rows.length / rowsPerInsert) }, (_, i) =>
    rows.slice(i * rowsPerInsert, (i + 1) * rowsPerInsert),
  );

const nothing: Receipt = { xpAwarded: 0 };

/**
 * O id da resposta vem do cliente e pode repetir o de um evento da pessoa. O da ajuda é derivado
 * dele, sempre o mesmo, para não disputar o lugar com lições e revisões.
 */
const helpEventId = (answerId: string) =>
  createHash('sha256')
    .update(`ajuda:${answerId.toLowerCase()}`)
    .digest('hex')
    .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-8$3-8$4-$5');

/** O que o catálogo publicado diz sobre cursos, unidades e vocabulário. */
function indexCatalog(catalog: Catalog) {
  const courses = catalog.allCourses().body.courses.map(({ id }) => catalog.course(id)!.body);
  const lessons = new Map<string, { course: CourseId; lesson: Lesson; version: string }>();
  const vocabulary = new Map<string, Vocabulary>();
  const units: StudyContext['units'][number][] = [];
  const levels = new Map<CourseId, { level: Level; lessons: string[] }[]>();
  const open = new Set(courses.flatMap((course) => guestLessonIds(course)));
  for (const { course, units: found } of courses) {
    levels.set(course.id, []);
    for (const unit of found) {
      const ids = unit.lessons.map((lesson) => lesson.id);
      units.push({ id: unit.id, course: course.id, lessons: ids });
      levels.get(course.id)!.push({ level: unit.level, lessons: ids });
      for (const id of ids) {
        const { lesson, version } = catalog.lesson(id)!.body;
        lessons.set(id, { course: course.id, lesson, version });
        for (const word of lesson.vocabulary) vocabulary.set(`${course.id}/${word.id}`, word);
      }
    }
  }
  return { lessons, vocabulary, units, levels, open };
}

/** Cursos escondidos por variável de ambiente só existem quando o catálogo os publica. */
function assertAvailable(catalog: Catalog, course: CourseId) {
  const hidden =
    course === 'en-it' ||
    course === 'es-it' ||
    course === 'pt-it' ||
    course === 'es-en' ||
    course === 'pt-en' ||
    course === 'it' ||
    course === 'it-es' ||
    course === 'it-en';
  if (hidden && !catalog.course(course)) throw new HttpError('NOT_FOUND');
}

export function createProgress(db: Orm, catalog: Catalog, now: () => Date) {
  const published = indexCatalog(catalog);

  function clamp(occurredAt: string) {
    const newest = now().getTime();
    const oldest = newest - pastDays * 24 * 60 * 60 * 1000;
    return new Date(Math.min(newest, Math.max(oldest, Date.parse(occurredAt)))).toISOString();
  }

  async function load(tx: Orm, userId: string): Promise<Person> {
    const [profile] = await tx.select().from(studyProfiles).where(eq(studyProfiles.userId, userId));
    const rows = await tx
      .select()
      .from(events)
      .where(eq(events.userId, userId))
      .orderBy(asc(events.seq));
    const person: Person = {
      tx,
      userId,
      timeZone: profile?.timeZone ?? defaultTimeZone,
      ledger: [],
      studied: [],
      seen: new Map(),
      recent: 0,
      claimed: 0,
    };
    const since = now().getTime() - 24 * 60 * 60 * 1000;
    for (const row of rows) {
      if (row.claimed) person.claimed++;
      if (row.recordedAt && row.recordedAt.getTime() > since) person.recent++;
      person.seen.set(row.eventId, { kind: row.kind, receipt: row.receipt ?? nothing });
      if (row.entry) remember(person, row.entry, row.timeZone);
    }
    return person;
  }

  /**
   * Recusa o pedido inteiro, sem gravar: o aparelho guarda os eventos e tenta depois. O que já
   * está gravado não ocupa lugar, e o reenvio dele é confirmado mesmo no teto.
   */
  function checkRoom(person: Person, sent: readonly (SyncEvent | undefined)[]) {
    const ids = new Set(sent.flatMap((event) => (event ? [event.eventId.toLowerCase()] : [])));
    const fresh = [...ids].filter((id) => !person.seen.has(id)).length;
    if (fresh > 0 && person.recent + fresh > eventsPerDay) {
      throw new HttpError('RATE_LIMITED', { retryAfter: 3600 });
    }
  }

  function remember(person: Person, entry: LedgerEntry, timeZone: string | null) {
    person.ledger.push(entry);
    if (timeZone) {
      person.studied.push({ at: Date.parse(entry.occurredAt), day: entry.day, timeZone });
    }
  }

  async function save(
    person: Person,
    eventId: string,
    kind: SyncEvent['kind'] | 'help',
    values: { entry?: LedgerEntry; receipt?: Receipt; timeZone?: string },
  ): Promise<Outcome> {
    const receipt = values.receipt ?? nothing;
    const recordedAt = person.recordedAt === undefined ? now() : person.recordedAt;
    const row = { userId: person.userId, eventId, kind, ...values, receipt, recordedAt };
    if (person.unsaved) person.unsaved.push(row);
    else await person.tx.insert(events).values(row);
    person.seen.set(eventId, { kind, receipt });
    if (values.entry) remember(person, values.entry, values.timeZone ?? null);
    return { status: 'applied', receipt };
  }

  /** Lança o estudo com o dia contado no fuso que não cria dia extra. */
  async function study(person: Person, event: StudyEvent, extra: Partial<Receipt> = {}) {
    const timeZone = zoneFor(event.occurredAt, person.timeZone, person.studied);
    const result = recordStudy(person.ledger, event, {
      timeZone,
      units: published.units,
      items: shopCatalog,
    });
    if (!result.ok) throw new HttpError('EVENT_CONFLICT');
    const entry = result.entry as Extract<LedgerEntry, { xp: number }>;
    const receipt = { ...extra, xpAwarded: entry.xp };
    const outcome = await save(person, event.eventId, outcomeKind(event), {
      entry,
      receipt,
      timeZone,
    });
    const studied = { course: event.course, lesson: event.kind === 'lesson' };
    return { ...outcome, day: entry.day, studied };
  }
  const outcomeKind = (event: StudyEvent) =>
    event.kind === 'lesson' ? 'lessonCompleted' : event.kind;

  /** A versão que a pessoa viu, se o servidor a conhece; senão a publicada, marcada como outra. */
  async function lessonSeen(tx: Orm, lessonId: string, version: string) {
    const current = published.lessons.get(lessonId);
    if (current?.version === version) return { ...current, known: true };
    const stored = await tx
      .select()
      .from(lessonVersions)
      .where(eq(lessonVersions.lessonId, lessonId));
    const exact = stored.find((row) => row.version === version);
    if (exact) return { course: exact.course, lesson: exact.body, known: true };
    const other = current ?? (stored[0] && { course: stored[0].course, lesson: stored[0].body });
    if (!other) throw new HttpError('NOT_FOUND');
    return { ...other, known: false };
  }

  async function answer(person: Person, event: Extract<SyncEvent, { kind: 'answer' }>) {
    const seen = await lessonSeen(person.tx, event.lessonId, event.lessonVersion);
    const { lesson, course, known } = seen;
    if (!known) throw new HttpError('LESSON_CHANGED');
    const step = lesson.steps.find((item) => item.id === event.stepId);
    if (!step) throw new HttpError('NOT_FOUND');
    let result;
    try {
      result = gradeStep(step, event.answer, course);
    } catch {
      throw new HttpError('VALIDATION_FAILED', { fields: ['answer'] });
    }
    // O que foi digitado ou falado não é guardado: só o resultado.
    const receipt = { xpAwarded: 0, result, lessonId: lesson.id, stepId: step.id };
    return save(person, event.eventId, 'answer', { receipt });
  }

  // Concluir não depende do conteúdo: versão antiga ou desconhecida nunca tira o XP de ninguém.
  async function completeLesson(
    person: Person,
    event: Extract<SyncEvent, { kind: 'lessonCompleted' }>,
  ) {
    const { lesson, course } = await lessonSeen(person.tx, event.lessonId, event.lessonVersion);
    const { eventId, occurredAt, lessonId } = event;
    const outcome = await study(person, {
      kind: 'lesson',
      eventId,
      occurredAt,
      course,
      lessonId,
    });
    const cards = lesson.vocabulary.map((word) => ({
      userId: person.userId,
      course,
      ...newCard(word.id, outcome.day),
    }));
    if (cards.length > 0) await person.tx.insert(reviewCards).values(cards).onConflictDoNothing();
    return outcome;
  }

  async function review(person: Person, event: Extract<SyncEvent, { kind: 'review' }>) {
    const { eventId, occurredAt, itemId, text } = event;
    const mine = and(eq(reviewCards.userId, person.userId), eq(reviewCards.itemId, itemId));
    const [card] = await person.tx.select().from(reviewCards).where(mine);
    if (!card) throw new HttpError('NOT_FOUND');
    const word = published.vocabulary.get(`${card.course}/${itemId}`);
    if (!word) throw new HttpError('LESSON_CHANGED');
    const { result } = gradeText(text, [word.target]);
    const day = localDay(occurredAt, zoneFor(occurredAt, person.timeZone, person.studied));
    const repeated = person.ledger.some(
      (e) =>
        e.kind === 'review' && e.itemId === itemId && e.course === card.course && e.day === day,
    );
    // Uma resposta por item e por dia vale; as outras só recebem a correção.
    if (repeated) {
      return save(person, eventId, 'review', { receipt: { xpAwarded: 0, result, itemId } });
    }
    const studyEvent = {
      kind: 'review',
      eventId,
      occurredAt,
      course: card.course,
      itemId,
    } as const;
    const outcome = await study(person, studyEvent, { result, itemId });
    // Antes do vencimento a agenda não anda.
    if (day >= card.dueOn) {
      const { box, dueOn, lastReviewedOn } = reviewCard(card, result !== 'incorrect', day);
      await person.tx
        .update(reviewCards)
        .set({ box, dueOn, lastReviewedOn })
        .where(and(mine, eq(reviewCards.course, card.course)));
    }
    return outcome;
  }

  async function command(
    person: Person,
    eventId: string,
    kind: SyncEvent['kind'],
    r: CommandResult,
  ) {
    if (!r.ok) throw new HttpError(refusals[r.reason]);
    return save(person, eventId, kind, { entry: r.ledger.at(-1)! });
  }

  /** Sem conta: as primeiras lições de cada curso, e o filhote que elas alimentam. */
  function checkGuest(person: Person, event: SyncEvent) {
    const allowed =
      event.kind === 'answer' || event.kind === 'lessonCompleted'
        ? published.open.has(event.lessonId)
        : isCommand(event);
    const kept = person.seen.size - person.claimed;
    if (!allowed || kept >= guestEvents) throw new HttpError('ACCOUNT_REQUIRED');
  }

  /** `keepName` é o visitante subindo para uma conta que já deu nome ao filhote. */
  async function apply(person: Person, raw: SyncEvent, keepName: boolean): Promise<Outcome> {
    const event = { ...raw, occurredAt: clamp(raw.occurredAt) };
    const eventId = (event.eventId = event.eventId.toLowerCase());
    const before = person.seen.get(eventId);
    if (before) {
      if (before.kind !== event.kind) throw new HttpError('EVENT_CONFLICT');
      return { status: 'duplicate', receipt: before.receipt };
    }
    if (person.guest) checkGuest(person, event);
    const request = { eventId, occurredAt: event.occurredAt };
    switch (event.kind) {
      case 'answer':
        return answer(person, event);
      case 'lessonCompleted':
        return completeLesson(person, event);
      case 'review':
        return review(person, event);
      case 'story': {
        const { course, storyId } = event;
        if (!catalog.story(course, storyId)) throw new HttpError('NOT_FOUND');
        return study(person, { ...request, kind: 'story', course, storyId });
      }
      case 'buy':
      case 'feed': {
        const run = event.kind === 'buy' ? buy : feed;
        const result = run(person.ledger, { ...request, itemId: event.itemId });
        return command(person, eventId, event.kind, result);
      }
      case 'wear': {
        const { category, itemId } = event;
        // Tirar o que não está vestido não muda nada, e por isso não é guardado.
        if (itemId === null && !fluiState(person.ledger).wearing[category]) {
          return { status: 'applied', receipt: nothing };
        }
        const result = wear(person.ledger, { ...request, category, itemId });
        return command(person, eventId, 'wear', result);
      }
      case 'name': {
        if (keepName) {
          await save(person, eventId, 'name', {});
          return { status: 'duplicate', receipt: nothing };
        }
        const parsed = parseFluiName(event.name);
        const result = rename(person.ledger, { ...request, name: event.name });
        if (!result.ok && result.reason === 'name' && !parsed.ok) {
          throw new HttpError('NAME_REFUSED', { reason: parsed.reason });
        }
        return command(person, eventId, 'name', result);
      }
    }
  }

  /** Um evento do visitante refeito na conta, com as mesmas regras de `@fluengo/learning`. */
  async function replay(person: Person, row: typeof events.$inferSelect, keepName: boolean) {
    const { eventId, entry, receipt } = row;
    const kind = row.kind as SyncEvent['kind'];
    const own = {
      ...person,
      timeZone: row.timeZone ?? person.timeZone,
      recordedAt: row.recordedAt,
    };
    // Respostas e eventos sem efeito só precisam continuar reconhecidos no reenvio.
    if (!entry) return save(own, eventId, kind, { receipt: receipt ?? nothing });
    const base = { eventId, occurredAt: entry.occurredAt };
    switch (entry.kind) {
      case 'lesson': {
        const { course, lessonId } = entry;
        return study(own, { ...base, kind: 'lesson', course, lessonId });
      }
      case 'story': {
        const { course, storyId } = entry;
        return study(own, { ...base, kind: 'story', course, storyId });
      }
      case 'review': {
        const { course, itemId } = entry;
        const extra = { ...(receipt?.result && { result: receipt.result }), itemId };
        const day = localDay(
          base.occurredAt,
          zoneFor(base.occurredAt, own.timeZone, person.studied),
        );
        const repeated = person.ledger.some(
          (e) => e.kind === 'review' && e.itemId === itemId && e.course === course && e.day === day,
        );
        if (repeated) {
          return save(own, eventId, kind, { receipt: { xpAwarded: 0, ...extra } });
        }
        return study(own, { ...base, kind: 'review', course, itemId }, extra);
      }
      // Visitante não responde dúvida.
      case 'help':
        return save(own, eventId, 'help', {});
      default: {
        const result =
          entry.kind === 'name'
            ? keepName
              ? undefined
              : rename(person.ledger, { ...base, name: entry.name })
            : entry.kind === 'wear'
              ? wear(person.ledger, { ...base, category: entry.category, itemId: entry.itemId })
              : (entry.kind === 'buy' ? buy : feed)(person.ledger, {
                  ...base,
                  itemId: entry.itemId,
                });
        // Recusado na conta (saldo, item que ela já tem): fica registrado, sem efeito.
        return save(own, eventId, kind, result?.ok ? { entry: result.ledger.at(-1)! } : {});
      }
    }
  }

  /**
   * Passa o progresso do visitante para a conta, na transação da entrada. No visitante sobram só
   * os identificadores, para um reenvio não devolver progresso nem levá-lo a outra conta.
   */
  async function adopt(tx: Orm, guestId: string, userId: string) {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, guestId)).for('update');
    const pending = and(eq(events.userId, guestId), eq(events.claimed, false));
    const rows = await tx.select().from(events).where(pending).orderBy(asc(events.seq));
    const [zone] = await tx.select().from(studyProfiles).where(eq(studyProfiles.userId, guestId));
    if (zone)
      await tx
        .insert(studyProfiles)
        .values({ ...zone, userId })
        .onConflictDoNothing();
    const person = await load(tx, userId);
    const keepName = fluiState(person.ledger).name !== null;
    person.unsaved = [];
    for (const [index, row] of rows.entries()) {
      if (index % eventsPerTurn === 0) await new Promise(setImmediate);
      if (!person.seen.has(row.eventId)) await replay(person, row, keepName);
    }
    for (const batch of chunks(person.unsaved)) await tx.insert(events).values(batch);
    for (const table of [reviewCards, weeklyGoals] as const) {
      const found = await tx.select().from(table).where(eq(table.userId, guestId));
      for (const batch of chunks(found.map((row) => ({ ...row, userId })))) {
        await tx.insert(table).values(batch).onConflictDoNothing();
      }
    }
    await tx
      .update(events)
      .set({ entry: null, receipt: nothing, timeZone: null, claimed: true })
      .where(pending);
    for (const table of [reviewCards, weeklyGoals, studyProfiles] as const) {
      await tx.delete(table).where(eq(table.userId, guestId));
    }
  }

  async function setTimeZone(tx: Orm, userId: string, value: string) {
    const timeZone = parseTimeZone(value);
    if (!timeZone) throw new HttpError('VALIDATION_FAILED', { fields: ['timeZone'] });
    await tx
      .insert(studyProfiles)
      .values({ userId, timeZone })
      .onConflictDoUpdate({ target: studyProfiles.userId, set: { timeZone } });
  }

  /**
   * Visitante só grava na visita em curso. Conta aceita a visita que passou para ela ou que não
   * passou para ninguém, e recusa a de outra: o horário do aparelho não entra nesta conta.
   */
  async function checkVisit(tx: Orm, userId: string, { id, guest }: Visit) {
    if (guest) {
      if (!id) throw new HttpError('VALIDATION_FAILED', { fields: [visitHeader] });
      const [device] = await tx
        .select({ visit: devices.visitId })
        .from(devices)
        .where(eq(devices.guestId, userId));
      if (device?.visit !== id) throw new HttpError('ACCOUNT_CHANGED');
    } else if (id) {
      const [claimed] = await tx
        .select({ userId: claimedVisits.userId })
        .from(claimedVisits)
        .where(eq(claimedVisits.visitId, id));
      if (claimed && claimed.userId !== userId) throw new HttpError('ACCOUNT_CHANGED');
    }
  }

  function locked<T>(userId: string, visit: Visit, work: (tx: Orm) => Promise<T>) {
    return db.transaction(async (tx) => {
      await enterWeek(tx);
      const found = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('update');
      // A conta foi excluída enquanto o pedido esperava.
      if (found.length === 0) throw new HttpError('UNAUTHENTICATED');
      // Depois da trava: uma entrada em curso já terminou, e a visita nova está à vista.
      await checkVisit(tx, userId, visit);
      return work(tx);
    });
  }

  const goalsOf = (userId: string) =>
    db
      .select({ course: weeklyGoals.course, days: weeklyGoals.days })
      .from(weeklyGoals)
      .where(eq(weeklyGoals.userId, userId));

  const today = (person: Person) => {
    const instant = now().toISOString();
    return localDay(instant, zoneFor(instant, person.timeZone, person.studied));
  };

  function courseProgress(
    person: Person,
    course: CourseId,
    goal = defaultWeeklyGoal,
    locale: LearnerLocale = 'pt-BR',
  ) {
    const { ledger } = person;
    const own = ledger.filter((entry) => 'course' in entry && entry.course === course);
    const completed = new Set(own.flatMap((e) => (e.kind === 'lesson' ? [e.lessonId] : [])));
    const units = published.levels.get(course) ?? [];
    const current =
      units.find((unit) => unit.lessons.some((id) => !completed.has(id))) ?? units.at(-1);
    const days = studyDays(ledger);
    return {
      course,
      level: current?.level ?? ('pre-a1' as const),
      xp: totals(own).xp,
      studyDays: days.length,
      weeklyGoal: goal,
      daysThisWeek: weekProgress(days, today(person), goal).days,
      completedLessonIds: [...completed],
      nextAchievements: nextAchievements(ledger, locale),
    };
  }

  return {
    adopt,

    async recordVersions() {
      const rows = [...published.lessons].map(([lessonId, { course, lesson, version }]) => ({
        version,
        lessonId,
        course,
        body: lesson,
      }));
      if (rows.length > 0) await db.insert(lessonVersions).values(rows).onConflictDoNothing();
    },

    /** Um evento; a recusa vira o erro da resposta. */
    one(userId: string, visit: Visit, event: SyncEvent, locale: LearnerLocale = 'pt-BR') {
      return locked(userId, visit, async (tx) => {
        const person = { ...(await load(tx, userId)), guest: visit.guest };
        checkRoom(person, [event]);
        const outcome = await apply(person, event, false);
        return { ...outcome, flui: fluiState(person.ledger, learningConfig, locale) };
      });
    },

    /**
     * O lote inteiro numa transação, na ordem do horário (empate: a do envio). Cada recusa
     * acontece antes de gravar, então não desfaz os outros. Devolve na ordem do pedido.
     */
    batch(
      userId: string,
      visit: Visit,
      items: readonly (SyncEvent | undefined)[],
      options: { guest?: boolean | undefined; timeZone?: string | undefined },
    ) {
      return locked(userId, visit, async (tx) => {
        if (options.timeZone !== undefined) await setTimeZone(tx, userId, options.timeZone);
        const person = { ...(await load(tx, userId)), guest: visit.guest };
        checkRoom(person, items);
        const keepName = options.guest === true && fluiState(person.ledger).name !== null;
        const results: (Outcome | HttpError)[] = items.map(
          () => new HttpError('VALIDATION_FAILED'),
        );
        const ordered = items
          .flatMap((event, index) => (event ? [{ event, index }] : []))
          .sort((a, b) => Date.parse(a.event.occurredAt) - Date.parse(b.event.occurredAt));
        const commands = new Set<string>();
        for (const [position, { event, index }] of ordered.entries()) {
          // Um lote pesado não segura os pedidos das outras pessoas.
          if (isCommand(event) || position % eventsPerTurn === 0) await new Promise(setImmediate);
          try {
            const id = event.eventId.toLowerCase();
            if (isCommand(event) && !person.seen.has(id) && !commands.has(id)) {
              if (commands.size >= commandsPerBatch) throw new HttpError('RATE_LIMITED');
              commands.add(id);
            }
            results[index] = await apply(person, event, keepName);
          } catch (error) {
            if (!(error instanceof HttpError)) throw error;
            results[index] = error;
          }
        }
        return results;
      });
    },

    /**
     * XP de quem ajudou, na transação de quem marcou a resposta. Trava a linha de quem ajudou;
     * `samePersonThisWeek` são as ajudas já marcadas pela mesma pessoa na semana.
     */
    async help(
      tx: Orm,
      userId: string,
      event: { answerId: string; course: CourseId; samePersonThisWeek: number; at: Date },
    ) {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
      const person = await load(tx, userId);
      const { course, samePersonThisWeek, at } = event;
      const eventId = helpEventId(event.answerId);
      // Só quem calculou esse id de propósito, na própria conta, o ocupa antes: fica sem o XP.
      const taken = person.seen.get(eventId);
      if (taken && taken.kind !== 'help') return 0;
      // O instante é o da marca: cota, selo e ranking caem na mesma semana.
      person.recordedAt = at;
      const occurredAt = at.toISOString();
      const { entry, duplicate } = recordHelp(person.ledger, {
        eventId,
        occurredAt,
        course,
        samePersonThisWeek,
      });
      if (!duplicate) {
        await save(person, eventId, 'help', { entry, receipt: { xpAwarded: entry.xp } });
      }
      return entry.xp;
    },

    setTimeZone: (userId: string, visit: Visit, timeZone: string) =>
      locked(userId, visit, (tx) => setTimeZone(tx, userId, timeZone)),

    setWeeklyGoal(userId: string, visit: Visit, course: CourseId, days: number) {
      assertAvailable(catalog, course);
      return locked(userId, visit, async (tx) => {
        await tx
          .insert(weeklyGoals)
          .values({ userId, course, days })
          .onConflictDoUpdate({ target: [weeklyGoals.userId, weeklyGoals.course], set: { days } });
      });
    },

    async course(userId: string, course: CourseId, locale: LearnerLocale = 'pt-BR') {
      assertAvailable(catalog, course);
      const person = await load(db, userId);
      const goal = (await goalsOf(userId)).find((row) => row.course === course)?.days;
      return courseProgress(person, course, goal, locale);
    },

    async streak(userId: string, day: string, completed: boolean) {
      const days = studyDays((await load(db, userId)).ledger);
      if (completed) days.push(day);
      return studyStreak(days, day);
    },

    async summary(userId: string, locale: LearnerLocale = 'pt-BR') {
      const person = await load(db, userId);
      const goals = new Map((await goalsOf(userId)).map((row) => [row.course, row.days]));
      const days = studyDays(person.ledger);
      const { xp, seeds, stage } = fluiState(person.ledger);
      return {
        xp,
        seeds,
        stage,
        studyDays: days.length,
        daysThisWeek: weekProgress(days, today(person), defaultWeeklyGoal).days,
        courses: [...published.levels.keys()].map((course) =>
          courseProgress(person, course, goals.get(course), locale),
        ),
      };
    },

    async reviewQueue(userId: string, course: CourseId) {
      assertAvailable(catalog, course);
      const person = await load(db, userId);
      const day = today(person);
      const rows = await db
        .select()
        .from(reviewCards)
        .where(and(eq(reviewCards.userId, userId), eq(reviewCards.course, course)));
      // Palavra que saiu do conteúdo não ocupa lugar na fila.
      const cards: ReviewCard[] = rows.filter((card) =>
        published.vocabulary.has(`${course}/${card.itemId}`),
      );
      const doneToday = person.ledger.filter(
        (e) => e.kind === 'review' && e.course === course && e.day === day,
      ).length;
      return dailyQueue(cards, day, doneToday).map(({ itemId, dueOn }) => {
        const { id, target, pt } = published.vocabulary.get(`${course}/${itemId}`)!;
        return { itemId, vocabularyId: id, target, pt, dueOn };
      });
    },

    async flui(userId: string, locale: LearnerLocale = 'pt-BR') {
      return fluiState((await load(db, userId)).ledger, learningConfig, locale);
    },

    async shop(userId: string, locale: LearnerLocale = 'pt-BR') {
      const { ledger } = await load(db, userId);
      const { seeds, owned } = fluiState(ledger);
      const occurredAt = now().toISOString();
      const items = shopCatalogFor(locale).map((item) => {
        // Ensaio da compra: o motivo é o mesmo que a compra daria, e nada é gravado.
        const trial = buy(ledger, { eventId: 'ensaio', occurredAt, itemId: item.id });
        return {
          item,
          cost: item.price ? learningConfig.prices[item.price] : null,
          owned: owned.includes(item.id),
          blocked: trial.ok ? null : refusals[trial.reason],
        };
      });
      return { seeds, items };
    },

    /** Tudo o que se guarda sobre o estudo da pessoa. */
    async export(userId: string) {
      const rows = await db
        .select()
        .from(events)
        .where(eq(events.userId, userId))
        .orderBy(asc(events.seq));
      const [profile] = await db
        .select()
        .from(studyProfiles)
        .where(eq(studyProfiles.userId, userId));
      const cards = await db.select().from(reviewCards).where(eq(reviewCards.userId, userId));
      return {
        events: rows.map((row) => ({
          eventId: row.eventId,
          kind: row.kind,
          ...(row.entry ?? row.receipt),
          ...(row.receipt?.result && { result: row.receipt.result }),
        })),
        studyDays: studyDays(rows.flatMap((row) => row.entry ?? [])),
        weeklyGoals: await goalsOf(userId),
        reviewCards: cards.map(({ course, itemId, box, dueOn, lastReviewedOn }) => ({
          course,
          itemId,
          box,
          dueOn,
          lastReviewedOn,
        })),
        timeZone: profile?.timeZone ?? defaultTimeZone,
      };
    },
  };
}

export type Progress = ReturnType<typeof createProgress>;
