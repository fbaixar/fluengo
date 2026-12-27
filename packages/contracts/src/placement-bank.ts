// Banco do teste de nível (content/<curso>/placement.json). Tem as respostas: só o servidor.
// Fica fora do índice do pacote; importe de `@fluengo/contracts/placement-bank`.
//
// Reteste: a API guarda as perguntas da tentativa anterior da pessoa no curso e as retira das
// faixas antes de chamar `nextPlacement`, enquanto houver outras na faixa. Se a faixa ficar com
// menos de 3 (o que uma decisão pode gastar), devolve antes algumas das retiradas.
import { z } from 'zod';
import { courseIdSchema, levelSchema, optionSchema, reviewStatusSchema, text } from './content.ts';
import type { PlacementQuestion } from './placement.ts';

export const placementBankQuestionSchema = z.strictObject({
  questionId: text,
  /** Unidade que a pergunta mede. */
  unitId: text,
  prompt: text,
  options: z.array(optionSchema).min(2),
  answerId: text,
});

/** Uma faixa, no formato que `nextPlacement` (packages/learning) consome. */
export const placementBandSchema = z.strictObject({
  level: levelSchema,
  startLessonId: text,
  questions: z.array(placementBankQuestionSchema).min(1),
});

export const placementBankSchema = z.strictObject({
  course: courseIdSchema,
  review: reviewStatusSchema,
  /** Da mais fácil à mais difícil. */
  bands: z.array(placementBandSchema).min(1),
});

/** Copia só o que o cliente pode ver, campo a campo, também dentro das opções. */
export function toPlacementQuestion(question: PlacementBankQuestion): PlacementQuestion {
  const { questionId, prompt, options } = question;
  return { questionId, prompt, options: options.map(({ id, text }) => ({ id, text })) };
}

/** `dontKnow` ("não sei") conta como erro. */
export function isPlacementCorrect(
  question: Pick<PlacementBankQuestion, 'answerId'>,
  answer: { optionId: string } | { dontKnow: true },
): boolean {
  return 'optionId' in answer && answer.optionId === question.answerId;
}

export type PlacementBankQuestion = z.infer<typeof placementBankQuestionSchema>;
export type PlacementBank = z.infer<typeof placementBankSchema>;
