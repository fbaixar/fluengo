// Lê content/ uma vez, na partida. Qualquer problema impede o servidor de subir.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkContent } from '@fluengo/content-check';
import {
  courseSchema,
  learnerLocaleSchema,
  lessonSchema,
  storySchema,
  unitSchema,
  type Course,
  type CourseDetail,
  type LearnerLocale,
  type Lesson,
  type LessonResponse,
  type Story,
  type StorySummary,
  type Unit,
} from '@fluengo/contracts';
import { placementBankSchema, type PlacementBank } from '@fluengo/contracts/placement-bank';
import type { z } from 'zod';
import { sha256 } from './security.ts';

export interface Entry<T> {
  body: T;
  etag: string;
}
type StoryResponse = { story: Story; version: string };

export interface Catalog {
  /** Cursos daquele público; sem `from`, os de quem fala português. */
  courses(from?: LearnerLocale): Entry<{ courses: Course[] }>;
  /** Todos os cursos, para uso interno (progresso, aviso de catálogo vazio). */
  allCourses(): Entry<{ courses: Course[] }>;
  course(id: string): Entry<CourseDetail> | undefined;
  lesson(id: string): Entry<LessonResponse> | undefined;
  stories(course: string): Entry<{ stories: StorySummary[] }> | undefined;
  storyDetail(id: string): Entry<StoryResponse> | undefined;
  /** Banco do teste de nível, com as respostas: nunca vai como está ao cliente. */
  placement(course: string): { bank: PlacementBank; version: string } | undefined;
  /** Para o registro de história: só se ela existe no curso. */
  story(course: string, id: string): boolean;
}

const entry = <T>(body: T, hash = sha256(JSON.stringify(body))): Entry<T> => ({
  body,
  etag: `"${hash}"`,
});

const uiOff = () => process.env.FLUENGO_ITALIAN_UI !== '1';
const englishOff = () => process.env.FLUENGO_ENGLISH !== '1';
const italianOff = () => process.env.FLUENGO_ITALIAN !== '1';
const hiddenByFlag = (file: string) =>
  (uiOff() && /^(en|es|pt)-it\//.test(file)) ||
  (englishOff() && /^(es-en|pt-en)\//.test(file)) ||
  (italianOff() && /^it(?:-es|-en)?\//.test(file));

/** As regras são as do `content:check`; aqui só se lê o que passou por elas. */
function assertValid(root: string) {
  const report = checkContent(root);
  const errors = report.errors.filter(({ file }) => !hiddenByFlag(file));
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

  const stories = new Map<string, Story>();
  const banks = new Map<string, { bank: PlacementBank; version: string }>();

  for (const file of paths) {
    if (hiddenByFlag(file)) continue;
    const name = file.slice(file.lastIndexOf('/') + 1);
    if (name === 'course.json') {
      const course = load(root, file, courseSchema);
      courses.set(course.id, course);
    } else if (/^[^/]+\/stories\/[^/]+\.json$/.test(file)) {
      const story = load(root, file, storySchema);
      stories.set(story.id, story);
    } else if (/^[^/]+\/placement\.json$/.test(file)) {
      const bank = load(root, file, placementBankSchema);
      banks.set(bank.course, { bank, version: sha256(JSON.stringify(bank)) });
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

  const storyEntries = new Map(
    [...stories.values()].map((story) => {
      const version = sha256(JSON.stringify(story));
      return [story.id, entry<StoryResponse>({ story, version }, version)];
    }),
  );

  /** Na ordem de estudo: nível, unidade a partir da qual dá para ler e, no empate, o id. */
  const storyLists = new Map(
    [...courses.values()].map((course) => {
      const unitOrder = new Map(units.map((unit) => [unit.id, unit.order]));
      const summaries = [...stories.values()]
        .filter((story) => story.course === course.id)
        .sort(
          (a, b) =>
            course.levels.indexOf(a.level) - course.levels.indexOf(b.level) ||
            unitOrder.get(a.fromUnitId)! - unitOrder.get(b.fromUnitId)! ||
            a.id.localeCompare(b.id, 'en'),
        )
        .map(({ id, level, fromUnitId, title, summary, minutes, review }) => {
          return { id, level, fromUnitId, title, summary, minutes, review };
        });
      return [course.id, entry({ stories: summaries })];
    }),
  );

  const all = entry({ courses: [...courses.values()] });
  const byLearner = new Map<LearnerLocale, Entry<{ courses: Course[] }>>(
    learnerLocaleSchema.options
      .filter((from) => from !== 'it-IT' || !uiOff())
      .filter((from) => from !== 'en-US' || !englishOff())
      .map((from) => [
        from,
        entry({ courses: all.body.courses.filter((course) => course.from === from) }),
      ]),
  );
  return {
    courses: (from = 'pt-BR') => byLearner.get(from)!,
    allCourses: () => all,
    course: (id) => details.get(id as Course['id']),
    lesson: (id) => lessonEntries.get(id),
    stories: (course) => storyLists.get(course as Course['id']),
    storyDetail: (id) => storyEntries.get(id),
    placement: (course) => banks.get(course),
    story: (course, id) => stories.get(id)?.course === course,
  };
}

export const emptyCatalog = (): Catalog => ({
  courses: () => entry({ courses: [] }),
  allCourses: () => entry({ courses: [] }),
  course: () => undefined,
  lesson: () => undefined,
  stories: () => undefined,
  storyDetail: () => undefined,
  placement: () => undefined,
  story: () => false,
});
