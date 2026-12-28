// Respostas, progresso e revisão. O servidor corrige e calcula o XP.
import { z } from 'zod';
import { courseIdSchema, levelSchema, pairSchema, stepId, text, typedText } from './content.ts';
import { errorCodeSchema } from './errors.ts';
import { fluiNameSchema, fluiStageSchema, shopCategorySchema, shopItemSchema } from './flui.ts';
import { lessonVersionSchema } from './catalog.ts';

const eventId = z.uuid();
// PostgreSQL recusa NUL em texto e abortaria a transação inteira do lote.
const lookupId = text.refine((value) => !value.includes('\0'));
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
  lessonId: lookupId,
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
  lessonId: lookupId,
  lessonVersion: lessonVersionSchema,
  occurredAt,
});
export const lessonCompletedResponseSchema = z.strictObject({ eventId, xpAwarded: count });

/** A história rende XP uma vez; o `storyId` é o `id` dela. */
export const storyCompletedRequestSchema = z.strictObject({
  eventId,
  course: courseIdSchema,
  storyId: text,
  occurredAt,
});
export const storyCompletedResponseSchema = lessonCompletedResponseSchema;

export const reviewAnswerRequestSchema = z.strictObject({
  eventId,
  itemId: lookupId,
  text: typedText,
  occurredAt,
});

const shopBase = { eventId, occurredAt };
export const buyRequestSchema = z.strictObject({ ...shopBase, itemId: text });
export const feedRequestSchema = z.strictObject({ ...shopBase, itemId: text });
export const wearRequestSchema = z.strictObject({
  ...shopBase,
  category: shopCategorySchema,
  /** `null` tira o que estiver vestido. */
  itemId: text.nullable(),
});
/** O nome chega como foi digitado; quem normaliza e recusa é `@fluengo/learning`. */
export const fluiNameRequestSchema = z.strictObject({ ...shopBase, name: z.string().max(60) });

export const syncEventSchema = z.discriminatedUnion('kind', [
  answerRequestSchema.extend({ kind: z.literal('answer') }),
  lessonCompletedRequestSchema.extend({ kind: z.literal('lessonCompleted') }),
  reviewAnswerRequestSchema.extend({ kind: z.literal('review') }),
  storyCompletedRequestSchema.extend({ kind: z.literal('story') }),
  buyRequestSchema.extend({ kind: z.literal('buy') }),
  feedRequestSchema.extend({ kind: z.literal('feed') }),
  wearRequestSchema.extend({ kind: z.literal('wear') }),
  fluiNameRequestSchema.extend({ kind: z.literal('name') }),
]);

const syncOptions = {
  /**
   * Progresso de visitante subindo para a conta. Se a conta já tem nome de filhote, o dela
   * fica.
   */
  guest: z.boolean().optional(),
  /** Fuso IANA do aparelho; passa a valer antes dos eventos do lote. */
  timeZone: z.string().max(64).optional(),
};
/** Reenvio do que foi feito sem conexão ou como visitante. */
export const syncRequestSchema = z.strictObject({
  ...syncOptions,
  events: z.array(syncEventSchema).max(200),
});
/** O servidor lê o lote assim e valida cada evento à parte: um inválido não derruba os outros. */
export const syncEnvelopeSchema = z.strictObject({
  ...syncOptions,
  events: z.array(z.unknown()).max(200),
});
/** Na ordem do pedido. */
export const syncResponseSchema = z.strictObject({
  results: z.array(
    z.discriminatedUnion('status', [
      z.strictObject({ eventId, status: z.literal('applied') }),
      z.strictObject({ eventId, status: z.literal('duplicate') }),
      // Um evento malformado pode não ter identificador válido; vai o que veio, ou vazio.
      z.strictObject({
        eventId: z.string(),
        status: z.literal('rejected'),
        code: errorCodeSchema,
      }),
    ]),
  ),
});

/**
 * Correção de fala para quem não a faz no aparelho (o aplicativo Android): a regra de números e
 * sinais é de `@fluengo/learning`. Não grava nada; o progresso continua vindo dos eventos.
 */
export const speechGradeRequestSchema = z.strictObject({
  lessonId: lookupId,
  lessonVersion: lessonVersionSchema,
  stepId,
  transcript: typedText,
});
export const speechGradeResponseSchema = z.strictObject({
  result: z.enum(['correct', 'incorrect']),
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
export const timeZoneRequestSchema = z.strictObject({ timeZone: z.string().max(64) });

export const progressSummaryResponseSchema = z.strictObject({
  xp: count,
  seeds: count,
  studyDays: count,
  daysThisWeek: z.number().int().min(0).max(7),
  stage: fluiStageSchema,
  courses: z.array(progressResponseSchema),
});

export const fluiResponseSchema = z.strictObject({
  xp: count,
  seeds: count,
  stage: fluiStageSchema,
  name: fluiNameSchema.nullable(),
  displayName: text,
  affection: count,
  reactions: z.array(text),
  owned: z.array(text),
  /** Comida em estoque, por item. */
  food: z.record(z.string(), count),
  wearing: z.partialRecord(shopCategorySchema, text),
});

export const shopResponseSchema = z.strictObject({
  seeds: count,
  items: z.array(
    z.strictObject({
      item: shopItemSchema,
      /** Preço em sementes; `null` no que só se ganha. */
      cost: count.nullable(),
      owned: z.boolean(),
      /** Por que não dá para comprar agora; `null` quando dá. */
      blocked: errorCodeSchema.nullable(),
    }),
  ),
});

export type SyncEvent = z.infer<typeof syncEventSchema>;
export type SyncResponse = z.infer<typeof syncResponseSchema>;
export type FluiResponse = z.infer<typeof fluiResponseSchema>;
export type ShopResponse = z.infer<typeof shopResponseSchema>;
export type ProgressSummary = z.infer<typeof progressSummaryResponseSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type AnswerRequest = z.infer<typeof answerRequestSchema>;
export type AnswerResponse = z.infer<typeof answerResponseSchema>;
export type ProgressResponse = z.infer<typeof progressResponseSchema>;
export type ReviewItem = z.infer<typeof reviewItemSchema>;
