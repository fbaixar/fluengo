// Teste de nível. A escolha das perguntas e o resultado são de `nextPlacement`
// (`@fluengo/learning`); o que foi perguntado e respondido fica só no banco, e o cliente manda
// apenas qual tentativa, qual pergunta e qual alternativa.
import { randomInt, randomUUID } from 'node:crypto';
import type { CourseId, PlacementAnswerRequest } from '@fluengo/contracts';
import {
  isPlacementCorrect,
  toPlacementQuestion,
  type PlacementBank,
} from '@fluengo/contracts/placement-bank';
import { learningConfig, nextPlacement } from '@fluengo/learning';
import { and, desc, eq } from 'drizzle-orm';
import type { Catalog } from '../catalog.ts';
import type { Orm } from '../db/client.ts';
import { placementAttempts, users, type PlacementStep } from '../db/schema.ts';
import { HttpError } from '../errors.ts';

const hour = 60 * 60 * 1000;
export const guestAttemptMs = 24 * hour;
export const accountAttemptMs = 180 * 24 * hour;
/** O que uma decisão pode gastar em uma faixa. */
const perDecision = 2 * learningConfig.placement.decisive - 1;

const random = () => randomInt(2 ** 32) / 2 ** 32;

const invalid = (field: string) => new HttpError('VALIDATION_FAILED', { fields: [field] });

/**
 * As perguntas da tentativa anterior que saem desta. A faixa que ficaria sem o bastante para
 * decidir recebe algumas de volta.
 */
function exclude(bank: PlacementBank, previous: ReadonlySet<string>): string[] {
  return bank.bands.flatMap(({ questions }) => {
    const seen = questions.map((q) => q.questionId).filter((id) => previous.has(id));
    const missing = Math.max(0, perDecision - (questions.length - seen.length));
    for (let back = 0; back < missing && seen.length > 0; back++) {
      seen.splice(randomInt(seen.length), 1);
    }
    return seen;
  });
}

function next(bank: PlacementBank, excluded: string[], answers: readonly PlacementStep[]) {
  const out = new Set(excluded);
  const bands = bank.bands.map((band) => ({
    ...band,
    questions: band.questions.filter((q) => !out.has(q.questionId)),
  }));
  return nextPlacement(bands, answers, random);
}

export function createPlacement(db: Orm, catalog: Catalog, now: () => Date) {
  return {
    async start(userId: string | undefined, course: CourseId) {
      const published = catalog.placement(course);
      if (!published) throw new HttpError('NOT_FOUND');
      const { bank, version } = published;
      const attemptId = randomUUID();
      const createdAt = now();

      return db.transaction(async (tx) => {
        const previous = new Set<string>();
        if (userId) {
          // Trava a pessoa: dois começos ao mesmo tempo não deixam duas tentativas.
          await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
          const mine = and(
            eq(placementAttempts.userId, userId),
            eq(placementAttempts.course, course),
          );
          const [last] = await tx
            .select()
            .from(placementAttempts)
            .where(mine)
            .orderBy(desc(placementAttempts.createdAt))
            .limit(1);
          for (const { questionId } of last?.answers ?? []) previous.add(questionId);
          if (last?.pendingId) previous.add(last.pendingId);
          await tx.delete(placementAttempts).where(mine);
        }
        const excluded = exclude(bank, previous);
        const first = next(bank, excluded, []);
        // O content-check não deixa publicar um banco sem perguntas.
        if (first.done) throw new HttpError('INTERNAL_ERROR');
        await tx.insert(placementAttempts).values({
          id: attemptId,
          userId: userId ?? null,
          course,
          bankVersion: version,
          excluded,
          answers: [],
          pendingId: first.question.questionId,
          createdAt,
          expiresAt: new Date(createdAt.getTime() + (userId ? accountAttemptMs : guestAttemptMs)),
        });
        return { attemptId, number: first.number, question: toPlacementQuestion(first.question) };
      });
    },

    answer(userId: string | undefined, sent: PlacementAnswerRequest) {
      return db.transaction(async (tx) => {
        const byId = eq(placementAttempts.id, sent.attemptId);
        // A trava põe em fila os reenvios simultâneos.
        const [attempt] = await tx.select().from(placementAttempts).where(byId).for('update');
        // Tentativa de conta só anda com a própria conta; para os outros, ela não existe.
        if (
          !attempt ||
          attempt.expiresAt <= now() ||
          (attempt.userId !== null && attempt.userId !== userId)
        ) {
          throw new HttpError('NOT_FOUND');
        }
        const published = catalog.placement(attempt.course);
        if (published?.version !== attempt.bankVersion) throw new HttpError('NOT_FOUND');
        const { bank } = published;
        const questions = bank.bands.flatMap((band) => band.questions);
        const find = (id: string) => questions.find((q) => q.questionId === id)!;

        function reply(answers: PlacementStep[], nextId: string | null) {
          if (nextId !== null) {
            const number = answers.length + 1;
            const question = toPlacementQuestion(find(nextId));
            return { done: false as const, number, question };
          }
          const result = next(bank, attempt!.excluded, answers);
          if (!result.done) throw new HttpError('INTERNAL_ERROR');
          return result;
        }

        const given = attempt.answers.findIndex((a) => a.questionId === sent.questionId);
        // Reenvio: vale a primeira resposta, e sai o mesmo que saiu daquela vez.
        if (given >= 0) {
          return reply(attempt.answers.slice(0, given + 1), attempt.answers[given]!.nextId);
        }
        if (sent.questionId !== attempt.pendingId) throw invalid('questionId');
        const question = find(sent.questionId);
        if ('optionId' in sent && !question.options.some((o) => o.id === sent.optionId)) {
          throw invalid('optionId');
        }

        const step: PlacementStep = {
          questionId: sent.questionId,
          ...('optionId' in sent ? { optionId: sent.optionId } : { dontKnow: true }),
          correct: isPlacementCorrect(question, sent),
          nextId: null,
        };
        const answers = [...attempt.answers, step];
        const result = next(bank, attempt.excluded, answers);
        if (result.done) {
          const { level, suggestedLessonId } = result;
          step.result = { level, suggestedLessonId };
        } else step.nextId = result.question.questionId;
        await tx.update(placementAttempts).set({ answers, pendingId: step.nextId }).where(byId);
        return reply(answers, step.nextId);
      });
    },

    /**
     * O que a pessoa respondeu e, no teste terminado, o resultado. O acerto de cada pergunta não
     * sai nunca: as perguntas voltam em retestes, e durante o teste ele entregaria a resposta.
     */
    async export(userId: string) {
      const rows = await db
        .select()
        .from(placementAttempts)
        .where(eq(placementAttempts.userId, userId));
      return rows.map((row) => ({
        kind: 'placement',
        course: row.course,
        startedAt: row.createdAt.toISOString(),
        answers: row.answers.map(({ questionId, optionId, dontKnow }) => ({
          questionId,
          optionId,
          dontKnow,
        })),
        result: row.answers.at(-1)?.result,
      }));
    },
  };
}

export type Placement = ReturnType<typeof createPlacement>;
