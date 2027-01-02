// Formatos de docs/CONTEUDO.md. Só a forma: as regras contáveis ficam no content-check.
import { z } from 'zod';

export const text = z.string().trim().min(1);
/** Texto digitado ou falado: não pode ser vazio; o valor não é alterado. */
export const typedText = z.string().max(500).regex(/\S/);
const positiveInt = z.number().int().positive();

export const courseIdSchema = z.enum([
  'en',
  'es-CO',
  'en-es',
  'pt-BR',
  'es-en',
  'pt-en',
  'it',
  'it-es',
  'it-en',
  'en-it',
  'es-it',
  'pt-it',
]);
export const learnerLocaleSchema = z.enum(['pt-BR', 'es-CO', 'en-US', 'it-IT']);
export const levelSchema = z.enum(['pre-a1', 'a1', 'a2', 'b1', 'b2', 'c1']);
export const reviewStatusSchema = z.enum(['draft', 'ai-reviewed', 'native-reviewed']);

export const courseLocales = {
  en: { from: 'pt-BR', locale: 'en-US' },
  'es-CO': { from: 'pt-BR', locale: 'es-CO' },
  'en-es': { from: 'es-CO', locale: 'en-US' },
  'pt-BR': { from: 'es-CO', locale: 'pt-BR' },
  'es-en': { from: 'en-US', locale: 'es-CO' },
  'pt-en': { from: 'en-US', locale: 'pt-BR' },
  it: { from: 'pt-BR', locale: 'it-IT' },
  'it-es': { from: 'es-CO', locale: 'it-IT' },
  'en-it': { from: 'it-IT', locale: 'en-US' },
  'es-it': { from: 'it-IT', locale: 'es-CO' },
  'pt-it': { from: 'it-IT', locale: 'pt-BR' },
  'it-en': { from: 'en-US', locale: 'it-IT' },
} as const satisfies Record<
  z.infer<typeof courseIdSchema>,
  { from: z.infer<typeof learnerLocaleSchema>; locale: 'en-US' | 'es-CO' | 'pt-BR' | 'it-IT' }
>;

export const courseSchema = z
  .strictObject({
    id: courseIdSchema,
    title: text,
    /** Idioma do aluno: a interface e as traduções (`pt`, `examplePt`) usam este idioma. */
    from: learnerLocaleSchema,
    /** Idioma-alvo e voz do curso. */
    locale: z.enum(['en-US', 'es-CO', 'pt-BR', 'it-IT']),
    levels: z.array(levelSchema).min(1),
  })
  .superRefine(({ id, from, locale, levels }, context) => {
    const expected = courseLocales[id];
    if (!expected) return;
    if (from !== expected.from) {
      context.addIssue({
        code: 'custom',
        path: ['from'],
        message: `o curso "${id}" é para quem fala "${expected.from}"`,
      });
    }
    if (locale !== expected.locale) {
      context.addIssue({
        code: 'custom',
        path: ['locale'],
        message: `o curso "${id}" usa locale "${expected.locale}"`,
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
export type LearnerLocale = z.infer<typeof learnerLocaleSchema>;
export type Level = z.infer<typeof levelSchema>;
export type Course = z.infer<typeof courseSchema>;
export type Unit = z.infer<typeof unitSchema>;
export type Vocabulary = z.infer<typeof vocabularySchema>;
export type Step = z.infer<typeof stepSchema>;
export type Lesson = z.infer<typeof lessonSchema>;
