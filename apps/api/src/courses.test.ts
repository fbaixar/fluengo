import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  accountExportResponseSchema,
  apiErrorSchema,
  courseDetailResponseSchema,
  coursesResponseSchema,
  lessonResponseSchema,
  placementAnswerResponseSchema,
  placementStartResponseSchema,
  progressResponseSchema,
  storiesResponseSchema,
  storyResponseSchema,
} from '@fluengo/contracts';
import { sampleSteps } from '@fluengo/contracts/fixtures';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { createTestDatabase, startTestApp, type TestApp } from './testing.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const courses = [
  { id: 'en', from: 'pt-BR', locale: 'en-US' },
  { id: 'es-CO', from: 'pt-BR', locale: 'es-CO' },
  { id: 'en-es', from: 'es-CO', locale: 'en-US' },
  { id: 'pt-BR', from: 'es-CO', locale: 'pt-BR' },
] as const;

const words = ['hello', 'bye', 'thanks', 'please', 'name'];
const steps = () =>
  [
    sampleSteps.teach,
    sampleSteps.tip,
    sampleSteps.dialogue,
    sampleSteps.choose,
    sampleSteps.listen,
    sampleSteps.order,
    sampleSteps.type,
    sampleSteps.match,
    sampleSteps.speak,
    sampleSteps.teach,
  ].map((step, i) => ({ ...step, id: `s${String(i + 1).padStart(2, '0')}` }));

function filesFor(course: (typeof courses)[number]): Record<string, unknown> {
  const { id, from, locale } = course;
  const unitId = `${id}-pre-a1-u01`;
  const lessonId = `${unitId}-l01`;
  return {
    [`${id}/course.json`]: {
      id,
      title: `Curso ${id}`,
      from,
      locale,
      levels: ['pre-a1'],
    },
    [`${id}/pre-a1/unit-01/unit.json`]: {
      id: unitId,
      course: id,
      level: 'pre-a1',
      order: 1,
      title: 'Conversas',
      goal: 'Cumprimentar.',
      lessons: [lessonId],
    },
    [`${id}/pre-a1/unit-01/lesson-01.json`]: {
      id: lessonId,
      unitId,
      order: 1,
      title: 'Oi',
      goal: 'Cumprimentar.',
      minutes: 4,
      review: 'draft',
      vocabulary: words.map((word) => ({
        id: `${id}-${word}`,
        target: word,
        pt: `texto ${word}`,
        example: word,
        examplePt: word,
      })),
      steps: steps(),
    },
    [`${id}/stories/cafe.json`]: {
      id: `${id}-story-cafe`,
      course: id,
      level: 'pre-a1',
      fromUnitId: unitId,
      title: { target: 'Coffee', pt: 'Café' },
      summary: 'Ana pede um café.',
      minutes: 3,
      review: 'draft',
      characters: [{ id: 'ana', name: 'Ana', role: 'Cliente' }],
      glossary: [{ target: 'coffee', pt: 'café' }],
      scenes: [
        {
          id: 'c01',
          lines: [
            { speaker: 'narration', target: 'Ana wants coffee.', pt: 'Ana quer café.' },
            { speaker: 'ana', target: 'Coffee, please.', pt: 'Café, por favor.' },
          ],
          question: { ...sampleSteps.choose, id: 's01' },
        },
      ],
    },
    [`${id}/placement.json`]: {
      course: id,
      review: 'draft',
      bands: [
        {
          level: 'pre-a1',
          startLessonId: lessonId,
          questions: [1, 2, 3, 4, 5, 6].map((n) => ({
            questionId: `${id}-q${n}`,
            unitId,
            prompt: `Pergunta ${n}`,
            options: [
              { id: 'a', text: `A${n}` },
              { id: 'b', text: `B${n}` },
              { id: 'c', text: `C${n}` },
            ],
            answerId: ['a', 'b', 'c'][n % 3],
          })),
        },
      ],
    },
  };
}

const roots: string[] = [];
function tempContent(entries: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), 'fluengo-idiomas-'));
  roots.push(root);
  for (const [path, value] of Object.entries(entries)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify(value));
  }
  return root;
}
afterAll(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

const allFiles = Object.assign({}, ...courses.map(filesFor));
const allRoot = tempContent(allFiles);

const errorOf = (reply: { status: number; body: unknown }) => [
  reply.status,
  apiErrorSchema.parse(reply.body).error.code,
];

const at = (seconds = 0) => new Date(Date.now() + seconds * 1000).toISOString();

async function lessonEvent(t: TestApp, courseId: string) {
  const lessonId = `${courseId}-pre-a1-u01-l01`;
  const lesson = lessonResponseSchema.parse((await t.request('GET', `/lessons/${lessonId}`)).body);
  return {
    eventId: randomUUID(),
    lessonId,
    lessonVersion: lesson.version,
    occurredAt: at(),
  };
}

describe('catálogo e conteúdo dos quatro cursos', () => {
  it('lista os quatro cursos por público, com from no detalhe, lição, história e teste de nível', async () => {
    const t = await startTestApp({ catalog: loadCatalog(allRoot) });
    try {
      const listed = coursesResponseSchema.parse((await t.request('GET', '/courses')).body);
      const summary = (list: readonly { id: string; from: string; locale: string }[]) =>
        [...list]
          .map(({ id, from, locale }) => ({ id, from, locale }))
          .sort((a, b) => a.id.localeCompare(b.id, 'en'));
      expect(summary(listed.courses)).toEqual(
        summary([
          { id: 'en', from: 'pt-BR', locale: 'en-US' },
          { id: 'es-CO', from: 'pt-BR', locale: 'es-CO' },
        ]),
      );
      for (const from of ['pt-BR', 'es-CO'] as const) {
        const filtered = coursesResponseSchema.parse(
          (await t.request('GET', `/courses?from=${from}`)).body,
        );
        expect(summary(filtered.courses)).toEqual(
          summary(courses.filter((course) => course.from === from)),
        );
      }
      const defaultList = await t.request('GET', '/courses');
      const portuguese = await t.request('GET', '/courses?from=pt-BR');
      expect(portuguese.body).toEqual(defaultList.body);
      expect(portuguese.headers.get('etag')).toBe(defaultList.headers.get('etag'));
      expect(portuguese.headers.get('cache-control')).toBe('public, max-age=60, must-revalidate');

      const spanish = await t.request('GET', '/courses?from=es-CO');
      expect(spanish.headers.get('etag')).toMatch(/^"[0-9a-f]{64}"$/);
      expect(spanish.headers.get('etag')).not.toBe(defaultList.headers.get('etag'));
      const esCache = spanish.headers.get('etag')!;
      expect(
        (await t.request('GET', '/courses?from=es-CO', { headers: { 'if-none-match': esCache } }))
          .status,
      ).toBe(304);
      // O cache de um público não vale para o outro.
      expect(
        (await t.request('GET', '/courses?from=pt-BR', { headers: { 'if-none-match': esCache } }))
          .status,
      ).toBe(200);

      for (const from of ['fr', '', 'pt', 'PT-BR', 'en-US']) {
        const reply = await t.request('GET', `/courses?from=${from}`);
        expect(errorOf(reply)).toEqual([400, 'VALIDATION_FAILED']);
        expect(apiErrorSchema.parse(reply.body).error.fields).toContain('from');
      }
      expect(errorOf(await t.request('GET', '/courses?from=es-CO&x=1'))).toEqual([
        400,
        'VALIDATION_FAILED',
      ]);
      expect(errorOf(await t.request('GET', '/courses?from=pt-BR&from=es-CO'))).toEqual([
        400,
        'VALIDATION_FAILED',
      ]);
      expect(
        apiErrorSchema.parse((await t.request('GET', '/courses?from=pt-BR&from=pt-BR')).body).error
          .fields,
      ).toContain('from');

      const detail = courseDetailResponseSchema.parse(
        (await t.request('GET', '/courses/en-es')).body,
      );
      expect(detail.course).toMatchObject({ id: 'en-es', from: 'es-CO', locale: 'en-US' });
      expect(detail.units[0]!.lessons[0]!.id).toBe('en-es-pre-a1-u01-l01');
      const portugueseDetail = courseDetailResponseSchema.parse(
        (await t.request('GET', '/courses/en')).body,
      );
      expect(portugueseDetail.course).toMatchObject({ id: 'en', from: 'pt-BR' });

      const lesson = lessonResponseSchema.parse(
        (await t.request('GET', '/lessons/en-es-pre-a1-u01-l01')).body,
      );
      expect(lesson.lesson.id).toBe('en-es-pre-a1-u01-l01');

      const stories = storiesResponseSchema.parse(
        (await t.request('GET', '/courses/pt-BR/stories')).body,
      );
      expect(stories.stories.map((s) => s.id)).toEqual(['pt-BR-story-cafe']);
      const story = storyResponseSchema.parse(
        (await t.request('GET', '/stories/pt-BR-story-cafe')).body,
      );
      expect(story.story.course).toBe('pt-BR');
    } finally {
      await t.close();
    }
  });

  it('não derruba a API nem devolve 500 quando a pasta do curso ainda não existe', async () => {
    const root = tempContent(Object.assign({}, ...courses.slice(0, 2).map(filesFor)));
    const t = await startTestApp({ catalog: loadCatalog(root) });
    try {
      const listed = coursesResponseSchema.parse((await t.request('GET', '/courses')).body);
      expect(listed.courses.map((c) => c.id)).toEqual(['en', 'es-CO']);

      expect(errorOf(await t.request('GET', '/courses/en-es'))).toEqual([404, 'NOT_FOUND']);
      expect(errorOf(await t.request('GET', '/courses/pt-BR/stories'))).toEqual([404, 'NOT_FOUND']);
      expect(errorOf(await t.request('POST', '/placement', { body: { course: 'en-es' } }))).toEqual(
        [404, 'NOT_FOUND'],
      );

      const cookie = (await t.register('bia@example.com')).cookie!;
      const progress = await t.request('GET', '/progress?course=pt-BR', { cookie });
      expect(progress.status).toBe(200);
      expect(progressResponseSchema.parse(progress.body)).toMatchObject({
        course: 'pt-BR',
        xp: 0,
        completedLessonIds: [],
      });
      const goal = await t.request('PUT', '/progress/weekly-goal', {
        cookie,
        body: { course: 'en-es', days: 4 },
      });
      expect(goal.status).toBe(204);
      const story = await t.request('POST', '/progress/stories', {
        cookie,
        body: {
          eventId: randomUUID(),
          course: 'en-es',
          storyId: 'en-es-story-cafe',
          occurredAt: at(),
        },
      });
      expect(errorOf(story)).toEqual([404, 'NOT_FOUND']);
    } finally {
      await t.close();
    }
  });
});

describe('progresso, meta, teste de nível e histórias por curso', () => {
  it('separa os ids novos e não mistura en-es com en', async () => {
    const t = await startTestApp({ catalog: loadCatalog(allRoot) });
    try {
      const cookie = (await t.register('ana@example.com')).cookie!;
      for (const id of ['en', 'es-CO', 'en-es']) {
        const reply = await t.request('POST', '/progress/lessons', {
          cookie,
          body: await lessonEvent(t, id),
        });
        expect(reply.status).toBe(200);
      }

      const progress = async (course: string) =>
        progressResponseSchema.parse(
          (await t.request('GET', `/progress?course=${course}`, { cookie })).body,
        );
      expect(await progress('en')).toMatchObject({
        xp: 20,
        completedLessonIds: ['en-pre-a1-u01-l01'],
      });
      expect(await progress('es-CO')).toMatchObject({
        xp: 20,
        completedLessonIds: ['es-CO-pre-a1-u01-l01'],
      });
      expect(await progress('en-es')).toMatchObject({
        xp: 20,
        completedLessonIds: ['en-es-pre-a1-u01-l01'],
      });
      expect(await progress('pt-BR')).toMatchObject({ xp: 0, completedLessonIds: [] });

      for (const [course, days] of [
        ['en', 5],
        ['es-CO', 4],
        ['en-es', 2],
        ['pt-BR', 6],
      ] as const) {
        expect(
          (
            await t.request('PUT', '/progress/weekly-goal', {
              cookie,
              body: { course, days },
            })
          ).status,
        ).toBe(204);
      }
      for (const [course, days] of [
        ['en', 5],
        ['es-CO', 4],
        ['en-es', 2],
        ['pt-BR', 6],
      ] as const) {
        expect((await progress(course)).weeklyGoal).toBe(days);
      }

      const story = (course: string, storyId: string) =>
        t.request('POST', '/progress/stories', {
          cookie,
          body: { eventId: randomUUID(), course, storyId, occurredAt: at() },
        });
      expect(errorOf(await story('en-es', 'en-story-cafe'))).toEqual([404, 'NOT_FOUND']);
      expect((await story('en-es', 'en-es-story-cafe')).body.xpAwarded).toBe(10);
      expect((await story('en-es', 'en-es-story-cafe')).body.xpAwarded).toBe(0);
      expect((await story('en', 'en-story-cafe')).body.xpAwarded).toBe(10);

      for (const course of ['en-es', 'pt-BR'] as const) {
        const started = await t.request('POST', '/placement', {
          cookie,
          body: { course },
        });
        expect(started.status).toBe(200);
        const start = placementStartResponseSchema.parse(started.body);
        expect(start.question.questionId).toMatch(new RegExp(`^${course}-`));
        const answered = await t.request('POST', '/placement/answers', {
          cookie,
          body: {
            attemptId: start.attemptId,
            questionId: start.question.questionId,
            dontKnow: true,
          },
        });
        expect(answered.status).toBe(200);
        placementAnswerResponseSchema.parse(answered.body);
      }

      const exported = accountExportResponseSchema.parse(
        (await t.request('GET', '/account/export', { cookie })).body,
      );
      expect(exported.weeklyGoals).toEqual(
        expect.arrayContaining([
          { course: 'en-es', days: 2 },
          { course: 'pt-BR', days: 6 },
        ]),
      );
      expect(exported.reviewCards.map((card) => card.course)).toContain('en-es');
      expect(exported.events).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'placement', course: 'en-es' }),
          expect.objectContaining({ kind: 'placement', course: 'pt-BR' }),
        ]),
      );
    } finally {
      await t.close();
    }
  });

  it('mantém iguais os dados salvos de en e es-CO depois de reabrir o banco', async () => {
    const database = await createTestDatabase(true);
    const catalog = loadCatalog(allRoot);
    let cookie = '';
    try {
      const first = await startTestApp({ database, catalog });
      try {
        cookie = (await first.register('carla@example.com')).cookie!;
        for (const id of ['en', 'es-CO']) {
          expect(
            (
              await first.request('POST', '/progress/lessons', {
                cookie,
                body: await lessonEvent(first, id),
              })
            ).status,
          ).toBe(200);
        }
        await first.request('PUT', '/progress/weekly-goal', {
          cookie,
          body: { course: 'en', days: 5 },
        });
        await first.request('PUT', '/progress/weekly-goal', {
          cookie,
          body: { course: 'es-CO', days: 4 },
        });
      } finally {
        await first.close();
      }

      const second = await startTestApp({ database, catalog });
      try {
        const progress = async (course: string) =>
          progressResponseSchema.parse(
            (await second.request('GET', `/progress?course=${course}`, { cookie })).body,
          );
        expect(await progress('en')).toMatchObject({
          xp: 20,
          completedLessonIds: ['en-pre-a1-u01-l01'],
          weeklyGoal: 5,
        });
        expect(await progress('es-CO')).toMatchObject({
          xp: 20,
          completedLessonIds: ['es-CO-pre-a1-u01-l01'],
          weeklyGoal: 4,
        });
        expect(await progress('en-es')).toMatchObject({
          xp: 0,
          completedLessonIds: [],
          weeklyGoal: 3,
        });
      } finally {
        await second.close();
      }
    } finally {
      await database.drop();
    }
  });
});
