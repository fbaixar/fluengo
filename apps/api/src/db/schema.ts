// O painel entra depois, com suas próprias tabelas e migrações.
import type { CourseId, LedgerEntry, Lesson, Level } from '@fluengo/contracts';
import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true }).notNull();

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['user', 'admin'] })
    .notNull()
    .default('user'),
  createdAt: time('created_at').defaultNow(),
});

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
  },
  (table) => [index('sessions_user_id').on(table.userId)],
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
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.eventId] }),
    index('events_user_seq').on(table.userId, table.seq),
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
