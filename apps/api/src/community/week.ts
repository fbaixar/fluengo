// Trava entre quem grava o que conta para a semana e quem fecha a semana.
import { sql } from 'drizzle-orm';
import type { Orm } from '../db/client.ts';
import { closedWeeks } from '../db/schema.ts';

/**
 * Primeiro comando de quem grava XP, dúvida ou ajuda, antes de ler o relógio e de travar pessoas.
 * Quem grava não espera quem grava; só o fechamento espera todos, e todos esperam o fechamento.
 */
export const enterWeek = (tx: Orm) =>
  tx.execute(sql`lock table ${closedWeeks} in row exclusive mode`);

/** Primeiro comando do fechamento: a foto do banco já inclui tudo o que estava sendo gravado. */
export const lockWeeks = (tx: Orm) =>
  tx.execute(sql`lock table ${closedWeeks} in share row exclusive mode`);
