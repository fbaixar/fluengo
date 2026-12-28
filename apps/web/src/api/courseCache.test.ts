// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { guestStore } from '../storage/guest.ts';
import { courseDetail, version } from '../testing/lesson.ts';
import { loadCourse } from './courseCache.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cache de curso', () => {
  it('guarda só o conteúdo público do curso, nunca dado de aluno', async () => {
    localStorage.setItem('fluengo.user', 'a');
    guestStore.completeLesson({
      course: 'en',
      lessonId: 'en-pre-a1-u01-l01',
      lessonVersion: version,
      units: [],
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(courseDetail)),
    );
    const loaded = await loadCourse('en');
    expect(loaded).toEqual(courseDetail);
    const raw = localStorage.getItem('fluengo.course.v1.en')!;
    const cached = JSON.parse(raw) as Record<string, unknown>;
    expect(Object.keys(cached).sort()).toEqual(['course', 'units']);
    expect(cached).toEqual(courseDetail);
    expect(raw).not.toContain('fluengo.user');
    expect(raw).not.toContain('completedLessonIds');
    expect(raw).not.toContain('eventId');
    expect(raw).not.toContain('@example.com');

    // Mexer no progresso de quem estuda não altera o que ficou em cache.
    guestStore.setWeeklyGoal('en', 5);
    guestStore.recordAnswer({
      lessonId: 'en-pre-a1-u01-l01',
      lessonVersion: version,
      stepId: 's01',
      answer: { type: 'type', text: 'hello' },
    });
    expect(localStorage.getItem('fluengo.course.v1.en')).toBe(raw);
  });

  it('sem conexão usa o curso em cache e ignora cache estragado', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(courseDetail)),
    );
    await loadCourse('en');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('sem rede'))),
    );
    expect(await loadCourse('en')).toEqual(courseDetail);

    localStorage.setItem('fluengo.course.v1.en', '{estragado');
    await expect(loadCourse('en')).rejects.toMatchObject({ kind: 'offline' });
  });
});
