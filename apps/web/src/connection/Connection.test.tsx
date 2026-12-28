// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { ActivityGate } from './ConnectionGate.tsx';
import { ConnectionProvider } from './ConnectionProvider.tsx';
import { OfflineScreen } from './ConnectionScreen.tsx';
import { createConnection, type Connection } from './connection.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount((value) => value + 1)}>
      contar {count}
    </button>
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((ok) => (resolve = ok));
  return { promise, resolve };
}

function withProvider(store: Connection, child: ReactNode) {
  return (
    <MemoryRouter>
      <ConnectionProvider connection={store}>{child}</ConnectionProvider>
    </MemoryRouter>
  );
}

describe('tela sem internet', () => {
  it('mostra o Flui, Sem internet e Tentar de novo, e volta pela confirmação do servidor', async () => {
    let answer = false;
    const store = createConnection({
      probe: async () => answer,
      probeOnStart: true,
      minProbeGapMs: 0,
      retryDelaysMs: [60_000],
      heartbeatMs: 60_000,
    });
    render(withProvider(store, <OfflineScreen />));
    expect(await screen.findByRole('heading', { name: 'Sem internet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Interagir com o Flui' })).toBeTruthy();
    expect(screen.getByText(/Quando a internet voltar, o site abre sozinho/)).toBeTruthy();

    answer = true;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(store.getState().status).toBe('online'));
  });

  it('usa os textos em espanhol quando o idioma é es-CO', async () => {
    localStorage.setItem('fluengo.language', 'es-CO');
    const store = createConnection({
      probe: async () => false,
      probeOnStart: true,
      minProbeGapMs: 0,
      retryDelaysMs: [60_000],
      heartbeatMs: 60_000,
    });
    render(withProvider(store, <OfflineScreen />));
    expect(await screen.findByRole('heading', { name: 'Sin internet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy();
  });

  it('usa espanhol pela sugestão do navegador mesmo sem idioma salvo, antes de qualquer pedido', async () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-CO', 'pt-BR']);
    const store = createConnection({
      probe: async () => false,
      probeOnStart: true,
      minProbeGapMs: 0,
      retryDelaysMs: [60_000],
      heartbeatMs: 60_000,
    });
    render(withProvider(store, <OfflineScreen />));
    expect(await screen.findByRole('heading', { name: 'Sin internet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy();
    expect(screen.getByRole('main').getAttribute('lang')).toBe('es-CO');
    expect(localStorage.getItem('fluengo.language')).toBeNull();
  });

  it('servidor fora do ar em espanhol sem idioma salvo', async () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-CO']);
    const store = createConnection({
      probe: async () => 'server' as const,
      probeOnStart: true,
      confirmDelayMs: 0,
      minProbeGapMs: 0,
      retryDelaysMs: [60_000],
      heartbeatMs: 60_000,
    });
    render(withProvider(store, <OfflineScreen />));
    expect(await screen.findByRole('heading', { name: 'Servidor no disponible' })).toBeTruthy();
    expect(screen.getByRole('main').getAttribute('lang')).toBe('es-CO');
  });

  it.each([
    ['pt-BR', 'Servidor indisponível', /servidor do Fluengo não está respondendo/],
    ['es-CO', 'Servidor no disponible', /servidor de Fluengo no está respondiendo/],
  ])(
    'servidor fora do ar tem aviso próprio em %s, sem falar que a internet caiu',
    async (language, title, body) => {
      localStorage.setItem('fluengo.language', language);
      const store = createConnection({
        probe: async () => 'server' as const,
        probeOnStart: true,
        confirmDelayMs: 0,
        minProbeGapMs: 0,
        retryDelaysMs: [60_000],
        heartbeatMs: 60_000,
      });
      render(withProvider(store, <OfflineScreen />));
      expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
      expect(screen.getByText(body)).toBeTruthy();
      expect(screen.queryByText(/Sem internet|Sin internet|internet caiu/i)).toBeNull();
    },
  );
});

describe('abertura lenta', () => {
  it('mostra que está conectando enquanto a API lenta ainda não respondeu', async () => {
    vi.stubEnv('PROD', true);
    localStorage.setItem('fluengo.language', 'pt-BR');
    const health = deferred<Response>();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('/api/health')) return health.promise;
        return new Response(JSON.stringify({ user: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Conectando…')).toBeTruthy();
    health.resolve(
      new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Um novo idioma começa com um oi.' }),
    ).toBeTruthy();
  });

  it('abre conectando em espanhol pela sugestão do navegador sem pedir sessão antes', async () => {
    vi.stubEnv('PROD', true);
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-CO']);
    const health = deferred<Response>();
    const asked: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        asked.push(String(input));
        if (String(input).endsWith('/api/health')) return health.promise;
        return new Response(JSON.stringify({ user: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Conectando…')).toBeTruthy();
    expect(screen.getByRole('main').getAttribute('lang')).toBe('es-CO');
    expect(asked).toEqual(['/api/health']);
    health.resolve(
      new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  });
});

describe('abrir o site sem servidor', () => {
  it('mostra Sem internet em produção e abre o site quando o servidor confirma', async () => {
    vi.stubEnv('PROD', true);
    localStorage.setItem('fluengo.language', 'pt-BR');
    let online = false;
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/api/health')) {
          if (!online) throw new TypeError('Failed to fetch');
          return json({ status: 'ok' });
        }
        return json({ user: null });
      }),
    );
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Sem internet' })).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 300));
    online = true;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(
      await screen.findByRole('heading', { name: 'Um novo idioma começa com um oi.' }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Sem internet' })).toBeNull();
  });

  it('abre Sem internet em espanhol pela sugestão do navegador, sem pedir sessão', async () => {
    vi.stubEnv('PROD', true);
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-CO']);
    const asked: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        asked.push(String(input));
        throw new TypeError('Failed to fetch');
      }),
    );
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Sin internet' })).toBeTruthy();
    expect(screen.getByRole('main').getAttribute('lang')).toBe('es-CO');
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy();
    expect(localStorage.getItem('fluengo.language')).toBeNull();
    expect(asked).toEqual(['/api/health']);
  });
});

describe('atividade com conexão', () => {
  it('pausa com aviso quando a conexão cai, bloqueia toques e continua do mesmo ponto', async () => {
    const store = createConnection({
      probe: async () => true,
      heartbeatMs: 60_000,
      retryDelaysMs: [60_000],
    });
    render(
      withProvider(
        store,
        <ActivityGate>
          <Counter />
        </ActivityGate>,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'contar 0' }));
    expect(screen.getByRole('button', { name: 'contar 1' })).toBeTruthy();

    act(() => store.report(false));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Sem internet' })).toBeTruthy();
    expect(screen.getByText(/Sua atividade está pausada/)).toBeTruthy();
    expect(screen.getByText(/O que você já respondeu fica guardado/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'contar 1', hidden: true }));
    expect(screen.getByRole('button', { name: 'contar 1', hidden: true })).toBeTruthy();

    act(() => store.report(true));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'contar 1' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'contar 1' }));
    expect(screen.getByRole('button', { name: 'contar 2' })).toBeTruthy();
  });

  it('pausa com aviso próprio de servidor quando o servidor não responde', async () => {
    const store = createConnection({
      probe: async () => 'server' as const,
      minProbeGapMs: 0,
      confirmDelayMs: 0,
      retryDelaysMs: [60_000],
      heartbeatMs: 60_000,
    });
    render(
      withProvider(
        store,
        <ActivityGate>
          <Counter />
        </ActivityGate>,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'contar 0' }));
    act(() => {
      void store.check(true);
    });
    expect(await screen.findByRole('heading', { name: 'Servidor indisponível' })).toBeTruthy();
    expect(screen.getByText(/servidor do Fluengo não está respondendo/)).toBeTruthy();
    expect(screen.queryByText(/Sem internet|internet caiu/i)).toBeNull();
  });

  it('exige conexão para começar algo novo e libera sozinho quando ela volta', async () => {
    let answer = false;
    const store = createConnection({
      probe: async () => answer,
      probeOnStart: true,
      minProbeGapMs: 0,
      retryDelaysMs: [60_000],
      heartbeatMs: 60_000,
    });
    render(
      withProvider(
        store,
        <ActivityGate>
          <Counter />
        </ActivityGate>,
      ),
    );
    expect(await screen.findByRole('heading', { name: 'Sem internet' })).toBeTruthy();
    expect(screen.getByText(/Para começar uma atividade nova/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'contar 0' })).toBeNull();

    answer = true;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('button', { name: 'contar 0' })).toBeTruthy();
  });
});
