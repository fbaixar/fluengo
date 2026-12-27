// Lê content/ uma vez, na partida. Qualquer problema impede o servidor de subir.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkContent } from '@fluengo/content-check';
import {
  courseSchema,
  lessonSchema,
  storySchema,
  unitSchema,
  type Course,
  type CourseDetail,
  type Lesson,
  type LessonResponse,
  type Unit,
} from '@fluengo/contracts';
import type { z } from 'zod';
import { sha256 } from './security.ts';

export interface Entry<T> {
  body: T;
  etag: string;
}
export interface Catalog {
  courses(): Entry<{ courses: Course[] }>;
  course(id: string): Entry<CourseDetail> | undefined;
  lesson(id: string): Entry<LessonResponse> | undefined;
  /** Para o registro de história: só se ela existe no curso. */
  story(course: string, id: string): boolean;
}

const entry = <T>(body: T, hash = sha256(JSON.stringify(body))): Entry<T> => ({
  body,
  etag: `"${hash}"`,
});

/** As regras são as do `content:check`; aqui só se lê o que passou por elas. */
function assertValid(root: string) {
  const { errors } = checkContent(root);
  if (errors.length === 0) return;
  const lines = errors
    .slice(0, 20)
    .map(({ file, step, reason }) => `  ${file}${step ? ` (${step})` : ''}: ${reason}`);
  if (errors.length > 20) lines.push(`  e mais ${errors.length - 20}`);
  throw new Error(`Conteúdo inválido em ${root}:\n${lines.join('\n')}`);
}

function load<T>(root: string, file: string, schema: z.ZodType<T>): T {
  return schema.parse(JSON.parse(readFileSync(join(root, file), 'utf8').replace(/^\uFEFF/, '')));
}

export function loadCatalog(root: string): Catalog {
  assertValid(root);
  const courses = new Map<string, Course>();
  const units: Unit[] = [];
  const lessons = new Map<string, Lesson>();
  const paths = existsSync(root)
    ? readdirSync(root, { recursive: true, encoding: 'utf8' })
        .map((path) => path.replaceAll('\\', '/'))
        .sort()
    : [];

  /** `curso/id` de cada história; servi-las é de outra parte da API. */
  const stories = new Set<string>();

  for (const file of paths) {
    const name = file.slice(file.lastIndexOf('/') + 1);
    if (name === 'course.json') {
      const course = load(root, file, courseSchema);
      courses.set(course.id, course);
    } else if (/^[^/]+\/stories\/[^/]+\.json$/.test(file)) {
      const story = load(root, file, storySchema);
      stories.add(`${story.course}/${story.id}`);
    } else if (name === 'unit.json') {
      units.push(load(root, file, unitSchema));
    } else if (/^lesson-\d{2}\.json$/.test(name)) {
      const lesson = load(root, file, lessonSchema);
      lessons.set(lesson.id, lesson);
    }
  }

  const lessonEntries = new Map(
    [...lessons.values()].map((lesson) => {
      const version = sha256(JSON.stringify(lesson));
      return [lesson.id, entry<LessonResponse>({ lesson, version }, version)];
    }),
  );

  const details = new Map(
    [...courses.values()].map((course) => {
      const ordered = units
        .filter((unit) => unit.course === course.id)
        .sort(
          (a, b) =>
            course.levels.indexOf(a.level) - course.levels.indexOf(b.level) || a.order - b.order,
        )
        .map((unit) => ({
          ...unit,
          lessons: unit.lessons.map((lessonId) => {
            const { id, order, title, goal, minutes, review } = lessons.get(lessonId)!;
            return { id, order, title, goal, minutes, review };
          }),
        }));
      return [course.id, entry<CourseDetail>({ course, units: ordered })];
    }),
  );

  const all = entry({ courses: [...courses.values()] });
  return {
    courses: () => all,
    course: (id) => details.get(id as Course['id']),
    lesson: (id) => lessonEntries.get(id),
    story: (course, id) => stories.has(`${course}/${id}`),
  };
}

export const emptyCatalog = (): Catalog => ({
  courses: () => entry({ courses: [] }),
  course: () => undefined,
  lesson: () => undefined,
  story: () => false,
});
