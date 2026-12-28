// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App.tsx';
import { courseDetail, lessonResponse } from './testing/lesson.ts';

// As telas chegam sob demanda: a primeira carga de cada uma pode passar de 1 s no CI.
configure({ asyncUtilTimeout: 5000 });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('fluengo.language', 'pt-BR');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).startsWith('/api/courses?from=')
        ? json({
            courses: [
              { id: 'en', title: 'Inglês', from: 'pt-BR', locale: 'en-US', levels: ['pre-a1'] },
            ],
          })
        : json(courseDetail),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('mostra o produto e a miniaula na página inicial', async () => {
  open('/');
  expect((await screen.findAllByAltText('Fluengo')).length).toBeGreaterThan(0);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Um novo idioma começa com um oi.',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Bye!' }));
  expect(screen.getByText('Bye é tchau. Tente dizer oi!')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Hello!' }));
  expect(screen.getByText('✓ Isso! Hello é um oi.')).toBeTruthy();
});

it('leva da escolha do idioma ao curso, move o foco e lembra a escolha', async () => {
  open('/');
  fireEvent.click(await screen.findByRole('link', { name: /Começar sem conta/ }));
  await waitFor(() =>
    expect(document.activeElement?.textContent).toBe('O que você quer aprender?'),
  );
  fireEvent.click(await screen.findByRole('link', { name: /Inglês/ }));
  expect(
    await screen.findByRole('heading', { level: 2, name: 'Primeiras conversas' }),
  ).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith('/api/courses/en', expect.anything());
  expect(localStorage.getItem('fluengo.guest.v1')).toContain('"course":"en"');
});

it('mostra as lições da API na trilha e marca a primeira como atual', async () => {
  open('/curso/en');
  const current = await screen.findByRole('button', { name: /Atual · Continuar/ });
  expect(current.getAttribute('data-lesson')).toBe('en-pre-a1-u01-l01');
  expect(screen.getByRole('button', { name: /Meu nome/ })).toBeTruthy();
});

it('mostra a falha da API e tenta de novo', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(json({}, 500));
  open('/curso/en');
  expect(await screen.findByRole('heading', { name: 'Não deu para abrir' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { level: 2, name: 'Primeiras conversas' })).toBeTruthy(),
  );
});

it('avisa quando está sem conexão', async () => {
  vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'));
  open('/curso/en');
  expect(await screen.findByRole('heading', { name: 'Você está sem conexão' })).toBeTruthy();
  expect(screen.queryByText(/guardado/)).toBeNull();
});

it('responde a um endereço que não existe', async () => {
  open('/nada');
  expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeTruthy();
});

it('abre a lição com o curso e a versão vindos da API', async () => {
  vi.mocked(fetch).mockImplementation(async (url) =>
    json(String(url).includes('/lessons/') ? lessonResponse : courseDetail),
  );
  open('/curso/en/licao/en-pre-a1-u01-l01');
  expect(await screen.findByRole('heading', { name: 'Nova expressão' })).toBeTruthy();
});

it('recusa uma lição que não é do curso', async () => {
  vi.mocked(fetch).mockImplementation(async (url) =>
    json(String(url).includes('/lessons/') ? lessonResponse : courseDetail),
  );
  open('/curso/en/licao/es-pre-a1-u01-l01');
  expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeTruthy();
});
