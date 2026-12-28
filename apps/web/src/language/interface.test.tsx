// @vitest-environment jsdom
import { makeDetail } from '../progress/testing.ts';
import { guestStore } from '../storage/guest.ts';
import { makeLesson, version } from '../testing/lesson.ts';

import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { it, afterEach, vi, expect } from 'vitest';
import { App } from '../App.tsx';
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});
it.each([
  '/',
  '/idiomas',
  '/entrar',
  '/criar-conta',
  '/recuperar-senha',
  '/perfil',
  '/ninho',
  '/ninho/loja',
  '/curso/en-es',
  '/curso/en-es/licao/en-es-pre-a1-u01-l01',
  '/nivel/en-es',
  '/praticar/revisao',
  '/praticar/jogo',
  '/praticar',
  '/historias',
  '/nao-existe',
])('interface em espanhol %s', async (path) => {
  localStorage.setItem('fluengo.language', 'es-CO');
  guestStore.setCourse('en-es');
  const detail = makeDetail('en-es');
  for (const unit of detail.units) {
    unit.title = 'Saludos';
    unit.goal = 'Saludar';
    for (const lesson of unit.lessons) {
      lesson.title = 'Hola';
      lesson.goal = 'Saludar';
    }
  }
  const lesson = {
    ...makeLesson('teach'),
    id: 'en-es-pre-a1-u01-l01',
    unitId: 'en-es-pre-a1-u01',
    title: 'Hola',
    goal: 'Saludar',
    steps: [{ id: 's01', type: 'teach', target: 'Hello', pt: 'Hola' }],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      Response.json(
        url.includes('/lessons/')
          ? { lesson, version }
          : url.endsWith('/stories')
            ? { stories: [] }
            : url.endsWith('/courses/en-es')
              ? detail
              : { courses: [detail.course] },
      ),
    ),
  );
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  await waitFor(
    () => {
      expect(document.querySelector('h1,main button,main a')).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/Preparando…|Cargando…/);
    },
    {
      timeout: 5000,
    },
  );
  expect(document.documentElement.lang).toBe('es-CO');
  if (path === '/idiomas')
    expect(fetch).toHaveBeenCalledWith(
      '/api/courses?from=es-CO',
      expect.objectContaining({ headers: expect.objectContaining({ 'Accept-Language': 'es-CO' }) }),
    );
  const labels = Array.from(document.querySelectorAll('[aria-label],[alt],[title]'), (node) =>
    ['aria-label', 'alt', 'title'].map((key) => node.getAttribute(key)).join(' '),
  );
  expect([document.title, document.body.textContent, ...labels].join(' ')).not.toMatch(
    /você|senha|criar|ninho|loja|praticar|histórias|começar|tentar de novo|carregando|não|voltar|escolha|trilha|lição|inglês|revisão|história|carinho|semente|expressão|próxima|estudo|ovo do Flui/i,
  );
});

it('troca texto, título, idioma e cabeçalho da API na mesma aba', async () => {
  localStorage.setItem('fluengo.language', 'pt-BR');
  const send = vi.fn(async () => Response.json({ courses: [] }));
  vi.stubGlobal('fetch', send);
  render(
    <MemoryRouter initialEntries={['/idiomas']}>
      <App />
    </MemoryRouter>,
  );
  await waitFor(() => expect(document.title).toBe('O que você quer aprender? · Fluengo'));
  expect(send).toHaveBeenCalledWith(
    '/api/courses?from=pt-BR',
    expect.objectContaining({ headers: { 'Accept-Language': 'pt-BR' } }),
  );
  fireEvent(window, new StorageEvent('storage', { key: 'fluengo.language', newValue: 'es-CO' }));
  await waitFor(() => expect(document.title).toBe('¿Qué quieres aprender? · Fluengo'));
  expect(document.documentElement.lang).toBe('es-CO');
  await waitFor(() =>
    expect(document.body.textContent).toContain('Puedes cambiar cuando quieras.'),
  );
  expect(send).toHaveBeenCalledWith(
    '/api/courses?from=es-CO',
    expect.objectContaining({ headers: { 'Accept-Language': 'es-CO' } }),
  );
});
