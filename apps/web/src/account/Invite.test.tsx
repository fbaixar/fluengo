// @vitest-environment jsdom
// Sem conta: duas lições por curso; a terceira, as histórias, a revisão e a conversa convidam.
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { guestStore } from '../storage/guest.ts';
import { courseDetail, lesson, version } from '../testing/lesson.ts';
import { progressServer } from '../testing/progressServer.ts';

configure({ asyncUtilTimeout: 5000 });

const unit = courseDetail.units[0]!;
const [first, second] = unit.lessons;
const third = { ...second!, id: 'en-pre-a1-u01-l03', order: 3, title: 'De onde eu sou' };
const detail = { ...courseDetail, units: [{ ...unit, lessons: [first!, second!, third] }] };
const calls: string[] = [];
/** Se o navegador tem uma sessão que o servidor reconhece. */
let session = false;

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  localStorage.setItem('fluengo.language', 'pt-BR');
  guestStore.setCourse('en');
  calls.length = 0;
  session = false;
  const server = progressServer();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith('/session'))
        return Response.json({
          user: session ? { id: 'u1', email: 'ana@example.com', role: 'user' } : null,
        });
      const lessonId = /\/lessons\/([^/?]+)$/.exec(url)?.[1];
      if (lessonId) return Response.json({ lesson: { ...lesson, id: lessonId }, version });
      return server.handle(url, init) ?? Response.json(detail);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each([first!.id, second!.id])('a lição %s abre sem conta', async (id) => {
  open(`/curso/en/licao/${id}`);
  expect(await screen.findByRole('heading', { name: 'Nova expressão' })).toBeTruthy();
  expect(
    (await screen.findByRole('link', { name: 'Criar conta grátis' })).getAttribute('href'),
  ).toBe('/criar-conta');
});

it('não mostra o convite na demonstração com conta', async () => {
  session = true;
  localStorage.setItem('fluengo.user', 'u1');
  open(`/curso/en/licao/${first!.id}`);
  await screen.findByRole('heading', { name: 'Nova expressão' });
  expect(screen.queryByText('Criar conta grátis')).toBeNull();
});

it.each([`/curso/en/licao/${first!.id}`, '/curso/en'])(
  'com a sessão só no cookie, %s não convida',
  async (path) => {
    session = true;
    open(path);
    await waitFor(() => expect(localStorage.getItem('fluengo.user')).toBe('u1'));
    expect(screen.queryByText('Criar conta grátis')).toBeNull();
  },
);

it.each([
  ['demora', () => new Promise<Response>(() => {})],
  ['falha', () => Promise.reject(new TypeError('sem rede'))],
])('não convida enquanto a consulta da sessão %s', async (_name, answer) => {
  const normal = fetch;
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
    String(input).endsWith('/session') ? answer() : normal(input, init),
  );
  open(`/curso/en/licao/${first!.id}`);
  await screen.findByRole('heading', { name: 'Nova expressão' });
  expect(screen.queryByText('Criar conta grátis')).toBeNull();
});

it('fecha o convite na trilha pelo restante da visita', async () => {
  open('/curso/en');
  fireEvent.click(await screen.findByRole('button', { name: 'Fechar convite' }));
  expect(screen.queryByText('Criar conta grátis')).toBeNull();
  cleanup();
  open(`/curso/en/licao/${first!.id}`);
  await screen.findByRole('heading', { name: 'Nova expressão' });
  expect(screen.queryByText('Criar conta grátis')).toBeNull();
});

it.each([
  [`/curso/en/licao/${third.id}`, 'Crie sua conta para continuar', '/curso/en'],
  ['/historias/en-story-teste', 'Crie sua conta para ler', '/historias'],
  ['/praticar/revisao', 'Crie sua conta para revisar', '/praticar'],
  ['/conversa', 'Crie sua conta para conversar', '/praticar'],
])('%s convida a criar conta, sem buscar o conteúdo', async (path, title, back) => {
  open(path);
  expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy();
  const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
  expect(links).toEqual(expect.arrayContaining(['/criar-conta', '/entrar', back]));
  expect(
    calls.filter((url) => /\/lessons\/|\/stories\/|\/review|\/conversation/.test(url)),
  ).toEqual([]);
});

it.each([
  ['lembrada', true],
  ['só no cookie', false],
])('com conta %s a terceira lição abre', async (_name, remembered) => {
  session = true;
  if (remembered) localStorage.setItem('fluengo.user', 'u1');
  open(`/curso/en/licao/${third.id}`);
  expect(await screen.findByRole('heading', { name: 'Nova expressão' })).toBeTruthy();
  expect(screen.queryByText('Criar conta grátis')).toBeNull();
});
