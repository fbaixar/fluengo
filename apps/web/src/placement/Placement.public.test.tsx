// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { makeDetail } from '../progress/testing.ts';

configure({ asyncUtilTimeout: 5000 });

const detail = makeDetail('en');
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('fluengo.language', 'pt-BR');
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

describe('teste de nível com troca de conta e público', () => {
  it('se a sessão nova é de outro público, mostra o aviso de público em vez de recomeçar no curso errado', async () => {
    const calls: { url: string; method: string; owner: string | null }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({
          url,
          method: init?.method ?? 'GET',
          owner: new Headers(init?.headers).get('x-fluengo-expected-user'),
        });
        if (url === '/api/courses/en') return json(detail);
        if (url === '/api/session') {
          return json({ user: { id: 'b', email: 'b@example.com', role: 'user' } });
        }
        if (url === '/api/placement') {
          return json({ error: { code: 'ACCOUNT_CHANGED', message: 'A conta mudou.' } }, 409);
        }
        return json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
      }),
    );

    open('/nivel/en');
    fireEvent.click(await screen.findByRole('button', { name: 'Fazer o teste' }));
    // A outra aba/entrada passa o idioma para o outro público enquanto o pedido falha.
    localStorage.setItem('fluengo.language', 'es-CO');
    fireEvent(
      window,
      new StorageEvent('storage', {
        key: 'fluengo.language',
        oldValue: 'pt-BR',
        newValue: 'es-CO',
      }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Este curso es para quienes hablan portugués' }),
    ).toBeTruthy();
    await waitFor(() => expect(calls.some((call) => call.url === '/api/session')).toBe(true));
    expect(screen.queryByRole('button', { name: 'Recomeçar o teste' })).toBeNull();
    expect(screen.queryByText(/Pergunta 1/)).toBeNull();
    const starts = calls.filter((call) => call.url === '/api/placement');
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ method: 'POST', owner: 'guest' });
    expect(calls.some((call) => call.url.includes('/placement/answers'))).toBe(false);
  });
});
