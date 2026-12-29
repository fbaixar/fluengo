// @vitest-environment jsdom
import { expectedUserHeader, type ProfileResponse } from '@fluengo/contracts';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '../api/client.ts';
import { applyLocale } from '../language/locale.ts';
import { ProfileCard } from './ProfileCard.tsx';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const profile: ProfileResponse = {
  publicId: 'FL-2ABCDE',
  fluiName: 'Luna-Flui',
  initial: 'L',
  country: 'BR',
  community: false,
  helped: 7,
  nextHelpXp: 8,
  badges: [
    { kind: 'gold', language: 'en', week: '2026-12-28', weekNumber: 53 },
    { kind: 'teacher', language: 'es', week: '2026-12-21', weekNumber: 52 },
    { kind: 'full-week', language: null, week: '2026-12-14', weekNumber: 51 },
  ],
};

afterEach(() => {
  cleanup();
  applyLocale(null);
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('cartão da comunidade no Perfil', () => {
  it('mostra identidade, país, participação, ajudas e todos os selos e salva com expectedUserHeader', async () => {
    applyLocale('pt-BR');
    let current = { ...profile };
    const requests: { method: string; url: string; body?: unknown; owner: string | null }[] = [];
    const send = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      const owner = new Headers(init?.headers).get(expectedUserHeader);
      requests.push({ method, url, ...(body !== undefined && { body }), owner });
      if (method === 'PUT' && url.endsWith('/api/profile')) {
        current = { ...current, ...(body as { country: string | null; community: boolean }) };
      }
      return json(current);
    });
    render(<ProfileCard api={createApi(send)} owner="u1" />);

    expect(await screen.findByText('Luna-Flui')).toBeTruthy();
    expect(screen.getByText('FL-2ABCDE')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Brasil' })).toBeTruthy();
    expect(screen.getByText('Você já deu 7 ajudas.')).toBeTruthy();
    expect(screen.getByText('A próxima ajuda vale até 8 XP.')).toBeTruthy();
    const badgeList = screen.getByRole('list');
    expect(within(badgeList).getAllByText('Ouro da semana 53 · Inglês').length).toBeGreaterThan(0);
    expect(
      within(badgeList).getAllByText('Melhor professor · semana 52 · Espanhol').length,
    ).toBeGreaterThan(0);
    expect(within(badgeList).getAllByText('Semana completa · semana 51').length).toBeGreaterThan(0);
    expect(screen.getByRole('img', { name: 'Ouro da semana 53 · Inglês' })).toBeTruthy();
    const box = screen.getByRole('checkbox', {
      name: /Quero aparecer no ranking e nas dúvidas/,
    }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    const country = screen.getByLabelText('País (opcional)') as HTMLSelectElement;
    expect(country.value).toBe('BR');

    fireEvent.change(country, { target: { value: 'CO' } });
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar escolha' }));

    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByText('Escolha salva.')).toBeTruthy();
    expect(await screen.findByRole('img', { name: 'Colômbia' })).toBeTruthy();
    const put = requests.find((request) => request.method === 'PUT');
    expect(put).toBeTruthy();
    expect(put!.url).toBe('/api/profile');
    expect(put!.body).toEqual({ country: 'CO', community: true });
    expect(put!.owner).toBe('u1');
  });

  it('mudar só o país não religa a participação desligada em outra aba', async () => {
    applyLocale('pt-BR');
    let current = { ...profile, community: true };
    let sent: unknown;
    const send = vi.fn<typeof fetch>(async (_input, init) => {
      if (init?.method === 'PUT') {
        sent = JSON.parse(String(init.body));
        current = { ...current, ...(sent as { country: string; community: boolean }) };
      }
      return json(current);
    });
    render(<ProfileCard api={createApi(send)} owner="u1" />);
    const country = await screen.findByLabelText('País (opcional)');
    current = { ...current, community: false };
    fireEvent.change(country, { target: { value: 'CO' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar escolha' }));
    expect(await screen.findByText('Escolha salva.')).toBeTruthy();
    expect(sent).toEqual({ country: 'CO', community: false });
  });

  it('avisa e mantém a escolha quando o salvamento falha', async () => {
    applyLocale('pt-BR');
    const send = vi.fn<typeof fetch>(async (_input, init) =>
      init?.method === 'PUT'
        ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500)
        : json(profile),
    );
    render(<ProfileCard api={createApi(send)} owner="u1" />);
    const box = (await screen.findByRole('checkbox', {
      name: /Quero aparecer no ranking e nas dúvidas/,
    })) as HTMLInputElement;
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar escolha' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Não deu para salvar agora. Tente de novo.');
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(box.checked).toBe(true);
  });

  it('mostra os selos vazios e o texto em espanhol', async () => {
    applyLocale('es-CO');
    const empty: ProfileResponse = {
      ...profile,
      fluiName: null,
      initial: 'F',
      country: 'CO',
      helped: 1,
      nextHelpXp: 5,
      badges: [],
    };
    const send = vi.fn<typeof fetch>(async () => json(empty));
    render(<ProfileCard api={createApi(send)} owner="u1" />);
    expect(await screen.findByText('FL-2ABCDE')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Colombia' })).toBeTruthy();
    expect(screen.getByText('Ya diste 1 ayuda.')).toBeTruthy();
    expect(screen.getByText('La siguiente ayuda vale hasta 5 XP.')).toBeTruthy();
    expect(screen.getByText('Todavía no hay sellos. Llegan cuando cierra la semana.')).toBeTruthy();
    expect(
      screen.getByRole('checkbox', { name: /Quiero aparecer en el ranking y en las preguntas/ }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Comunidad' })).toBeTruthy();
  });

  it('a frase de participação mostra o que está salvo e avisa que há mudança por salvar', async () => {
    applyLocale('pt-BR');
    let current = { ...profile };
    const send = vi.fn<typeof fetch>(async (_input, init) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { community: boolean };
        current = { ...current, ...body };
      }
      return json(current);
    });
    render(<ProfileCard api={createApi(send)} owner="u1" />);
    expect(
      await screen.findByText('Você ainda não aparece no ranking nem nas dúvidas.'),
    ).toBeTruthy();
    const box = screen.getByRole('checkbox', {
      name: /Quero aparecer no ranking e nas dúvidas/,
    }) as HTMLInputElement;
    fireEvent.click(box);
    expect(screen.getByText('Você ainda não aparece no ranking nem nas dúvidas.')).toBeTruthy();
    expect(screen.queryByText('Você aparece no ranking e nas dúvidas.')).toBeNull();
    expect(screen.getByText('Você tem uma mudança ainda não salva.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar escolha' }));
    expect(await screen.findByText('Você aparece no ranking e nas dúvidas.')).toBeTruthy();
    expect(screen.queryByText('Você tem uma mudança ainda não salva.')).toBeNull();
  });

  it('com sessão vencida ao carregar oferece entrar de novo', async () => {
    applyLocale('pt-BR');
    const send = vi.fn<typeof fetch>(async () =>
      json({ error: { code: 'UNAUTHENTICATED', message: 'Entre.' } }, 401),
    );
    render(
      <MemoryRouter>
        <ProfileCard api={createApi(send)} owner="u1" />
      </MemoryRouter>,
    );
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Sua sessão terminou.');
    expect(screen.getByRole('link', { name: 'Entrar de novo' }).getAttribute('href')).toBe(
      '/entrar',
    );
  });

  it('com sessão vencida ao salvar oferece entrar de novo', async () => {
    applyLocale('pt-BR');
    const send = vi.fn<typeof fetch>(async (_input, init) =>
      init?.method === 'PUT'
        ? json({ error: { code: 'UNAUTHENTICATED', message: 'Entre.' } }, 401)
        : json(profile),
    );
    render(
      <MemoryRouter>
        <ProfileCard api={createApi(send)} owner="u1" />
      </MemoryRouter>,
    );
    const box = (await screen.findByRole('checkbox', {
      name: /Quero aparecer no ranking e nas dúvidas/,
    })) as HTMLInputElement;
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar escolha' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Sua sessão terminou.');
    expect(screen.getByRole('link', { name: 'Entrar de novo' }).getAttribute('href')).toBe(
      '/entrar',
    );
  });

  it('mostra erro ao carregar e permite tentar de novo', async () => {
    let broken = true;
    const send = vi.fn<typeof fetch>(async () =>
      broken ? json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500) : json(profile),
    );
    render(<ProfileCard api={createApi(send)} owner="u1" />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Não deu para carregar sua comunidade agora/);
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Luna-Flui')).toBeTruthy();
  });
});
