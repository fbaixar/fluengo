// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';
import { guestStore } from './storage/guest.ts';
import { completeLesson } from './testing/guest.ts';
import { progressServer } from './testing/progressServer.ts';
import { courseDetail, lesson, version } from './testing/lesson.ts';

// As telas chegam sob demanda: a primeira carga de cada uma pode passar de 1 s no CI.
configure({ asyncUtilTimeout: 5000 });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
let server = progressServer();
const hatch = () => {
  server.state.completed.en = [lesson.id];
};
const title = (name: string) => screen.findByRole('heading', { level: 1, name });

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('fluengo.language', 'pt-BR');
  server = progressServer();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const progress = server.handle(url, init);
      if (progress) return progress;
      if (url.includes('/stories')) return json({ stories: [] });
      return json(courseDetail);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('rotas do site', () => {
  it('mostra a navegação fixa com os seis destinos, sempre com rótulo', async () => {
    guestStore.setCourse('en');
    open('/curso/en');
    const nav = await screen.findByRole('navigation', { name: 'Principal' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Trilha', 'Praticar', 'Histórias', 'Ninho', 'Ranking', 'Perfil']);
  });

  it('a trilha é a floresta, com o filhote e a lição interrompida como atual', async () => {
    hatch();
    localStorage.setItem('fluengo.stage.guest', 'filhote');
    guestStore.setCourse('en');
    open('/curso/en');
    expect(await title('Trilha')).toBeTruthy();
    const current = screen.getByRole('button', { name: /Atual · Continuar/ });
    expect(current.getAttribute('data-lesson')).toBe('en-pre-a1-u01-l02');
    expect(document.querySelector('.ff-pet svg')).toBeTruthy();
    expect(screen.getByRole('link', { name: /teste de nível/ })).toBeTruthy();
  });

  it('o perfil mostra o progresso e salva a meta semanal', async () => {
    guestStore.setCourse('en');
    open('/perfil');
    expect(await title('Seu progresso')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '5 dias por semana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar meta' }));
    expect(await screen.findByText('Meta salva.')).toBeTruthy();
    expect(await screen.findByText('0 de 5 dias nesta semana')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Entrar/ })).toBeTruthy();
  });

  it('tira a navegação durante a lição', async () => {
    vi.mocked(fetch).mockImplementation(
      async (url) =>
        server.handle(String(url)) ??
        server.handle(String(url)) ??
        json(String(url).includes('/lessons/') ? { lesson, version } : courseDetail),
    );
    open(`/curso/en/licao/${lesson.id}`);
    await screen.findByRole('heading', { name: 'Nova expressão' });
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('abre o ninho do visitante pela API, como visitante', async () => {
    open('/ninho');
    expect(await title('Ovo do Flui')).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith(
      '/api/flui',
      expect.objectContaining({
        headers: expect.objectContaining({ 'x-fluengo-expected-user': 'guest' }),
      }),
    );
  });

  it('o ovo nasce, a pessoa escolhe o nome e o momento não se repete', async () => {
    hatch();
    open('/ninho');
    const dialog = await screen.findByRole('dialog', { name: 'O ovo abriu!' });
    fireEvent.change(within(dialog).getByLabelText('Escolha o nome do Flui'), {
      target: { value: 'Bia' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar nome' }));
    expect(await title('Bia-Flui')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    open('/ninho');
    await title('Bia-Flui');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('o momento de crescer pode ser pulado', async () => {
    hatch();
    open('/perfil');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pular' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('não pergunta sobre consentimento antes da primeira lição', async () => {
    guestStore.setCourse('en');
    open('/curso/en');
    await title('Trilha');
    expect(screen.queryByRole('heading', { name: 'Você decide' })).toBeNull();
    expect(fetch).not.toHaveBeenCalledWith('/api/device/consent', expect.anything());
  });

  it('pergunta depois da primeira lição, sem tirar a trilha do caminho', async () => {
    hatch();
    guestStore.setCourse('en');
    open('/curso/en');
    expect(await screen.findByRole('heading', { name: 'Você decide' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Atual · Continuar/ })).toBeTruthy();
  });

  it('abre a privacidade pelo perfil, mesmo sem conta', async () => {
    guestStore.setCourse('en');
    open('/perfil');
    fireEvent.click(await screen.findByRole('link', { name: /^Privacidade/ }));
    expect(await title('Privacidade')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Aparelhos/ })).toBeNull();
    // A página inteira da política é grande para o jsdom.
  }, 20000);

  it('a lista de aparelhos pede conta', async () => {
    open('/perfil/aparelhos');
    expect(await title('Entrar')).toBeTruthy();
  });

  it('pede o idioma antes das histórias e usa o escolhido', async () => {
    open('/historias');
    expect(await title('O que você quer aprender?')).toBeTruthy();
    cleanup();
    guestStore.setCourse('es-CO');
    open('/historias');
    expect(await title('Histórias')).toBeTruthy();
    await screen.findByText(/Ainda não há histórias/);
    expect(fetch).toHaveBeenCalledWith('/api/courses/es-CO/stories', expect.anything());
  });

  it('oferece criar conta ou entrar a quem não tem conta', async () => {
    open('/perfil');
    expect((await screen.findByRole('link', { name: /Criar conta/ })).getAttribute('href')).toBe(
      '/criar-conta',
    );
    expect(screen.getByRole('link', { name: /Entrar/ }).getAttribute('href')).toBe('/entrar');
  });

  it('abre o cadastro no passo do código quando há pedido guardado', async () => {
    localStorage.setItem(
      'fluengo.request.register',
      JSON.stringify({
        requestId: 'a'.repeat(43),
        email: 'voce@example.com',
        deadline: Date.now() + 600_000,
      }),
    );
    open('/criar-conta');
    expect(await title('Confirme seu e-mail')).toBeTruthy();
  });

  it.each([
    ['sem nada feito como visitante, não fala de envio', false],
    ['com uma lição de visitante, conta o estado do envio', true],
  ])('ao criar a conta %s', async (_, studied) => {
    // Uma lição de visitante que ainda não saiu do navegador.
    if (studied) completeLesson(guestStore, { lessonId: lesson.id, lessonVersion: version });
    const user = { id: 'u9', email: 'voce@example.com', role: 'user' };
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      const path = String(url);
      if (path.endsWith('/progress/sync')) {
        const { events } = JSON.parse(String(init!.body)) as { events: { eventId: string }[] };
        return json({
          results: events.map(({ eventId }) => ({ eventId, status: 'applied' })),
        });
      }
      if (path.endsWith('/device/registration')) return server.handle(path)!;
      return json({ user });
    });
    localStorage.setItem(
      'fluengo.request.register',
      JSON.stringify({
        requestId: 'a'.repeat(43),
        email: 'voce@example.com',
        deadline: Date.now() + 600_000,
      }),
    );
    open('/criar-conta');
    await title('Confirme seu e-mail');
    fireEvent.change(screen.getByLabelText(/Código/), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha-de-teste-123' } });
    fireEvent.click(screen.getByLabelText('Tenho 18 anos ou mais'));
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await title('Conta criada');
    if (studied) {
      expect(await screen.findByText(/progresso de visitante foi enviado/)).toBeTruthy();
      expect(guestStore.unsent()).toBe(0);
    } else expect(screen.queryByText(/progresso de visitante/)).toBeNull();
  });

  it('com conta, o ninho vem da API', async () => {
    localStorage.setItem('fluengo.user', 'u1');
    vi.mocked(fetch).mockImplementation(async (url) =>
      json(
        String(url).endsWith('/session')
          ? { user: { id: 'u1', email: 'voce@example.com', role: 'user' } }
          : {
              xp: 500,
              seeds: 3,
              stage: 'jovem',
              name: 'Nuvem',
              displayName: 'Nuvem-Flui',
              affection: 0,
              reactions: [],
              owned: [],
              food: {},
              wearing: {},
            },
      ),
    );
    open('/ninho');
    expect(await title('Nuvem-Flui')).toBeTruthy();
    // Primeira vez neste aparelho: a fase atual não é novidade.
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
