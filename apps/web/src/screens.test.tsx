// @vitest-environment jsdom
// Telas que falham ao carregar, progresso que não vem, título e foco, e a meta que não grava.
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';
import { createApi } from './api/client.ts';
import { guestSource } from './data/source.ts';
import { deviceSync } from './data/sync.ts';
import { guestStore } from './storage/guest.ts';
import { progressServer } from './testing/progressServer.ts';
import { courseDetail, lesson, version } from './testing/lesson.ts';
import { memoryStorage } from './testing/memory.ts';
import { ScreenBoundary } from './ui/ScreenBoundary.tsx';

vi.mock('./pages/Practice.tsx', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

configure({ asyncUtilTimeout: 5000 });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const open = (path: string, extra?: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      {extra && <Link to={extra}>ir</Link>}
      <App />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (url: string, init?: RequestInit) =>
        progressServer().handle(url, init) ??
        (url.includes('/stories') ? json({ stories: [] }) : json(courseDetail)),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('o pedaço de uma tela não carrega', () => {
  it('mostra a mensagem com a navegação, e as outras telas seguem', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    guestStore.setCourse('en');
    open('/praticar');
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Ninho' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Ovo do Flui' })).toBeTruthy();
  });

  const broken = (): never => {
    throw new Error('pedaço');
  };

  it('tentar de novo recarrega a página quando o site responde', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('sem rede'));
    const Broken = broken;
    render(
      <MemoryRouter>
        <ScreenBoundary path="/x" reload={reload}>
          <Broken />
        </ScreenBoundary>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText(/Ainda sem conexão/)).toBeTruthy();
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
  });
});

describe('progresso da conta que não vem', () => {
  let status = 500;
  const current = () => screen.getByRole('button', { name: /Atual/ }).getAttribute('data-lesson');
  beforeEach(() => {
    status = 500;
    localStorage.setItem('fluengo.user', 'u1');
    vi.mocked(fetch).mockImplementation(async (url) => {
      const path = String(url);
      if (path.endsWith('/session'))
        return json({ user: { id: 'u1', email: 'voce@example.com', role: 'user' } });
      if (path.includes('/progress?'))
        return status === 200
          ? json({
              course: 'en',
              level: 'pre-a1',
              xp: 20,
              studyDays: 1,
              weeklyGoal: 3,
              daysThisWeek: 1,
              completedLessonIds: [lesson.id],
              nextAchievements: [],
            })
          : json({}, 500);
      if (path.endsWith('/flui')) return json({}, 500);
      return json(courseDetail);
    });
  });

  it('abre a trilha, avisa e deixa tentar de novo', async () => {
    open('/curso/en');
    expect(await screen.findByText(/Não deu para carregar o seu progresso/)).toBeTruthy();
    status = 200;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(current()).toBe('en-pre-a1-u01-l02'));
    expect(screen.queryByText(/Não deu para carregar o seu progresso/)).toBeNull();
  });

  it('falha numa atualização mantém o progresso que já aparecia', async () => {
    status = 200;
    const fallback = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (!String(url).endsWith('/progress/sync')) return fallback(url, init);
      const { events } = JSON.parse(String(init!.body)) as { events: { eventId: string }[] };
      return json({ results: events.map(({ eventId }) => ({ eventId, status: 'applied' })) });
    });
    open('/curso/en');
    await waitFor(() => expect(current()).toBe('en-pre-a1-u01-l02'));
    status = 500;
    deviceSync.enqueue({
      kind: 'lessonCompleted',
      eventId: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
      lessonId: lesson.id,
      lessonVersion: version,
    });
    expect(await screen.findByText(/Não deu para carregar o seu progresso/)).toBeTruthy();
    expect(current()).toBe('en-pre-a1-u01-l02');
  });
});

describe('título e foco ao trocar de tela', () => {
  it.each([
    ['/ninho', 'Ninho'],
    ['/ninho/loja', 'Loja'],
    ['/historias', 'Histórias'],
    ['/praticar/revisao', 'Crie sua conta para revisar'],
    ['/praticar/jogo', 'Ligar pares'],
    ['/entrar', 'Entrar'],
  ])('%s', async (path, title) => {
    guestStore.setCourse('en');
    open('/curso/en', path);
    await screen.findByRole('navigation');
    // Na aplicação o link clicado sai junto com a tela; aqui ele fica fora dela.
    const go = screen.getByRole('link', { name: 'ir' });
    fireEvent.click(go);
    go.blur();
    await waitFor(() => expect(document.title).toBe(`${title} · Fluengo`));
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.title).toBe(`${title} · Fluengo`);
    expect(document.activeElement?.closest('main')).toBeTruthy();
  });
});

describe('meta semanal do visitante', () => {
  it('só diz salva se o servidor confirmar', async () => {
    const device = {
      visit: () => '11111111-1111-4111-8111-111111111111',
      ready: async () => true,
      renew: async () => true,
      recover: async () => true,
    };
    const api = createApi(async () => json({}, 500), device);
    const source = guestSource(api, deviceSync, device, memoryStorage());
    await expect(source.saveWeeklyGoal('en', 5)).rejects.toThrow();
  });
});
