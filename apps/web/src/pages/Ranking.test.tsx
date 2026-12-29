// @vitest-environment jsdom
import {
  expectedUserHeader,
  type CommunityLanguage,
  type Person,
  type ProfileResponse,
  type RankingResponse,
} from '@fluengo/contracts';
import {
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { createApi, type Api } from '../api/client.ts';
import { applyLocale } from '../language/locale.ts';
import { guestStore } from '../storage/guest.ts';
import { RankingScreen } from './Ranking.tsx';

configure({ asyncUtilTimeout: 5000 });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const nowMs = Date.parse('2026-12-29T12:00:00Z');
const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function idFor(n: number): string {
  let value = n + 1;
  let text = '';
  for (let index = 0; index < 6; index++) {
    text = alphabet[value % alphabet.length]! + text;
    value = Math.floor(value / alphabet.length);
  }
  return `FL-${text}`;
}

function person(n: number, over: Partial<Person> = {}): Person {
  return {
    publicId: idFor(n),
    fluiName: `Pessoa ${n}-Flui`,
    initial: 'P',
    country: 'BR',
    badges: [],
    ...over,
  };
}

const profile: ProfileResponse = {
  publicId: 'FL-2ABCDE',
  fluiName: 'Luna-Flui',
  initial: 'L',
  country: 'BR',
  badges: [{ kind: 'gold', language: 'en', week: '2026-12-28', weekNumber: 53 }],
  community: true,
  helped: 0,
  nextHelpXp: 5,
};

function ranking(over: Partial<RankingResponse> = {}): RankingResponse {
  return {
    language: 'en',
    week: '2026-12-28',
    weekNumber: 53,
    endsAt: '2027-01-04T03:00:00.000Z',
    entries: [
      {
        position: 1,
        xp: 300,
        person: person(0, {
          publicId: 'FL-2ABCDE',
          fluiName: 'Luna-Flui',
          initial: 'L',
          country: 'BR',
        }),
        me: true,
      },
      {
        position: 2,
        xp: 200,
        person: person(1, { fluiName: 'Sol-Flui', initial: 'S', country: 'CO' }),
        me: false,
      },
    ],
    me: { position: 1, xp: 300 },
    participating: true,
    ...over,
  };
}

function renderScreen(
  api: Api,
  options: { initialLanguage?: CommunityLanguage; now?: () => number } = {},
) {
  return render(
    <MemoryRouter>
      <RankingScreen api={api} owner="u1" now={() => nowMs} {...options} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  applyLocale(null);
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ranking da semana', () => {
  it('mostra abas, semana, quanto falta para virar, lista e destaca a própria linha', async () => {
    applyLocale('pt-BR');
    const send = vi.fn<typeof fetch>(async (input) =>
      String(input).endsWith('/api/profile') ? json(profile) : json(ranking()),
    );
    renderScreen(createApi(send));

    const list = await screen.findByRole('list', { name: 'Ranking de Inglês' });
    const tabs = screen.getByRole('tablist', { name: 'Idioma do ranking' });
    expect(
      within(tabs)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual(['Inglês', 'Espanhol', 'Português']);
    expect(screen.getByRole('tab', { name: 'Inglês' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Espanhol' }).getAttribute('aria-selected')).toBe(
      'false',
    );
    expect(screen.getByRole('button', { name: 'Esta semana' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(
      screen.getByRole('button', { name: 'Semana passada' }).getAttribute('aria-pressed'),
    ).toBe('false');
    expect(screen.getByText('Semana 53')).toBeTruthy();
    expect(screen.getByText('A semana vira em 5 dias e 15 horas.')).toBeTruthy();

    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('1º')).toBeTruthy();
    expect(within(rows[0]!).getByText('Luna-Flui')).toBeTruthy();
    expect(within(rows[0]!).getByText('FL-2ABCDE')).toBeTruthy();
    expect(within(rows[0]!).getByRole('img', { name: 'Brasil' })).toBeTruthy();
    expect(within(rows[0]!).getByText('300 XP')).toBeTruthy();
    expect(within(rows[0]!).getByText('Você')).toBeTruthy();
    expect(rows[0]!.getAttribute('aria-current')).toBe('true');
    expect(rows[0]!.className).toContain('ranking-row--me');
    expect(within(rows[1]!).getByText('2º')).toBeTruthy();
    expect(within(rows[1]!).getByText('200 XP')).toBeTruthy();
    expect(within(rows[1]!).queryByText('Você')).toBeNull();
    expect(rows[1]!.getAttribute('aria-current')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Sua posição' })).toBeNull();
  });

  it('troca de aba e de semana pelo teclado e busca no servidor', async () => {
    applyLocale('pt-BR');
    const calls: string[] = [];
    const send = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      calls.push(url);
      const parsed = new URL(url, 'http://site');
      if (parsed.pathname === '/api/profile') return json(profile);
      const language = (parsed.searchParams.get('language') ?? 'en') as CommunityLanguage;
      const week = parsed.searchParams.get('week') ?? 'current';
      const title = language === 'es' ? 'ES-Flui' : language === 'pt' ? 'PT-Flui' : 'EN-Flui';
      return json(
        ranking({
          language,
          week: week === 'last' ? '2026-12-21' : '2026-12-28',
          weekNumber: week === 'last' ? 52 : 53,
          endsAt: week === 'last' ? '2026-12-28T03:00:00.000Z' : '2027-01-04T03:00:00.000Z',
          entries: [
            {
              position: 1,
              xp: 100,
              person: person(0, { publicId: 'FL-2ABCDE', fluiName: title, initial: 'F' }),
              me: true,
            },
          ],
          me: { position: 1, xp: 100 },
        }),
      );
    });
    renderScreen(createApi(send));
    await screen.findByRole('list', { name: 'Ranking de Inglês' });

    fireEvent.click(screen.getByRole('tab', { name: 'Espanhol' }));
    expect(await screen.findByRole('list', { name: 'Ranking de Espanhol' })).toBeTruthy();
    expect(calls.some((url) => url === '/api/ranking?language=es&week=current')).toBe(true);

    const spanish = screen.getByRole('tab', { name: 'Espanhol' });
    spanish.focus();
    fireEvent.keyDown(spanish, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Português' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Português' }));
    expect(await screen.findByRole('list', { name: 'Ranking de Português' })).toBeTruthy();
    expect(calls.some((url) => url === '/api/ranking?language=pt&week=current')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Semana passada' }));
    expect(
      screen.getByRole('button', { name: 'Semana passada' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(await screen.findByText('Semana encerrada.')).toBeTruthy();
    expect(calls.some((url) => url === '/api/ranking?language=pt&week=last')).toBe(true);
  });

  it('quem não participa vê o convite, lê a lista e entra com setProfile levando expectedUserHeader', async () => {
    applyLocale('pt-BR');
    let currentProfile = { ...profile, community: false };
    let currentRanking = ranking({
      participating: false,
      entries: [{ position: 1, xp: 100, person: person(1, { fluiName: 'Outra-Flui' }), me: false }],
      me: null,
    });
    const puts: { body: unknown; owner: string | null }[] = [];
    const send = vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input), 'http://site').pathname;
      if (init?.method === 'PUT' && path === '/api/profile') {
        const body = JSON.parse(String(init.body)) as {
          country: string | null;
          community: boolean;
        };
        puts.push({ body, owner: new Headers(init.headers).get(expectedUserHeader) });
        currentProfile = { ...currentProfile, ...body };
        currentRanking = ranking({
          entries: [
            {
              position: 1,
              xp: 150,
              person: person(0, {
                publicId: 'FL-2ABCDE',
                fluiName: 'Luna-Flui',
                initial: 'L',
              }),
              me: true,
            },
          ],
          me: { position: 1, xp: 150 },
          participating: true,
        });
        return json(currentProfile);
      }
      if (path === '/api/profile') return json(currentProfile);
      return json(currentRanking);
    });
    renderScreen(createApi(send));

    expect(await screen.findByRole('heading', { name: 'Quer aparecer no ranking?' })).toBeTruthy();
    expect(screen.getByText(/Quem participa aparece no ranking e nas dúvidas/)).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Ranking de Inglês' })).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Quero aparecer no ranking' });
    fireEvent.click(button);
    expect(button).toBeTruthy();

    expect(await screen.findByText('Pronto! Agora você aparece no ranking.')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Quer aparecer no ranking?' })).toBeNull(),
    );
    const list = await screen.findByRole('list', { name: 'Ranking de Inglês' });
    expect(within(list).getByText('Luna-Flui')).toBeTruthy();
    expect(puts).toEqual([{ body: { country: 'BR', community: true }, owner: 'u1' }]);
    expect(puts[0]!.owner).not.toBeNull();
  });

  it('avisa se não der para entrar no ranking e mantém o convite', async () => {
    applyLocale('pt-BR');
    const send = vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input), 'http://site').pathname;
      if (init?.method === 'PUT' && path === '/api/profile')
        return json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500);
      if (path === '/api/profile') return json({ ...profile, community: false });
      return json(ranking({ participating: false, entries: [], me: null }));
    });
    renderScreen(createApi(send));
    fireEvent.click(await screen.findByRole('button', { name: 'Quero aparecer no ranking' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Não deu para entrar no ranking agora. Tente de novo.');
    expect(screen.getByRole('heading', { name: 'Quer aparecer no ranking?' })).toBeTruthy();
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Quero aparecer no ranking' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
  });

  it('quando a própria pessoa está fora dos 50, a linha dela fica fixa no fim', async () => {
    applyLocale('pt-BR');
    const entries = Array.from({ length: 50 }, (_, index) => ({
      position: index + 1,
      xp: 1000 - index,
      person: person(index + 10),
      me: false,
    }));
    const send = vi.fn<typeof fetch>(async (input) =>
      String(input).endsWith('/api/profile')
        ? json(profile)
        : json(ranking({ entries, me: { position: 57, xp: 80 } })),
    );
    renderScreen(createApi(send));
    const list = await screen.findByRole('list', { name: 'Ranking de Inglês' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(50);
    const sticky = screen.getByRole('group', { name: 'Sua posição' });
    expect(sticky.className).toContain('ranking-sticky');
    expect(within(sticky).getByText('57º')).toBeTruthy();
    expect(within(sticky).getByText('Você')).toBeTruthy();
    expect(within(sticky).getByText('80 XP')).toBeTruthy();
    expect(within(sticky).getByText('Luna-Flui')).toBeTruthy();
    expect(within(sticky).getByText('FL-2ABCDE')).toBeTruthy();
  });

  it('lista vazia convida a fazer uma lição', async () => {
    applyLocale('pt-BR');
    guestStore.setCourse('en');
    const send = vi.fn<typeof fetch>(async (input) =>
      String(input).endsWith('/api/profile')
        ? json(profile)
        : json(ranking({ entries: [], me: null })),
    );
    renderScreen(createApi(send));
    expect(
      await screen.findByText('Ainda ninguém pontuou nesta semana. Faça uma lição e apareça aqui!'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Fazer uma lição' }).getAttribute('href')).toBe(
      '/curso/en',
    );
  });

  it('semana passada vazia usa texto próprio e não convida a fazer lição', async () => {
    applyLocale('pt-BR');
    guestStore.setCourse('en');
    const send = vi.fn<typeof fetch>(async (input) => {
      const parsed = new URL(String(input), 'http://site');
      if (parsed.pathname === '/api/profile') return json(profile);
      const week = parsed.searchParams.get('week');
      return json(
        week === 'last'
          ? ranking({
              week: '2026-12-21',
              weekNumber: 52,
              endsAt: '2026-12-28T03:00:00.000Z',
              entries: [],
              me: null,
            })
          : ranking(),
      );
    });
    renderScreen(createApi(send));
    await screen.findByRole('list', { name: 'Ranking de Inglês' });
    fireEvent.click(screen.getByRole('button', { name: 'Semana passada' }));
    expect(await screen.findByText('Ninguém pontuou na semana passada.')).toBeTruthy();
    expect(screen.queryByText(/Ainda ninguém pontuou nesta semana/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Fazer uma lição' })).toBeNull();
  });

  it('semana passada vazia em espanhol', async () => {
    applyLocale('es-CO');
    const send = vi.fn<typeof fetch>(async (input) => {
      const parsed = new URL(String(input), 'http://site');
      if (parsed.pathname === '/api/profile') return json(profile);
      const week = parsed.searchParams.get('week');
      return json(
        week === 'last'
          ? ranking({
              week: '2026-12-21',
              weekNumber: 52,
              endsAt: '2026-12-28T03:00:00.000Z',
              entries: [],
              me: null,
            })
          : ranking(),
      );
    });
    renderScreen(createApi(send), { initialLanguage: 'es' });
    await screen.findByRole('list', { name: 'Ranking de Español' });
    fireEvent.click(screen.getByRole('button', { name: 'Semana pasada' }));
    expect(await screen.findByText('Nadie sumó puntos la semana pasada.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Hacer una lección' })).toBeNull();
  });

  it('com sessão vencida ao carregar oferece entrar de novo', async () => {
    applyLocale('pt-BR');
    const send = vi.fn<typeof fetch>(async () =>
      json({ error: { code: 'UNAUTHENTICATED', message: 'Entre.' } }, 401),
    );
    renderScreen(createApi(send));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Sua sessão terminou.');
    expect(screen.getByRole('link', { name: 'Entrar de novo' }).getAttribute('href')).toBe(
      '/entrar',
    );
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });

  it('com sessão vencida ao entrar no ranking oferece entrar de novo', async () => {
    applyLocale('pt-BR');
    const send = vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input), 'http://site').pathname;
      if (init?.method === 'PUT' && path === '/api/profile')
        return json({ error: { code: 'UNAUTHENTICATED', message: 'Entre.' } }, 401);
      if (path === '/api/profile') return json({ ...profile, community: false });
      return json(ranking({ participating: false, entries: [], me: null }));
    });
    renderScreen(createApi(send));
    fireEvent.click(await screen.findByRole('button', { name: 'Quero aparecer no ranking' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Sua sessão terminou.');
    expect(screen.getByRole('link', { name: 'Entrar de novo' }).getAttribute('href')).toBe(
      '/entrar',
    );
    expect(screen.queryByText('Não deu para entrar no ranking agora. Tente de novo.')).toBeNull();
  });

  it('fica em espanhol na tela em espanhol', async () => {
    applyLocale('es-CO');
    const send = vi.fn<typeof fetch>(async (input) =>
      String(input).endsWith('/api/profile')
        ? json({ ...profile, community: false })
        : json(
            ranking({
              participating: false,
              entries: [{ position: 1, xp: 100, person: person(1), me: false }],
              me: null,
            }),
          ),
    );
    renderScreen(createApi(send));
    expect(await screen.findByRole('tablist', { name: 'Idioma del ranking' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Inglés' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Español' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Portugués' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Esta semana' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Semana pasada' })).toBeTruthy();
    expect(screen.getByText('Semana 53')).toBeTruthy();
    expect(screen.getByText('La semana cambia en 5 días y 15 horas.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '¿Quieres aparecer en el ranking?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Quiero aparecer en el ranking' })).toBeTruthy();
    expect(screen.getByText('1.º')).toBeTruthy();
  });

  it('sem conta, a rota /ranking convida a entrar e não busca o ranking', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const path = new URL(String(input), 'http://site').pathname;
        if (path === '/api/session') return json({ user: null });
        if (path === '/api/device/registration')
          return json({
            deviceId: '11111111-1111-4111-8111-111111111111',
            visit: '11111111-1111-4111-8111-111111111111',
          });
        if (path === '/api/flui')
          return json({
            xp: 0,
            seeds: 0,
            stage: 'ovo',
            name: null,
            displayName: 'Meu-Flui',
            affection: 0,
            reactions: [],
            owned: [],
            food: {},
            wearing: {},
          });
        return json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
      }),
    );
    render(
      <MemoryRouter initialEntries={['/ranking']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Ranking' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Entre para ver o ranking' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Entrar' }).getAttribute('href')).toBe('/entrar');
    expect(screen.getByRole('link', { name: 'Criar conta' }).getAttribute('href')).toBe(
      '/criar-conta',
    );
    expect(document.title).toBe('Ranking · Fluengo');
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('/api/ranking'))).toBe(
      false,
    );
  });
});
