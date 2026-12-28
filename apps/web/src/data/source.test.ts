import { describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { createGuestStore } from '../storage/guest.ts';
import { createSync } from '../sync/index.ts';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { accountSource } from './source.ts';

const done = { lessonId: lesson.id, lessonVersion: version };

describe('história: só conclui quando fica guardada', () => {
  const event = {
    eventId: crypto.randomUUID(),
    course: 'en' as const,
    storyId: 'en-story-1',
    occurredAt: '2026-03-01T12:00:00.000Z',
  };
  const full = () => {
    throw new DOMException('cheio', 'QuotaExceededError');
  };

  it('com conta sem espaço recebe a falha', async () => {
    const device = memoryStorage();
    device.setItem = full;
    const sync = createSync({ storage: device, autoSync: false, locks: null });
    sync.setAccount('u1');
    await expect(accountSource({} as Api, sync, 'u1').completeStory(event)).rejects.toThrow();
  });
});

describe('conta: usa a API', () => {
  const request = {
    eventId: crypto.randomUUID(),
    itemId: 'hello',
    text: 'hello',
    occurredAt: '2026-03-01T12:00:00.000Z',
  };
  /** Envio real (tarefa 030) com a rede trocada: `online` decide se o POST chega. */
  function account(api: Partial<Api> = {}) {
    const device = memoryStorage();
    const store = createGuestStore(device);
    const sent: string[] = [];
    const net = { online: true };
    const sync = createSync({
      storage: device,
      guestStore: store,
      autoSync: false,
      locks: null,
      lockSettleMs: 0,
      isOnline: () => net.online,
      send: async (url, init) => {
        if (String(url).endsWith('/session'))
          return Response.json({ user: { id: 'u1', email: 'voce@example.com', role: 'user' } });
        const { events } = JSON.parse(String(init!.body)) as {
          events: { eventId: string; kind: string }[];
        };
        sent.push(...events.map((event) => event.kind));
        return Response.json({
          results: events.map(({ eventId }) => ({ eventId, status: 'applied' })),
        });
      },
    });
    sync.setAccount('u1');
    return { store, sync, sent, net, source: accountSource(api as Api, sync, 'u1') };
  }

  it('não grava compra nem nome no aparelho', async () => {
    const api = { buy: vi.fn(async () => ({})), fluiName: vi.fn(async () => ({})) };
    const { store, source } = account(api as unknown as Partial<Api>);
    await source.buy('item');
    await source.rename('Bia');
    expect(api.buy).toHaveBeenCalledWith(expect.objectContaining({ itemId: 'item' }), 'u1');
    expect(api.fluiName).toHaveBeenCalledWith(expect.objectContaining({ name: 'Bia' }), 'u1');
    expect(store.syncBatches()).toEqual([]);
  });

  it('lição e história entram na fila de envio, não no registro do visitante', async () => {
    const { store, source, sync, sent } = account();
    source.recordAnswer({
      lessonId: lesson.id,
      lessonVersion: version,
      stepId: lesson.steps[0]!.id,
      answer: { type: 'type', text: 'hello' },
    });
    expect(source.completeLesson(done)).toEqual({ saved: true });
    await source.completeStory({
      eventId: crypto.randomUUID(),
      course: 'en',
      storyId: 'en-story-1',
      occurredAt: '2026-03-01T12:00:00.000Z',
    });
    expect(sync.getState().pending).toBe(3);
    expect(store.syncBatches()).toEqual([]);
    await sync.flush();
    expect(sent).toEqual(['answer', 'lessonCompleted', 'story']);
  });

  it('a revisão sem rede fica na fila e só conta como enviada quando sai', async () => {
    const api = {
      reviewQueue: async () => ({
        items: [
          {
            itemId: 'hello',
            vocabularyId: 'hello',
            target: 'Hello',
            pt: 'Olá',
            dueOn: '2026-03-01',
          },
        ],
      }),
    };
    const { source, sync, sent, net } = account(api as unknown as Partial<Api>);
    await source.reviewQueue('en');
    net.online = false;
    source.holdReview(request);
    await expect(source.submitReview(request)).rejects.toThrow();
    expect(sync.getState().pending).toBe(1);
    net.online = true;
    expect(await source.submitReview(request)).toEqual({
      eventId: request.eventId,
      result: 'correct',
      xpAwarded: 0,
    });
    expect(sent).toEqual(['review']);
  });
});
