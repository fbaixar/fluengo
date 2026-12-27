// Histórias (content/<curso>/stories/<slug>.json). Só texto e estrutura: o visual é da tela.
// Regras contáveis no content-check.
import { z } from 'zod';
import { lessonVersionSchema } from './catalog.ts';
import {
  chooseStepSchema,
  courseIdSchema,
  levelSchema,
  listenStepSchema,
  pairSchema,
  reviewStatusSchema,
  text,
} from './content.ts';

/** `speaker` de uma fala que não é de personagem. */
export const narrator = 'narration';

export const characterSchema = z.strictObject({ id: text, name: text, role: text });

export const storyLineSchema = z.strictObject({
  speaker: text,
  target: text,
  pt: text,
  /** Texto a pronunciar, quando difere do escrito. */
  say: text.optional(),
});

export const storyQuestionSchema = z.discriminatedUnion('type', [
  chooseStepSchema,
  listenStepSchema,
]);

export const sceneSchema = z.strictObject({
  id: z.string().regex(/^c\d{2}$/),
  lines: z.array(storyLineSchema).min(1),
  /** Pergunta de compreensão depois das falas da cena. */
  question: storyQuestionSchema.optional(),
});

export const storySchema = z.strictObject({
  id: text,
  course: courseIdSchema,
  level: levelSchema,
  /** O aluno consegue ler depois desta unidade. */
  fromUnitId: text,
  title: z.strictObject({ target: text, pt: text }),
  summary: text,
  minutes: z.number().int().positive(),
  review: reviewStatusSchema,
  characters: z.array(characterSchema).min(1),
  glossary: z.array(pairSchema),
  scenes: z.array(sceneSchema).min(1),
});

export const storySummarySchema = storySchema.pick({
  id: true,
  level: true,
  fromUnitId: true,
  title: true,
  summary: true,
  minutes: true,
  review: true,
});
export const storiesResponseSchema = z.strictObject({ stories: z.array(storySummarySchema) });
export const storyResponseSchema = z.strictObject({
  story: storySchema,
  /** SHA-256 da história servida, como na lição: cenas e falas são localizadas por posição. */
  version: lessonVersionSchema,
});

export type Story = z.infer<typeof storySchema>;
export type StorySummary = z.infer<typeof storySummarySchema>;
export type StoryLine = z.infer<typeof storyLineSchema>;
export type StoryQuestion = z.infer<typeof storyQuestionSchema>;
