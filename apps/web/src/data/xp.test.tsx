// @vitest-environment jsdom
// O XP do fim é o número que o servidor devolve para aquele mesmo evento, com e sem conta.
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApi, type Visitor } from '../api/client.ts';
import { Completion } from '../lesson/Completion.tsx';
import { createSync } from '../sync/index.ts';
import { lessonResult, resumeSession } from '@fluengo/learning';
import { lesson as sample, version } from '../testing/lesson.ts';
import { accountSource, guestSource } from './source.ts';

const visit = '11111111-1111-4111-8111-111111111111';
const lesson = { lessonId: 'en-pre-a1-u01-l01', lessonVersion: version };
const user = '22222222-2222-4222-8222-222222222222';

const visitor: Visitor = {
  visit: () => visit,
  ready: async () => true,
  renew: async () => true,
  recover: async () => true,
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function server(sync: 'applied' | 'rejected' | 'down' = 'applied') {
  const asked: { path: string; eventId: string; headers: Record<string, string> }[] = [];
  const sent: string[] = [];
  const send = vi.fn<typeof fetch>(async (input, init) => {
    const path = new URL(String(input), 'http://site').pathname.replace(/^\/api/, '');
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (path === '/session')
      return Response.json({ user: { id: user, email: 'pessoa@example.com', role: 'user' } });
    if (path === '/progress/sync') {
      if (sync === 'down') return new Response('{}', { status: 503 });
      const events = body.events as { eventId: string }[];
      sent.push(...events.map((event) => event.eventId));
      return Response.json({
        results: events.map(({ eventId }) => ({
          eventId,
          status: sync,
          ...(sync === 'rejected' && { code: 'VALIDATION_FAILED' }),
        })),
      });
    }
    asked.push({ path, eventId: body.eventId, headers: init!.headers as Record<string, string> });
    if (path === '/review/answers')
      return Response.json({ eventId: body.eventId, result: 'correct', xpAwarded: 1 });
    return Response.json({
      eventId: body.eventId,
      xpAwarded: path === '/progress/stories' ? 10 : 20,
    });
  });
  return { send, asked, sent };
}

function make(owner: string | null, api = server()) {
  const sync = createSync({
    storage: localStorage,
    send: api.send,
    locks: null,
    lockSettleMs: 0,
    visit: () => visit,
    autoSync: false,
  });
  sync.setAccount(owner);
  const source = owner
    ? accountSource(createApi(api.send), sync, owner)
    : guestSource(createApi(api.send, visitor), sync, visitor);
  return { api, source };
}

describe.each([
  ['visitante', null, 'guest'],
  ['conta', user, user],
])('XP do servidor: %s', (_, owner, expected) => {
  it('na lição, pergunta pelo mesmo evento que subiu', async () => {
    const { api, source } = make(owner);
    expect(await source.completeLesson(lesson).xp).toBe(20);
    expect(api.asked).toHaveLength(1);
    expect(api.asked[0]).toMatchObject({ path: '/progress/lessons', eventId: api.sent[0] });
    expect(api.asked[0]!.headers['x-fluengo-expected-user']).toBe(expected);
  });

  it('na história', async () => {
    const { source } = make(owner);
    const done = await source.completeStory({
      eventId: '33333333-3333-4333-8333-333333333333',
      course: 'en',
      storyId: 'en-s01',
      occurredAt: new Date().toISOString(),
    });
    expect(await done.xp).toBe(10);
  });

  it('na revisão', async () => {
    const { source } = make(owner);
    const request = {
      eventId: '44444444-4444-4444-8444-444444444444',
      itemId: 'en:hello',
      text: 'hello',
      occurredAt: new Date().toISOString(),
    };
    source.holdReview(request);
    expect(await source.submitReview(request)).toEqual({
      eventId: request.eventId,
      result: 'correct',
      xpAwarded: 1,
    });
  });

  it('sem o envio confirmado, não pergunta nem inventa número', async () => {
    const { api, source } = make(owner, server('down'));
    expect(await source.completeLesson(lesson).xp).toBeUndefined();
    expect(api.asked).toEqual([]);
  });
});

it('a tela de fim mostra o número do servidor, também para quem não tem conta', async () => {
  render(
    <MemoryRouter>
      <Completion
        courseLabel="Inglês - Pré-A1"
        result={lessonResult(sample, resumeSession(sample, version, undefined))}
        lesson={{ goal: 'Cumprimentar' } as Parameters<typeof Completion>[0]['lesson']}
        saved
        xp={Promise.resolve(20)}
        courseHref="/curso/en"
        nextHref={undefined}
        guard={(act) => () => act()}
      />
    </MemoryRouter>,
  );
  expect(await screen.findByRole('img', { name: '20 XP ganhos' })).toBeTruthy();
});
