// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { guestStore } from '../storage/guest.ts';
import { courseDetail, lesson, version } from '../testing/lesson.ts';
import { progressServer } from '../testing/progressServer.ts';

configure({ asyncUtilTimeout: 5000 });

let server = progressServer();
let questionsCalls: string[] = [];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('fluengo.language', 'pt-BR');
  guestStore.setCourse('en');
  guestStore.lessons(null).saveSession({
    lessonId: lesson.id,
    lessonVersion: version,
    queue: [lesson.steps[0]!.id],
    attempts: 0,
    records: {},
  });
  server = progressServer();
  questionsCalls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url, 'http://site').pathname.replace(/^\/api/, '');
      if (/^\/lessons\/[^/]+\/questions$/.test(path)) {
        questionsCalls.push(url);
        return Response.json({ questions: [], more: false });
      }
      const handled = server.handle(url, init);
      if (handled) return handled;
      if (url.includes('/stories')) return Response.json({ stories: [] });
      return Response.json(courseDetail);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('dúvidas a partir da trilha', () => {
  it('abre as dúvidas da lição em andamento sem perder o que já foi feito nela', async () => {
    render(
      <MemoryRouter initialEntries={['/curso/en']}>
        <App />
      </MemoryRouter>,
    );
    const button = await screen.findByRole('button', { name: 'Dúvidas da lição' });
    fireEvent.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Dúvidas da lição' });
    expect(
      await screen.findByText('Ainda não há dúvidas desta lição. Faça a primeira pergunta.'),
    ).toBeTruthy();
    expect(questionsCalls).toContain(`/api/lessons/${lesson.id}/questions`);
    expect(guestStore.lessons(null).session(lesson.id)).toMatchObject({
      lessonId: lesson.id,
      queue: [lesson.steps[0]!.id],
    });
    expect(dialog).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog', { name: 'Dúvidas da lição' })).toBeNull();
    expect(guestStore.lessons(null).session(lesson.id)).toMatchObject({ lessonId: lesson.id });
    expect(screen.getByRole('button', { name: /Atual · Continuar/ })).toBeTruthy();
  });

  it('sem lição interrompida, abre as dúvidas da primeira lição não concluída', async () => {
    const second = courseDetail.units[0]!.lessons[1]!;
    guestStore.lessons(null).clearSession(lesson.id);
    server = progressServer({ completed: { en: [lesson.id] } });
    render(
      <MemoryRouter initialEntries={['/curso/en']}>
        <App />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Dúvidas da lição' }));
    expect(
      await screen.findByText('Ainda não há dúvidas desta lição. Faça a primeira pergunta.'),
    ).toBeTruthy();
    expect(questionsCalls).toContain(`/api/lessons/${second.id}/questions`);
    expect(questionsCalls).not.toContain(`/api/lessons/${lesson.id}/questions`);
  });

  it('com todas as lições concluídas, abre as dúvidas da última lição', async () => {
    const second = courseDetail.units[0]!.lessons[1]!;
    guestStore.lessons(null).clearSession(lesson.id);
    server = progressServer({ completed: { en: [lesson.id, second.id] } });
    render(
      <MemoryRouter initialEntries={['/curso/en']}>
        <App />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Dúvidas da lição' }));
    expect(
      await screen.findByText('Ainda não há dúvidas desta lição. Faça a primeira pergunta.'),
    ).toBeTruthy();
    expect(questionsCalls).toContain(`/api/lessons/${second.id}/questions`);
    expect(questionsCalls).not.toContain(`/api/lessons/${lesson.id}/questions`);
  });
});
