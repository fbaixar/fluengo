// Progresso, revisão e painel entram depois, com suas próprias tabelas e migrações.
import { index, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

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

export const verificationCodes = pgTable(
  'verification_codes',
  {
    emailHash: text('email_hash').notNull(),
    purpose: text('purpose', { enum: ['registration', 'password-reset'] }).notNull(),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: time('expires_at'),
  },
  (table) => [primaryKey({ columns: [table.emailHash, table.purpose] })],
);

export const rateLimits = pgTable('rate_limits', {
  /** `escopo:ip|account:hash`, sem IP nem e-mail em claro. */
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  resetAt: time('reset_at'),
});
