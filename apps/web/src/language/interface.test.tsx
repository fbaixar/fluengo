// @vitest-environment jsdom
import type {
  Course,
  CourseDetail,
  CourseId,
  Lesson,
  Story,
  StorySummary,
  Unit,
} from '@fluengo/contracts';
import { guestStore } from '../storage/guest.ts';

import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { it, afterEach, vi, expect } from 'vitest';
import { App } from '../App.tsx';

const courses = import.meta.glob('../../../../content/*/course.json', {
  eager: true,
  import: 'default',
}) as Record<string, Course>;
const units = import.meta.glob('../../../../content/*/*/*/unit.json', {
  eager: true,
  import: 'default',
}) as Record<string, Unit>;
const lessons = import.meta.glob('../../../../content/*/*/*/lesson-*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Lesson>;
const stories = import.meta.glob('../../../../content/*/stories/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Story>;
const allCourses = Object.values(courses);
const allUnits = Object.values(units);
const allLessons = Object.values(lessons);
const allStories = Object.values(stories);
const lessonsById = new Map(allLessons.map((lesson) => [lesson.id, lesson]));
const storiesById = new Map(allStories.map((story) => [story.id, story]));
const unitOrder = new Map(allUnits.map((unit) => [unit.id, unit.order]));
const courseById = new Map(allCourses.map((course) => [course.id, course]));
const details = Object.fromEntries(
  allCourses.map((course) => [
    course.id,
    {
      course,
      units: allUnits
        .filter((unit) => unit.course === course.id)
        .sort(
          (a, b) =>
            course.levels.indexOf(a.level) - course.levels.indexOf(b.level) || a.order - b.order,
        )
        .map((unit) => ({
          ...unit,
          lessons: unit.lessons.map((id) => {
            const lesson = lessonsById.get(id)!;
            const { order, title, goal, minutes, review } = lesson;
            return { id, order, title, goal, minutes, review };
          }),
        })),
    } satisfies CourseDetail,
  ]),
) as Record<CourseId, CourseDetail>;
const summaries = (courseId: CourseId): StorySummary[] => {
  const course = courseById.get(courseId)!;
  return allStories
    .filter((story) => story.course === courseId)
    .sort(
      (a, b) =>
        course.levels.indexOf(a.level) - course.levels.indexOf(b.level) ||
        (unitOrder.get(a.fromUnitId) ?? 0) - (unitOrder.get(b.fromUnitId) ?? 0) ||
        a.id.localeCompare(b.id, 'en'),
    )
    .map(({ id, level, fromUnitId, title, summary, minutes, review }) => ({
      id,
      level,
      fromUnitId,
      title,
      summary,
      minutes,
      review,
    }));
};
const version = 'a'.repeat(64);
const json = (body: unknown) => Response.json(body);
const portuguese =
  /você|senha|criar|ninho|loja|praticar|histórias|começar|tentar de novo|carregando|não|voltar|escolha|trilha|lição|inglês|revisão|história|carinho|semente|expressão|próxima|estudo|ovo do Flui|concluída|concluído|disponível|língua|usuário|dúvida|também|obrigado/i;

function mockApi(user: object | null = null) {
  return vi.fn(async (input: string) => {
    const url = String(input);
    const lesson = url.match(/\/api\/lessons\/([^/?]+)/);
    if (lesson) return json({ lesson: lessonsById.get(lesson[1]!)!, version });
    const story = url.match(/\/api\/stories\/([^/?]+)/);
    if (story) return json({ story: storiesById.get(story[1]!)!, version });
    if (url.startsWith('/api/courses?from=')) {
      const from = new URL(url, 'http://x').searchParams.get('from');
      return json({ courses: allCourses.filter((course) => course.from === from) });
    }
    const list = url.match(/\/api\/courses\/([^/?]+)\/stories/);
    if (list) return json({ stories: summaries(list[1] as CourseId) });
    const detail = url.match(/\/api\/courses\/([^/?]+)$/);
    if (detail) return json(details[detail[1] as CourseId]!);
    if (url.endsWith('/conversation/status')) {
      return json({ enabled: true, maxTurns: 20, maxSeconds: 300 });
    }
    if (url.endsWith('/session')) return json({ user });
    return json({ courses: [] });
  });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const ana = { id: 'u1', email: 'ana@example.com', role: 'user' };
const needAccount = (path: string) => /licao|revisao|conversa$|historias\/./.test(path);

it.each([
  '/',
  '/idiomas',
  '/entrar',
  '/criar-conta',
  '/recuperar-senha',
  '/perfil',
  '/ninho',
  '/ninho/loja',
  '/curso/en-es',
  '/curso/en-es/licao/en-es-pre-a1-u01-l01',
  '/nivel/en-es',
  '/praticar/revisao',
  '/praticar/jogo',
  '/praticar',
  '/conversa',
  '/historias',
  '/historias/en-es-story-good-night-samira',
  '/nao-existe',
  'conta /curso/en-es/licao/en-es-a1-u01-l01',
  'conta /praticar/revisao',
  'conta /conversa',
  'conta /historias/en-es-story-good-night-samira',
])('interface em espanhol %s', async (name) => {
  const path = name.replace('conta ', '');
  const account = name !== path;
  localStorage.setItem('fluengo.language', 'es-CO');
  if (account) localStorage.setItem('fluengo.user', ana.id);
  guestStore.setCourse('en-es');
  vi.stubGlobal('fetch', mockApi(account ? ana : null));
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  await waitFor(
    () => {
      expect(document.querySelector('h1,main button,main a')).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/Preparando…|Cargando…/);
    },
    {
      timeout: 5000,
    },
  );
  expect(document.documentElement.lang).toBe('es-CO');
  const open = account || path.endsWith('pre-a1-u01-l01');
  if (needAccount(path))
    expect(document.body.textContent?.includes('Crear cuenta gratis')).toBe(!open);
  if (path === '/idiomas')
    expect(fetch).toHaveBeenCalledWith(
      '/api/courses?from=es-CO',
      expect.objectContaining({ headers: expect.objectContaining({ 'Accept-Language': 'es-CO' }) }),
    );
  const labels = Array.from(document.querySelectorAll('[aria-label],[alt],[title]'), (node) =>
    ['aria-label', 'alt', 'title'].map((key) => node.getAttribute(key)).join(' '),
  );
  expect([document.title, document.body.textContent, ...labels].join(' ')).not.toMatch(portuguese);
});

const courseQuotes = new Set(
  Object.values(
    import.meta.glob('../../../../content/pt-BR/**/*.json', {
      eager: true,
      query: '?raw',
      import: 'default',
    }) as Record<string, string>,
  ).flatMap((file) => file.match(/«[^»]*»/g) ?? []),
);
it.each([
  '/curso/pt-BR',
  '/curso/pt-BR/licao/pt-BR-pre-a1-u01-l01',
  '/historias',
  '/historias/pt-BR-story-a-consulta-e-amanha',
])('curso real de português só mostra português no conteúdo em %s', async (path) => {
  localStorage.setItem('fluengo.language', 'es-CO');
  localStorage.setItem('fluengo.user', ana.id);
  guestStore.setCourse('pt-BR');
  vi.stubGlobal('fetch', mockApi(ana));
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  await waitFor(
    () => {
      expect(document.querySelector('h1,main button,main a')).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/Preparando…|Cargando…/);
    },
    { timeout: 5000 },
  );
  const chrome = document.body.cloneNode(true) as HTMLElement;
  for (const content of chrome.querySelectorAll('[lang="pt-BR"]')) content.remove();
  const labels = Array.from(chrome.querySelectorAll('[aria-label],[alt],[title]'), (node) =>
    ['aria-label', 'alt', 'title'].map((key) => node.getAttribute(key)).join(' '),
  );
  expect([document.title, ...labels].join(' ')).not.toMatch(portuguese);
  // Os textos do curso citam o português entre «aspas»: só essas citações saem da conta.
  const interfaceOnly = (chrome.textContent ?? '').replace(/«[^»]*»/g, (quote) =>
    courseQuotes.has(quote) ? '' : quote,
  );
  expect(interfaceOnly).not.toMatch(portuguese);
});

it('troca texto, título, idioma e cabeçalho da API na mesma aba', async () => {
  localStorage.setItem('fluengo.language', 'pt-BR');
  const send = vi.fn(async () => Response.json({ courses: [] }));
  vi.stubGlobal('fetch', send);
  render(
    <MemoryRouter initialEntries={['/idiomas']}>
      <App />
    </MemoryRouter>,
  );
  await waitFor(() => expect(document.title).toBe('O que você quer aprender? · Fluengo'));
  expect(send).toHaveBeenCalledWith(
    '/api/courses?from=pt-BR',
    expect.objectContaining({ headers: { 'Accept-Language': 'pt-BR' } }),
  );
  fireEvent(window, new StorageEvent('storage', { key: 'fluengo.language', newValue: 'es-CO' }));
  await waitFor(() => expect(document.title).toBe('¿Qué quieres aprender? · Fluengo'));
  expect(document.documentElement.lang).toBe('es-CO');
  await waitFor(() =>
    expect(document.body.textContent).toContain('Puedes cambiar cuando quieras.'),
  );
  expect(send).toHaveBeenCalledWith(
    '/api/courses?from=es-CO',
    expect.objectContaining({ headers: expect.objectContaining({ 'Accept-Language': 'es-CO' }) }),
  );
});
