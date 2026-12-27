// Teste de nível: a única correção que fica só no servidor. O cliente nunca recebe respostas.
import { z } from 'zod';
import { courseIdSchema, levelSchema, optionSchema, text } from './content.ts';

const number = z.number().int().min(1).max(12);

export const placementQuestionSchema = z.strictObject({
  questionId: text,
  prompt: text,
  options: z.array(optionSchema).min(2),
});

export const placementStartRequestSchema = z.strictObject({ course: courseIdSchema });
export const placementStartResponseSchema = z.strictObject({
  attemptId: z.uuid(),
  number,
  question: placementQuestionSchema,
});
export const placementAnswerRequestSchema = z.strictObject({
  attemptId: z.uuid(),
  questionId: text,
  optionId: text,
});
export const placementAnswerResponseSchema = z.discriminatedUnion('done', [
  z.strictObject({ done: z.literal(false), number, question: placementQuestionSchema }),
  z.strictObject({ done: z.literal(true), level: levelSchema, suggestedLessonId: text }),
]);

export type PlacementQuestion = z.infer<typeof placementQuestionSchema>;
