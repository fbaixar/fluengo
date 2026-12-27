// O que o cliente recebe: sem respostas, pistas nem explicações dos exercícios.
import { z } from 'zod';
import {
  chooseStepSchema,
  dialogueStepSchema,
  lessonSchema,
  listenStepSchema,
  matchStepSchema,
  orderStepSchema,
  speakStepSchema,
  stepId,
  teachStepSchema,
  text,
  tipStepSchema,
  typeStepSchema,
} from './content.ts';

const hidden = { hint: true, explain: true } as const;
const choices = z.array(text).min(3).max(5);

export const publicStepSchema = z.discriminatedUnion('type', [
  teachStepSchema,
  tipStepSchema,
  dialogueStepSchema,
  chooseStepSchema.omit({ ...hidden, answerId: true }),
  // `target` vai ao cliente porque o áudio pode ser a voz do aparelho.
  listenStepSchema.omit({ ...hidden, answerId: true }),
  orderStepSchema.omit({ ...hidden, answers: true }),
  typeStepSchema.omit({ ...hidden, accepted: true }),
  // As duas colunas são embaralhadas separadamente pelo servidor.
  z.strictObject({
    id: stepId,
    type: matchStepSchema.shape.type,
    targets: choices,
    translations: choices,
  }),
  speakStepSchema.omit(hidden),
]);

export const publicLessonSchema = lessonSchema.extend({ steps: z.array(publicStepSchema) });

export type PublicStep = z.infer<typeof publicStepSchema>;
export type PublicLesson = z.infer<typeof publicLessonSchema>;
