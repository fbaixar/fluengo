// Chamada de voz com o Flui (protótipo). O texto da conversa vai e volta; nada é guardado.
import { z } from 'zod';
import { courseIdSchema } from './content.ts';

export const conversationPolicy = {
  maxSeconds: 300,
  /** Maior texto de uma fala do aluno. */
  maxText: 500,
  /** Teto do histórico que um pedido aceita. */
  maxMessages: 41,
  maxTurns: 20,
} as const;

const line = (max: number) => z.string().trim().min(1).max(max);
const translated = (max: number) =>
  z.strictObject({ text: line(max), translation: line(max + 100) });

export const conversationMessageSchema = z.strictObject({
  from: z.enum(['flui', 'student']),
  text: line(conversationPolicy.maxText),
});

const history = z.array(conversationMessageSchema).min(1).max(conversationPolicy.maxMessages);
const call = (messages: typeof history) =>
  // `callId` é sorteado pelo aparelho: serve aos limites da chamada e não vai à IA.
  z.strictObject({ callId: z.uuid(), course: courseIdSchema, messages });

/** Um turno responde à fala do aluno. */
export const conversationRequestSchema = call(
  history.refine((list) => list.at(-1)?.from === 'student', 'a última fala é do aluno'),
);
/** O resumo vem no fim, quando a última fala costuma ser do Flui. */
export const conversationSummaryRequestSchema = call(
  history.refine((list) => list.some((item) => item.from === 'student'), 'sem fala do aluno'),
);

export const conversationStatusSchema = z.strictObject({
  enabled: z.boolean(),
  maxTurns: z.number().int().positive(),
  maxSeconds: z.number().int().positive(),
});

/** O que a IA devolve em um turno. */
export const conversationAnswerSchema = z.object({
  reply: translated(400),
  suggestion: translated(200),
});
export const conversationTurnResponseSchema = z.strictObject({
  ...conversationAnswerSchema.shape,
  turnsLeft: z.number().int().nonnegative(),
});

export const conversationSummaryResponseSchema = z.strictObject({
  corrections: z
    .array(z.strictObject({ said: line(500), better: line(500), why: line(400) }))
    .max(3),
  words: z.array(z.strictObject({ word: line(80), translation: line(120) })).max(5),
});

export type ConversationMessage = z.infer<typeof conversationMessageSchema>;
export type ConversationRequest = z.infer<typeof conversationRequestSchema>;
export type ConversationStatus = z.infer<typeof conversationStatusSchema>;
export type ConversationTurn = z.infer<typeof conversationTurnResponseSchema>;
export type ConversationSummary = z.infer<typeof conversationSummaryResponseSchema>;
