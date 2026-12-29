// Trava entre quem escreve mensagem e quem apaga. O id vem do cliente e pode voltar depois de
// apagado; assim, o que um pedido leu continua lá até ele terminar.
import { sql } from 'drizzle-orm';
import type { Orm } from '../db/client.ts';
import { posts } from '../db/schema.ts';

/**
 * As duas vêm antes de travar pessoas ou mensagens: quem já tem a sua nunca espera por linha de
 * quem ainda espera a dele. Quem escreve não espera quem escreve.
 */
export const enterPosts = (tx: Orm) => tx.execute(sql`lock table ${posts} in row exclusive mode`);
/** Apagar é raro: uma exclusão por vez, sem ninguém escrevendo. */
export const lockPosts = (tx: Orm) =>
  tx.execute(sql`lock table ${posts} in share row exclusive mode`);
