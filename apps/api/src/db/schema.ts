// O painel entra depois, com suas próprias tabelas e migrações.
import type {
  BadgeKind,
  CommunityLanguage,
  CourseId,
  DevicePlatform,
  ErrorReportKind,
  LearnerLocale,
  LedgerEntry,
  Lesson,
  Level,
  PostReportReason,
} from '@fluengo/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true }).notNull();

/** Sem e-mail e sem senha é o visitante de um aparelho (devices.guestId). */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    email: text('email').unique(),
    passwordHash: text('password_hash'),
    role: text('role', { enum: ['user', 'admin'] })
      .notNull()
      .default('user'),
    createdAt: time('created_at').defaultNow(),
  },
  (table) => [
    check('users_credentials', sql`(${table.email} is null) = (${table.passwordHash} is null)`),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 do token; o token em si nunca é guardado. */
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: time('created_at').defaultNow(),
    expiresAt: time('expires_at'),
    /** O aparelho ligado à conta é o que tem sessão válida aqui. */
    deviceId: uuid('device_id').references(() => devices.id, { onDelete: 'set null' }),
  },
  (table) => [
    index('sessions_user_id').on(table.userId),
    index('sessions_device_id').on(table.deviceId),
  ],
);

/** Um código por pedido; o `requestId` só existe aqui como hash. */
export const verificationCodes = pgTable(
  'verification_codes',
  {
    requestHash: text('request_hash').primaryKey(),
    emailHash: text('email_hash').notNull(),
    purpose: text('purpose', { enum: ['registration', 'password-reset'] }).notNull(),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: time('expires_at'),
  },
  (table) => [index('verification_codes_email').on(table.emailHash, table.purpose)],
);

/** Aparelhos que já entraram na conta. Só o hash; não autentica nada. */
export const knownDevices = pgTable(
  'known_devices',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: time('expires_at'),
  },
  (table) => [index('known_devices_user_id').on(table.userId)],
);

export const rateLimits = pgTable('rate_limits', {
  /** `escopo:ip|account:hash`, sem IP nem e-mail em claro. */
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  resetAt: time('reset_at'),
});

const owner = () =>
  uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

/** O que a resposta de um evento devolveu, para o reenvio devolver igual. */
export interface Receipt {
  xpAwarded: number;
  result?: 'correct' | 'accent' | 'incorrect' | 'skipped';
  lessonId?: string;
  stepId?: string;
  itemId?: string;
}

/**
 * Todo evento aceito, uma vez por pessoa. As linhas com `entry` são o livro de lançamentos, a
 * fonte da verdade de XP, sementes, posses, nome, carinho e dias de estudo; as demais (respostas)
 * só existem para o reenvio. Não há resumo guardado.
 */
export const events = pgTable(
  'events',
  {
    userId: owner(),
    eventId: uuid('event_id').notNull(),
    seq: integer('seq').generatedAlwaysAsIdentity(),
    kind: text('kind').notNull(),
    /** Fuso em que o dia de estudo foi contado. */
    timeZone: text('time_zone'),
    entry: jsonb('entry').$type<LedgerEntry>(),
    receipt: jsonb('receipt').$type<Receipt>(),
    /** Evento de visitante que já passou para uma conta: só resta o identificador. */
    claimed: boolean('claimed').notNull().default(false),
    /**
     * Quando o servidor recebeu: é o que vale para a semana do ranking, porque a hora do aparelho
     * pode estar errada. Vazio no que veio antes do ranking existir.
     */
    recordedAt: timestamp('recorded_at', { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.eventId] }),
    index('events_user_seq').on(table.userId, table.seq),
    index('events_recorded_at').on(table.recordedAt),
  ],
);

export const reviewCards = pgTable(
  'review_cards',
  {
    userId: owner(),
    course: text('course').$type<CourseId>().notNull(),
    itemId: text('item_id').notNull(),
    box: integer('box').notNull(),
    /** Datas locais `AAAA-MM-DD`, como em `@fluengo/learning`. */
    dueOn: text('due_on').notNull(),
    lastReviewedOn: text('last_reviewed_on'),
  },
  (table) => [primaryKey({ columns: [table.userId, table.course, table.itemId] })],
);

export const studyProfiles = pgTable('study_profiles', {
  userId: owner().primaryKey(),
  timeZone: text('time_zone').notNull(),
});

export const weeklyGoals = pgTable(
  'weekly_goals',
  {
    userId: owner(),
    course: text('course').$type<CourseId>().notNull(),
    days: integer('days').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.course] })],
);

/** Lições já servidas, para corrigir o que foi estudado numa versão anterior. Sem dado pessoal. */
export const lessonVersions = pgTable('lesson_versions', {
  version: text('version').primaryKey(),
  lessonId: text('lesson_id').notNull(),
  course: text('course').$type<CourseId>().notNull(),
  body: jsonb('body').$type<Lesson>().notNull(),
});

/** Uma pergunta respondida: o bastante para recalcular o teste e repetir a resposta no reenvio. */
export interface PlacementStep {
  questionId: string;
  /** O que a pessoa respondeu: a alternativa ou "não sei". */
  optionId?: string;
  dontKnow?: true;
  /** Só do servidor: não sai em resposta nenhuma nem na exportação. */
  correct: boolean;
  /** A pergunta enviada em seguida; `null` quando o teste terminou. */
  nextId: string | null;
  /** Só no último passo: o resultado, que vale mesmo se o banco mudar depois. */
  result?: { level: Level; suggestedLessonId: string };
}

/**
 * O estado do teste de nível fica aqui, nunca no cliente. A de visitante vence em um dia; a de
 * conta dura mais, só a última por curso, para o reteste evitar as mesmas perguntas.
 */
export const placementAttempts = pgTable(
  'placement_attempts',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    course: text('course').$type<CourseId>().notNull(),
    /** Hash do banco: se ele mudar, a tentativa não continua. */
    bankVersion: text('bank_version').notNull(),
    /** Perguntas da tentativa anterior que ficaram de fora desta. */
    excluded: jsonb('excluded').$type<string[]>().notNull(),
    answers: jsonb('answers').$type<PlacementStep[]>().notNull(),
    /** A pergunta que espera resposta; `null` quando o teste terminou. */
    pendingId: text('pending_id'),
    createdAt: time('created_at'),
    expiresAt: time('expires_at'),
  },
  (table) => [index('placement_attempts_user').on(table.userId, table.course)],
);

/** Um consentimento: desligado até a pessoa aceitar; guarda a última decisão. */
export const devices = pgTable('devices', {
  id: uuid('id').primaryKey(),
  /** SHA-256 do token; o token em si nunca é guardado. */
  tokenHash: text('token_hash').notNull().unique(),
  /** O usuário anônimo que guarda o progresso de visitante deste aparelho. */
  guestId: uuid('guest_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** A visita em curso; muda a cada entrada. Ver `claimedVisits`. */
  visitId: uuid('visit_id').notNull().defaultRandom(),
  platform: text('platform').$type<DevicePlatform>().notNull(),
  appVersion: text('app_version').notNull(),
  locale: text('locale').$type<LearnerLocale>().notNull(),
  createdAt: time('created_at'),
  lastSeenAt: time('last_seen_at'),
  /** Datas `AAAA-MM-DD` do servidor, para a estatística e a limpeza. */
  firstDay: text('first_day').notNull(),
  lastSeenDay: text('last_seen_day').notNull(),
  statisticsConsent: boolean('statistics_consent').notNull().default(false),
  statisticsVersion: text('statistics_version'),
  statisticsAt: timestamp('statistics_at', { withTimezone: true }),
  adsConsent: boolean('ads_consent').notNull().default(false),
  adsVersion: text('ads_version'),
  adsAt: timestamp('ads_at', { withTimezone: true }),
});

/**
 * Visitas que já passaram para uma conta: o que chegar atrasado só vale para ela. Sem a conta
 * (excluída), não vale para ninguém.
 */
export const claimedVisits = pgTable('claimed_visits', {
  visitId: uuid('visit_id').primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  claimedAt: time('claimed_at'),
});

/** Só de quem aceitou a estatística. `course` vazio marca a atividade do dia. */
export const deviceDays = pgTable(
  'device_days',
  {
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'cascade' }),
    day: text('day').notNull(),
    course: text('course').$type<CourseId | ''>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.deviceId, table.day, table.course] })],
);

/** Contador sem pessoa nem aparelho. */
export const dailyLessons = pgTable(
  'daily_lessons',
  {
    day: text('day').notNull(),
    course: text('course').$type<CourseId>().notNull(),
    completed: integer('completed').notNull(),
  },
  (table) => [primaryKey({ columns: [table.day, table.course] })],
);

/** Prova do que a pessoa declarou e escolheu na conta: a última decisão, com data e versão. */
export const accountConsents = pgTable('account_consents', {
  userId: owner().primaryKey(),
  /** Declarou ter 18 anos ou mais. Vazio em contas criadas antes desta pergunta. */
  adultAt: timestamp('adult_at', { withTimezone: true }),
  termsVersion: text('terms_version'),
  termsAt: timestamp('terms_at', { withTimezone: true }),
  marketing: boolean('marketing').notNull().default(false),
  marketingVersion: text('marketing_version'),
  marketingAt: timestamp('marketing_at', { withTimezone: true }),
});

/** Ids de contas já excluídas, para a restauração de backup não as trazer de volta. */
export const deletedUsers = pgTable('deleted_users', {
  userId: uuid('user_id').primaryKey(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }).notNull().defaultNow(),
});

/** O que os outros podem ver. Nasce no primeiro pedido da conta; visitante não tem. */
export const profiles = pgTable('profiles', {
  userId: owner().primaryKey(),
  publicId: text('public_id').notNull().unique(),
  country: text('country'),
  /** Aceitou aparecer no ranking e nas dúvidas. */
  community: boolean('community').notNull().default(false),
});

/** Dúvida (`questionId` vazio) ou resposta. O id nasce no cliente. */
/**
 * Quem marcou a ajuda de quem, e quando. Fica mesmo se a dúvida for apagada: a cota semanal da
 * mesma dupla não recomeça. Só ids, sem o texto.
 */
export const helpMarks = pgTable(
  'help_marks',
  {
    answerId: uuid('answer_id').primaryKey(),
    askerId: uuid('asker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    helperId: uuid('helper_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    markedAt: timestamp('marked_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('help_marks_pair').on(table.askerId, table.helperId, table.markedAt)],
);

export const posts = pgTable(
  'posts',
  {
    id: uuid('id').primaryKey(),
    userId: owner(),
    questionId: uuid('question_id').references((): AnyPgColumn => posts.id, {
      onDelete: 'cascade',
    }),
    course: text('course').$type<CourseId>().notNull(),
    lessonId: text('lesson_id').notNull(),
    body: text('body').notNull(),
    createdAt: time('created_at'),
    /** Quem perguntou marcou "me ajudou". */
    helpedAt: timestamp('helped_at', { withTimezone: true }),
    /** Escondida por denúncias, à espera da revisão. */
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
    /** Revisada e mantida: denúncia nova não esconde de novo. */
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  },
  (table) => [
    index('posts_lesson').on(table.lessonId, table.createdAt),
    index('posts_question').on(table.questionId),
    index('posts_user').on(table.userId),
    index('posts_created_at').on(table.createdAt),
  ],
);

export const postReports = pgTable(
  'post_reports',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: owner(),
    reason: text('reason').$type<PostReportReason>().notNull(),
    createdAt: time('created_at'),
  },
  (table) => [primaryKey({ columns: [table.postId, table.userId] })],
);

/** Aviso de erro numa lição. Não guarda quem avisou. */
export const errorReports = pgTable(
  'error_reports',
  {
    id: uuid('id').primaryKey(),
    course: text('course').$type<CourseId>().notNull(),
    lessonId: text('lesson_id').notNull(),
    lessonVersion: text('lesson_version').notNull(),
    stepId: text('step_id'),
    kind: text('kind').$type<ErrorReportKind>().notNull(),
    note: text('note'),
    createdAt: time('created_at'),
  },
  (table) => [index('error_reports_created_at').on(table.createdAt)],
);

/** Selos de semanas fechadas. `language` vazio é o selo sem idioma. */
export const badges = pgTable(
  'badges',
  {
    userId: owner(),
    week: text('week').notNull(),
    kind: text('kind').$type<BadgeKind>().notNull(),
    language: text('language').$type<CommunityLanguage | ''>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.week, table.kind, table.language] })],
);

/** Semanas já premiadas: fechar duas vezes não muda o resultado. */
export const closedWeeks = pgTable('closed_weeks', {
  week: text('week').primaryKey(),
  closedAt: time('closed_at'),
});
