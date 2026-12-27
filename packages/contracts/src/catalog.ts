import { z } from 'zod';
import { courseSchema, learnerLocaleSchema, lessonSchema, unitSchema } from './content.ts';

/** SHA-256 (hex) da lição servida. Volta nos eventos para o servidor saber o que o aluno viu. */
export const lessonVersionSchema = z.string().regex(/^[0-9a-f]{64}$/);
/** Lição completa, com respostas, pistas e explicações. */
export const lessonResponseSchema = z.strictObject({
  lesson: lessonSchema,
  version: lessonVersionSchema,
});

export const lessonSummarySchema = lessonSchema.pick({
  id: true,
  order: true,
  title: true,
  goal: true,
  minutes: true,
  review: true,
});
/** `from` é o idioma de quem fala; sem ele a lista traz os cursos de quem fala português. */
export const coursesQuerySchema = z.strictObject({
  from: learnerLocaleSchema.optional(),
});
export const coursesResponseSchema = z.strictObject({ courses: z.array(courseSchema) });
export const courseDetailResponseSchema = z.strictObject({
  course: courseSchema,
  units: z.array(unitSchema.extend({ lessons: z.array(lessonSummarySchema) })),
});

export type LessonResponse = z.infer<typeof lessonResponseSchema>;
export type LessonSummary = z.infer<typeof lessonSummarySchema>;
export type CourseDetail = z.infer<typeof courseDetailResponseSchema>;
