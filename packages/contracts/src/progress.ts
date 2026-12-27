// Respostas, progresso e revisão. O servidor corrige e calcula o XP.
import { z } from 'zod';
import { courseIdSchema, levelSchema, pairSchema, stepId, text, typedText } from './content.ts';
import { errorCodeSchema } from './errors.ts';
import { lessonVersionSchema } from './catalog.ts';

const eventId = z.uuid();
const occurredAt = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative();

export const answerSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('choose'), optionId: text }),
  z.strictObject({ type: z.literal('listen'), optionId: text }),
  z.strictObject({ type: z.literal('order'), tokens: z.array(text).min(1).max(50) }),
  z.strictObject({ type: z.literal('type'), text: typedText }),
  z.strictObject({ type: z.literal('match'), pairs: z.array(pairSchema).min(1).max(5) }),
  // Fala: transcrição reconhecida ou pular. A transcrição nunca vai para log.
  z
    .strictObject({
      type: z.literal('speak'),
      transcript: typedText.optional(),
      skipped: z.literal(true).optional(),
    })
    .refine((speak) => (speak.transcript === undefined) !== (speak.skipped === undefined), {
      message: 'envie transcript ou skipped, não os dois',
    }),
]);

export const answerRequestSchema = z.strictObject({
  eventId,
  lessonId: text,
  lessonVersion: lessonVersionSchema,
  stepId,
  answer: answerSchema,
  occurredAt,
});

// O aparelho já corrigiu com `gradeStep`; o servidor corrige de novo e só este resultado vale.
export const answerResponseSchema = z.strictObject({
  eventId,
  result: z.enum(['correct', 'accent', 'incorrect', 'skipped']),
  xpAwarded: count,
});
export const lessonCompletedRequestSchema = z.strictObject({
  eventId,
  lessonId: text,
  lessonVersion: lessonVersionSchema,
  occurredAt,
});
export const lessonCompletedResponseSchema = z.strictObject({ eventId, xpAwarded: count });

/** Reenvio do que foi feito sem conexão ou como visitante. */
export const syncRequestSchema = z.strictObject({
  events: z
    .array(
      z.discriminatedUnion('kind', [
        answerRequestSchema.extend({ kind: z.literal('answer') }),
        lessonCompletedRequestSchema.extend({ kind: z.literal('lessonCompleted') }),
      ]),
    )
    .max(200),
});
export const syncResponseSchema = z.strictObject({
  results: z.array(
    z.discriminatedUnion('status', [
      z.strictObject({ eventId, status: z.literal('applied') }),
      z.strictObject({ eventId, status: z.literal('duplicate') }),
      z.strictObject({ eventId, status: z.literal('rejected'), code: errorCodeSchema }),
    ]),
  ),
});

export const courseQuerySchema = z.strictObject({ course: courseIdSchema });
export const progressResponseSchema = z.strictObject({
  course: courseIdSchema,
  level: levelSchema,
  xp: count,
  studyDays: count,
  weeklyGoal: z.number().int().min(1).max(7),
  daysThisWeek: z.number().int().min(0).max(7),
  completedLessonIds: z.array(text),
  nextAchievements: z
    .array(z.strictObject({ id: text, title: text, current: count, target: count }))
    .max(3),
});
export const weeklyGoalRequestSchema = z.strictObject({
  course: courseIdSchema,
  days: z.number().int().min(1).max(7),
});

export const reviewItemSchema = z.strictObject({
  itemId: text,
  vocabularyId: text,
  /** Resposta esperada: o aparelho corrige na hora e sem conexão. */
  target: text,
  pt: text,
  dueOn: z.iso.date(),
});
export const reviewQueueResponseSchema = z.strictObject({
  items: z.array(reviewItemSchema).max(20),
});
export const reviewAnswerRequestSchema = z.strictObject({
  eventId,
  itemId: text,
  text: typedText,
  occurredAt,
});

export type Answer = z.infer<typeof answerSchema>;
export type AnswerRequest = z.infer<typeof answerRequestSchema>;
export type AnswerResponse = z.infer<typeof answerResponseSchema>;
export type ProgressResponse = z.infer<typeof progressResponseSchema>;
export type ReviewItem = z.infer<typeof reviewItemSchema>;
