// Formatos de docs/CONTEUDO.md. Só a forma: as regras contáveis ficam no content-check.
import { z } from 'zod';

export const text = z.string().trim().min(1);
/** Texto digitado ou falado: não pode ser vazio; o valor não é alterado. */
export const typedText = z.string().max(500).regex(/\S/);
const positiveInt = z.number().int().positive();

export const courseIdSchema = z.enum(['en', 'es-CO']);
export const levelSchema = z.enum(['pre-a1', 'a1']);
export const reviewStatusSchema = z.enum(['draft', 'ai-reviewed', 'native-reviewed']);

const courseLocales = { en: 'en-US', 'es-CO': 'es-CO' } as const;

export const courseSchema = z
  .strictObject({
    id: courseIdSchema,
    title: text,
    locale: z.enum(['en-US', 'es-CO']),
    levels: z.array(levelSchema).min(1),
  })
  .superRefine(({ id, locale, levels }, context) => {
    if (locale !== courseLocales[id]) {
      context.addIssue({
        code: 'custom',
        path: ['locale'],
        message: `o curso "${id}" usa locale "${courseLocales[id]}"`,
      });
    }
    const order = levels.map((level) => levelSchema.options.indexOf(level));
    if (order.some((position, i) => i > 0 && position <= order[i - 1]!)) {
      context.addIssue({
        code: 'custom',
        path: ['levels'],
        message: `sem repetir e na ordem ${levelSchema.options.join(', ')}`,
      });
    }
  });

export const unitSchema = z.strictObject({
  id: text,
  course: courseIdSchema,
  level: levelSchema,
  order: positiveInt,
  title: text,
  goal: text,
  lessons: z.array(text).min(1),
});

export const vocabularySchema = z.strictObject({
  id: text,
  target: text,
  pt: text,
  example: text,
  examplePt: text,
});

export const stepId = z.string().regex(/^s\d{2}$/);
export const tipKindSchema = z.enum(['gramatica', 'pronuncia', 'cultura', 'falso-cognato']);
export const optionSchema = z.strictObject({ id: text, text });
export const pairSchema = z.strictObject({ target: text, pt: text });
const options = z.array(optionSchema).min(2);
const help = { hint: text, explain: text };

export const teachStepSchema = z.strictObject({
  id: stepId,
  type: z.literal('teach'),
  target: text,
  pt: text,
  note: text.optional(),
});
export const tipStepSchema = z.strictObject({
  id: stepId,
  type: z.literal('tip'),
  kind: tipKindSchema,
  title: text,
  body: text.max(280),
});
export const dialogueStepSchema = z.strictObject({
  id: stepId,
  type: z.literal('dialogue'),
  lines: z.array(z.strictObject({ speaker: text, target: text, pt: text })).min(1),
});
export const chooseStepSchema = z.strictObject({
  id: stepId,
  type: z.literal('choose'),
  prompt: text,
  options,
  answerId: text,
  ...help,
});
export const listenStepSchema = z.strictObject({
  id: stepId,
  type: z.literal('listen'),
  target: text,
  prompt: text,
  options,
  answerId: text,
  ...help,
});
export const orderStepSchema = z.strictObject({
  id: stepId,
  type: z.literal('order'),
  pt: text,
  tokens: z.array(text).min(2),
  answers: z.array(z.array(text).min(1)).min(1),
  ...help,
});
export const typeStepSchema = z.strictObject({
  id: stepId,
  type: z.literal('type'),
  pt: text,
  accepted: z.array(text).min(1),
  ...help,
});
export const matchStepSchema = z.strictObject({
  id: stepId,
  type: z.literal('match'),
  pairs: z.array(pairSchema).min(3).max(5),
  ...help,
});
export const speakStepSchema = z.strictObject({
  id: stepId,
  type: z.literal('speak'),
  target: text,
  pt: text,
  ...help,
});

export const stepSchema = z.discriminatedUnion('type', [
  teachStepSchema,
  tipStepSchema,
  dialogueStepSchema,
  chooseStepSchema,
  listenStepSchema,
  orderStepSchema,
  typeStepSchema,
  matchStepSchema,
  speakStepSchema,
]);

export const lessonSchema = z.strictObject({
  id: text,
  unitId: text,
  order: positiveInt,
  title: text,
  goal: text,
  minutes: positiveInt,
  review: reviewStatusSchema,
  vocabulary: z.array(vocabularySchema),
  steps: z.array(stepSchema),
});

export type CourseId = z.infer<typeof courseIdSchema>;
export type Level = z.infer<typeof levelSchema>;
export type Course = z.infer<typeof courseSchema>;
export type Unit = z.infer<typeof unitSchema>;
export type Vocabulary = z.infer<typeof vocabularySchema>;
export type Step = z.infer<typeof stepSchema>;
export type Lesson = z.infer<typeof lessonSchema>;
