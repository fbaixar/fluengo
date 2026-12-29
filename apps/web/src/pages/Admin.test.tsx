// @vitest-environment jsdom
import type { AdminQueueResponse } from '@fluengo/contracts';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider, useSession } from '../data/session.tsx';
import { AdminPage } from './Admin.tsx';

interface Call {
  path: string;
  url: string;
  method: string;
  body: Record<string, unknown> | undefined;
  headers: Headers;
}

let calls: Call[];
let role: 'admin' | 'user' = 'admin';
let queue: AdminQueueResponse;
let queueError: { code: string; status: number } | undefined;
let actionError: { code: string; status: number } | undefined;
let gate: Promise<void> | undefined;
let gatePath: string | undefined;
const errorId = '11111111-1111-4111-8111-111111111111';
const postKeep = '22222222-2222-4222-8222-222222222222';
const postRemove = '33333333-3333-4333-8333-333333333333';

beforeEach(() => {
  calls = [];
  role = 'admin';
  queueError = undefined;
  actionError = undefined;
  gate = undefined;
  gatePath = undefined;
  queue = {
    errors: [
      {
        id: errorId,
        course: 'en',
        lessonId: 'en-pre-a1-u01-l01',
        stepId: 'passo-1',
        kind: 'translation',
        note: 'Trocou a tradução',
        createdAt: '2026-12-29T12:00:00.000Z',
        outdated: true,
      },
    ],
    posts: [
      {
        id: postKeep,
        lessonId: 'en-pre-a1-u01-l01',
        text: 'Mensagem boa',
        createdAt: '2026-12-29T12:00:00.000Z',
        hidden: false,
        reasons: ['spam'],
      },
      {
        id: postRemove,
        lessonId: 'en-pre-a1-u01-l02',
        text: 'Mensagem ruim',
        createdAt: '2026-12-29T12:00:00.000Z',
        hidden: true,
        reasons: ['offensive', 'personal-data'],
      },
    ],
  };
  localStorage.clear();
  localStorage.setItem('fluengo.language', 'pt-BR');
  localStorage.setItem('fluengo.user', 'conta-1');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), 'http://site').pathname.replace(/^\/api/, '');
      const call: Call = {
        path,
        url: String(input),
        method: init?.method ?? 'GET',
        body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined,
        headers: new Headers(init?.headers),
      };
      calls.push(call);
      if (gate && path === gatePath) await gate;
      if (path === '/session')
        return Response.json({
          user: { id: 'conta-1', email: 'voce@example.com', role },
        });
      if (path === '/device/registration')
        return Response.json({
          deviceId: '55555555-5555-4555-8555-555555555555',
          visit: '55555555-5555-4555-8555-555555555555',
        });
      if (path === '/admin/queue' && call.method === 'GET') {
        if (queueError)
          return Response.json(
            { error: { code: queueError.code, message: 'x' } },
            { status: queueError.status },
          );
        return Response.json(queue);
      }
      if (path === `/admin/errors/${errorId}` && call.method === 'DELETE') {
        if (actionError)
          return Response.json(
            { error: { code: actionError.code, message: 'x' } },
            { status: actionError.status },
          );
        return new Response(null, { status: 204 });
      }
      if (path.startsWith('/admin/posts/') && call.method === 'POST') {
        if (actionError)
          return Response.json(
            { error: { code: actionError.code, message: 'x' } },
            { status: actionError.status },
          );
        return new Response(null, { status: 204 });
      }
      if (path === '/flui') return new Response(null, { status: 500 });
      return new Response(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Who() {
  const { user } = useSession();
  return <span data-testid="who">{user?.role ?? 'none'}</span>;
}

describe('painel', () => {
  it('admin vê avisos e mensagens e resolve cada um', async () => {
    render(
      <MemoryRouter>
        <SessionProvider>
          <AdminPage />
        </SessionProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Trocou a tradução')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeTruthy();
    expect(screen.getByText(/A lição mudou depois do aviso\./)).toBeTruthy();
    expect(screen.getByText('Mensagem boa')).toBeTruthy();
    expect(screen.getByText(/2 denúncias: Ofensiva, Dados pessoais/)).toBeTruthy();
    expect(screen.getByText('Oculta até a revisão.')).toBeTruthy();
    const lesson = screen.getByRole('link', { name: 'Abrir a lição' });
    expect(lesson.getAttribute('href')).toBe('/curso/en/licao/en-pre-a1-u01-l01');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(await screen.findByText('Aviso fechado.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Trocou a tradução')).toBeNull());
    const close = calls.find((call) => call.path === `/admin/errors/${errorId}`);
    expect(close?.method).toBe('DELETE');
    expect(close?.headers.get('x-fluengo-expected-user')).toBe('conta-1');

    fireEvent.click(screen.getAllByRole('button', { name: 'Manter' })[0]!);
    expect(await screen.findByText('Mensagem mantida.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Mensagem boa')).toBeNull());
    const keep = calls.find((call) => call.path === `/admin/posts/${postKeep}`);
    expect(keep?.body).toEqual({ action: 'keep', createdAt: '2026-12-29T12:00:00.000Z' });
    expect(keep?.headers.get('x-fluengo-expected-user')).toBe('conta-1');

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(screen.getByText('Remover esta mensagem? Ela deixará de aparecer.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByText('Mensagem ruim')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(await screen.findByText('Mensagem removida.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Mensagem ruim')).toBeNull());
    const remove = calls.find((call) => call.path === `/admin/posts/${postRemove}`);
    expect(remove?.body).toEqual({ action: 'remove', createdAt: '2026-12-29T12:00:00.000Z' });
  });

  it('para quem não é admin mostra não encontrado e não busca a fila', async () => {
    role = 'user';
    render(
      <MemoryRouter>
        <SessionProvider>
          <AdminPage />
          <Who />
        </SessionProvider>
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' }),
    ).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('who').textContent).toBe('user'));
    expect(screen.queryByRole('heading', { name: 'Painel' })).toBeNull();
    expect(calls.some((call) => call.path === '/admin/queue')).toBe(false);
  });

  it('desliga todos os botões enquanto um aviso é tratado', async () => {
    queue.errors.push({
      ...queue.errors[0]!,
      id: '44444444-4444-4444-8444-444444444444',
      lessonId: 'en-pre-a1-u01-l02',
      note: 'Outro aviso',
    });
    let release!: () => void;
    gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    gatePath = `/admin/errors/${errorId}`;
    render(
      <MemoryRouter>
        <SessionProvider>
          <AdminPage />
        </SessionProvider>
      </MemoryRouter>,
    );
    await screen.findByText('Trocou a tradução');
    fireEvent.click(screen.getAllByRole('button', { name: 'Fechar aviso' })[0]!);
    await waitFor(() =>
      expect(
        (screen.getAllByRole('button', { name: 'Fechar aviso' }) as HTMLButtonElement[]).every(
          (button) => button.disabled,
        ),
      ).toBe(true),
    );
    for (const name of ['Manter', 'Remover'])
      for (const button of screen.getAllByRole('button', { name }) as HTMLButtonElement[])
        expect(button.disabled).toBe(true);
    release();
    expect(await screen.findByText('Aviso fechado.')).toBeTruthy();
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Fechar aviso' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
  });

  it('desliga os outros botões enquanto uma mensagem é tratada', async () => {
    let release!: () => void;
    gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    gatePath = `/admin/posts/${postKeep}`;
    render(
      <MemoryRouter>
        <SessionProvider>
          <AdminPage />
        </SessionProvider>
      </MemoryRouter>,
    );
    await screen.findByText('Mensagem boa');
    fireEvent.click(screen.getAllByRole('button', { name: 'Manter' })[0]!);
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Fechar aviso' }) as HTMLButtonElement).disabled,
      ).toBe(true),
    );
    for (const name of ['Manter', 'Remover'])
      for (const button of screen.getAllByRole('button', { name }) as HTMLButtonElement[])
        expect(button.disabled).toBe(true);
    release();
    expect(await screen.findByText('Mensagem mantida.')).toBeTruthy();
  });

  it('com sessão vencida ao carregar oferece entrar de novo', async () => {
    queueError = { code: 'UNAUTHENTICATED', status: 401 };
    render(
      <MemoryRouter>
        <SessionProvider>
          <AdminPage />
        </SessionProvider>
      </MemoryRouter>,
    );
    expect((await screen.findByText(/Sua sessão terminou\./)).closest('[role=alert]')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Entrar de novo' }).getAttribute('href')).toBe(
      '/entrar',
    );
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });

  it('com sessão vencida ao fechar aviso oferece entrar de novo', async () => {
    actionError = { code: 'UNAUTHENTICATED', status: 401 };
    render(
      <MemoryRouter>
        <SessionProvider>
          <AdminPage />
        </SessionProvider>
      </MemoryRouter>,
    );
    await screen.findByText('Trocou a tradução');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect((await screen.findByText(/Sua sessão terminou\./)).closest('[role=alert]')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Entrar de novo' }).getAttribute('href')).toBe(
      '/entrar',
    );
  });

  it('sem conta também mostra não encontrado e não busca a fila', async () => {
    localStorage.removeItem('fluengo.user');
    render(
      <MemoryRouter>
        <SessionProvider>
          <AdminPage />
        </SessionProvider>
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' }),
    ).toBeTruthy();
    expect(calls.some((call) => call.path === '/admin/queue')).toBe(false);
  });
});
