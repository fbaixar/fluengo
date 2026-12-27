// Sessão de lição salva no aparelho, para sair e retomar.
import { z } from 'zod';
import { lessonVersionSchema } from './catalog.ts';
import { stepId, text } from './content.ts';

const count = z.number().int().nonnegative();

export const lessonSessionSchema = z.strictObject({
  lessonId: text,
  lessonVersion: lessonVersionSchema,
  /** Passos que faltam; o primeiro é o atual. */
  queue: z.array(stepId),
  /** Erros seguidos no passo atual, nesta passagem. */
  attempts: count,
  records: z.record(
    stepId,
    z.strictObject({
      errors: count,
      returns: count,
      solved: z.boolean(),
      skipped: z.boolean(),
    }),
  ),
});

export type LessonSession = z.infer<typeof lessonSessionSchema>;
