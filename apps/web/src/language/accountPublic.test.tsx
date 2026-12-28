// @vitest-environment jsdom
import type { CourseId } from '@fluengo/contracts';
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { makeDetail } from '../progress/testing.ts';
import { guestStore } from '../storage/guest.ts';

configure({ asyncUtilTimeout: 5000 });

const courses = ['en', 'es-CO', 'en-es', 'pt-BR'] as const;
const details = Object.fromEntries(courses.map((id) => [id, makeDetail(id)])) as Record<
  CourseId,
  ReturnType<typeof makeDetail>
>;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const progress = (course: CourseId, completedLessonIds: string[]) => ({
  course,
  level: 'pre-a1',
  xp: 10,
  studyDays: 1,
  weeklyGoal: 3,
  daysThisWeek: 1,
  completedLessonIds,
  nextAchievements: [],
});

const summaryFor = (user: string) => ({
  xp: user === 'a' ? 777 : 20,
  seeds: 0,
  studyDays: 1,
  daysThisWeek: 1,
  stage: 'ovo',
  courses:
    user === 'a'
      ? [progress('en', ['en-pre-a1-u01-l01'])]
      : [progress('pt-BR', ['pt-BR-pre-a1-u01-l01'])],
});

function apiMock(onCall?: (url: string, init?: RequestInit) => void) {
  const current = () => localStorage.getItem('fluengo.user') ?? 'b';
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    onCall?.(url, init);
    if (url.endsWith('/api/session')) {
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { email: string };
        const id = body.email.split('@')[0]!;
        return json({
          user: { id, email: `${id}@example.com`, role: 'user' },
        });
      }
      const id = current();
      return json({ user: { id, email: `${id}@example.com`, role: 'user' } });
    }
    if (url === '/api/progress/summary') return json(summaryFor(current()));
    if (url.startsWith('/api/progress?course=')) {
      const course = decodeURIComponent(url.split('course=')[1]!) as CourseId;
      const done =
        current() === 'a'
          ? course === 'en'
            ? ['en-pre-a1-u01-l01']
            : []
          : current() === 'b' && course === 'pt-BR'
            ? ['pt-BR-pre-a1-u01-l01']
            : [];
      return json(progress(course, done));
    }
    if (url.startsWith('/api/courses?from=')) {
      const from = new URL(url, 'http://x').searchParams.get('from');
      return json({
        courses: courses.map((id) => details[id].course).filter((course) => course.from === from),
      });
    }
    const match = url.match(/^\/api\/courses\/([^/?]+)$/);
    if (match) {
      const id = decodeURIComponent(match[1]!) as CourseId;
      return json(details[id]);
    }
    return json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
  });
}

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('troca de conta e público', () => {
  it('B entra em outra aba com curso do outro público deixado por A: não vê A e cai no curso começado de B', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    localStorage.setItem('fluengo.user', 'a');
    guestStore.setCourse('en');
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      apiMock((url) => calls.push(url)),
    );
    open('/perfil');
    expect(await screen.findByText(/a@example\.com/)).toBeTruthy();
    await screen.findByRole('heading', { name: 'Seu progresso' });
    expect(guestStore.course()).toBe('en');

    act(() => {
      localStorage.setItem('fluengo.language', 'es-CO');
      localStorage.setItem('fluengo.user', 'b');
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'fluengo.language',
          oldValue: 'pt-BR',
          newValue: 'es-CO',
        }),
      );
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'fluengo.user', oldValue: 'a', newValue: 'b' }),
      );
    });

    await waitFor(() => expect(guestStore.course()).toBe('pt-BR'));
    expect(await screen.findByText(/b@example\.com/)).toBeTruthy();
    expect(screen.queryByText(/a@example\.com/)).toBeNull();
    expect(screen.queryByRole('heading', { name: /Este curso/ })).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Tu progreso' })).toBeTruthy();
    expect(localStorage.getItem('fluengo.language')).toBe('es-CO');
    expect(calls.some((url) => url.includes('/api/courses?from=es-CO'))).toBe(true);
    expect(calls.some((url) => url.endsWith('/api/progress?course=en'))).toBe(false);
  });

  it('B entra na mesma aba com curso do outro público salvo por A e, sem curso começado, não fica preso', async () => {
    localStorage.setItem('fluengo.language', 'es-CO');
    guestStore.setCourse('en');
    vi.stubGlobal('fetch', apiMock());
    open('/entrar');
    fireEvent.change(await screen.findByLabelText('Correo electrónico'), {
      target: { value: 'c@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'segredo123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

    await waitFor(() => expect(localStorage.getItem('fluengo.user')).toBe('c'));
    await waitFor(() => expect(guestStore.course()).toBeUndefined());
    expect(await screen.findByText(/c@example\.com/)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Perfil' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Este curso/ })).toBeNull();
    expect(localStorage.getItem('fluengo.language')).toBe('es-CO');
  });
});
