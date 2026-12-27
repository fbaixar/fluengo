import { z } from 'zod';
import { courseSchema, lessonSchema, unitSchema } from './content.ts';

export const lessonSummarySchema = lessonSchema.pick({
  id: true,
  order: true,
  title: true,
  goal: true,
  minutes: true,
  review: true,
});
export const coursesResponseSchema = z.strictObject({ courses: z.array(courseSchema) });
export const courseDetailResponseSchema = z.strictObject({
  course: courseSchema,
  units: z.array(unitSchema.extend({ lessons: z.array(lessonSummarySchema) })),
});

export type LessonSummary = z.infer<typeof lessonSummarySchema>;
export type CourseDetail = z.infer<typeof courseDetailResponseSchema>;
