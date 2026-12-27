// Lê content/ uma vez, na partida. Qualquer problema impede o servidor de subir.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  courseSchema,
  lessonSchema,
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
}

const entry = <T>(body: T, hash = sha256(JSON.stringify(body))): Entry<T> => ({
  body,
  etag: `"${hash}"`,
});

function fail(file: string, reason: string): never {
  throw new Error(`Conteúdo inválido em ${file}: ${reason}`);
}

function read<T>(root: string, file: string, schema: z.ZodType<T>): T {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(join(root, file), 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    fail(file, `JSON inválido: ${(error as Error).message}`);
  }
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `${i.path.join('.') || '(raiz)'}: ${i.message}`);
  return fail(file, problems.join('; '));
}

function add<T>(map: Map<string, T>, id: string, value: T, file: string) {
  if (map.has(id)) fail(file, `id repetido "${id}"`);
  map.set(id, value);
}

export function loadCatalog(root: string): Catalog {
  const courses = new Map<string, Course>();
  const units = new Map<string, Unit & { file: string }>();
  const lessons = new Map<string, Lesson & { file: string }>();
  const paths = existsSync(root)
    ? readdirSync(root, { recursive: true, encoding: 'utf8' })
        .map((path) => path.replaceAll('\\', '/'))
        .sort()
    : [];

  for (const file of paths.filter((p) => p.endsWith('.json'))) {
    // Histórias e teste de nível têm formato definido em onda posterior.
    if (/^[^/]+\/(placement\.json|stories\/.+)$/.test(file)) continue;
    const folder = file.split('/')[0]!;
    const name = file.slice(file.lastIndexOf('/') + 1);
    if (name === 'course.json') {
      const course = read(root, file, courseSchema);
      if (course.id !== folder) fail(file, `id deve ser "${folder}", como a pasta`);
      add(courses, course.id, course, file);
    } else if (name === 'unit.json') {
      const unit = read(root, file, unitSchema);
      if (unit.course !== folder) fail(file, `course deve ser "${folder}", como a pasta`);
      add(units, unit.id, { ...unit, file }, file);
    } else if (/^lesson-\d{2}\.json$/.test(name)) {
      const lesson = read(root, file, lessonSchema);
      add(lessons, lesson.id, { ...lesson, file }, file);
    } else {
      fail(file, 'arquivo fora do formato de docs/CONTEUDO.md');
    }
  }

  const listed = new Set<string>();
  for (const unit of units.values()) {
    if (!courses.has(unit.course)) fail(unit.file, `falta o course.json de "${unit.course}"`);
    for (const id of unit.lessons) {
      if (lessons.get(id)?.unitId !== unit.id) {
        fail(unit.file, `a lição "${id}" não existe nesta unidade`);
      }
      if (listed.has(id)) fail(unit.file, `lição repetida "${id}"`);
      listed.add(id);
    }
  }
  for (const lesson of lessons.values()) {
    if (!listed.has(lesson.id)) fail(lesson.file, `"${lesson.id}" não está em nenhuma unidade`);
  }

  const lessonEntries = new Map(
    [...lessons.values()].map((stored) => {
      const lesson: Lesson & { file?: string } = { ...stored };
      delete lesson.file;
      const version = sha256(JSON.stringify(lesson));
      return [lesson.id, entry<LessonResponse>({ lesson, version }, version)];
    }),
  );

  const details = new Map(
    [...courses.values()].map((course) => {
      const ordered = [...units.values()]
        .filter((unit) => unit.course === course.id)
        .sort(
          (a, b) =>
            course.levels.indexOf(a.level) - course.levels.indexOf(b.level) || a.order - b.order,
        )
        .map(({ file, ...unit }) => {
          if (!course.levels.includes(unit.level))
            fail(file, `nível "${unit.level}" fora do curso`);
          return {
            ...unit,
            lessons: unit.lessons.map((lessonId) => {
              const { id, order, title, goal, minutes, review } = lessons.get(lessonId)!;
              return { id, order, title, goal, minutes, review };
            }),
          };
        });
      return [course.id, entry<CourseDetail>({ course, units: ordered })];
    }),
  );

  const all = entry({ courses: [...courses.values()] });
  return {
    courses: () => all,
    course: (id) => details.get(id as Course['id']),
    lesson: (id) => lessonEntries.get(id),
  };
}

export const emptyCatalog = (): Catalog => ({
  courses: () => entry({ courses: [] }),
  course: () => undefined,
  lesson: () => undefined,
});
