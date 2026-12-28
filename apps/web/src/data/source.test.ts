import { progressSummaryResponseSchema, syncRequestSchema } from '@fluengo/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { createGuestStore } from '../storage/guest.ts';
import { createSync } from '../sync/index.ts';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { accountSource, guestSource } from './source.ts';

const vocabulary = [
  { id: 'hello', target: 'Hello', pt: 'Olá', example: 'Hello!', examplePt: 'Olá!' },
  { id: 'bye', target: 'Bye', pt: 'Tchau', example: 'Bye!', examplePt: 'Tchau!' },
];
const units = [{ id: lesson.unitId, course: 'en' as const, lessons: [lesson.id, 'outra'] }];
const done = {
  course: 'en' as const,
  lessonId: lesson.id,
  lessonVersion: version,
  units,
  vocabulary,
};

function guest() {
  let now = new Date('2026-03-01T12:00:00.000Z');
  const store = createGuestStore(memoryStorage(), () => now);
  return {
    store,
    source: guestSource(store),
    later: (days: number) => (now = new Date(now.getTime() + days * 86_400_000)),
  };
}

describe('visitante: tudo no aparelho, no formato que vai subir', () => {
  it('o ovo nasce na primeira lição e aceita nome', async () => {
    const { store, source } = guest();
    expect((await source.flui()).stage).toBe('ovo');
    await expect(source.rename('Bia')).rejects.toMatchObject({ code: 'STAGE_REQUIRED' });
    store.completeLesson(done);
    expect((await source.flui()).stage).toBe('filhote');
    await source.rename('Bia');
    expect((await source.flui()).displayName).toBe('Bia-Flui');
  });

  it('compra, veste e gera eventos válidos para o envio', async () => {
    const { store, source } = guest();
    // XP suficiente para as sementes de um item comum.
    for (let i = 0; i < 40; i++) {
      store.completeLesson({ ...done, lessonId: `l${i}`, units: [] });
    }
    const item = (await source.shop()).items.find(
      (entry) => entry.blocked === null && entry.item.category !== 'comida',
    )!.item;
    const seeds = (await source.flui()).seeds;
    await source.buy(item.id);
    await source.wear(item.category, item.id);
    const flui = await source.flui();
    expect(flui.wearing[item.category]).toBe(item.id);
    expect(flui.seeds).toBeLessThan(seeds);
    await expect(source.buy(item.id)).rejects.toMatchObject({ code: 'ALREADY_OWNED' });
    const [batch] = store.syncBatches('America/Sao_Paulo');
    expect(syncRequestSchema.parse(batch)).toEqual(batch);
    expect(batch!.events.map((event) => event.kind).slice(-2)).toEqual(['buy', 'wear']);
  });

  it('estudar as palavras põe na revisão do dia seguinte, que rende XP e sai da fila', async () => {
    const { store, source, later } = guest();
    store.completeLesson(done);
    expect(await source.reviewQueue('en')).toEqual([]);
    expect((await source.words('en')).map((word) => word.id)).toEqual(['hello', 'bye']);
    later(1);
    const queue = await source.reviewQueue('en');
    expect(queue.map((item) => item.itemId)).toEqual(['bye', 'hello']);
    const request = {
      eventId: crypto.randomUUID(),
      itemId: 'bye',
      text: 'bye',
      occurredAt: new Date('2026-03-02T12:00:00.000Z').toISOString(),
    };
    const first = await source.submitReview(request);
    expect(first).toMatchObject({ result: 'correct', eventId: request.eventId });
    expect(first.xpAwarded).toBeGreaterThan(0);
    // Reenvio não soma nem duplica o evento.
    expect((await source.submitReview(request)).xpAwarded).toBe(first.xpAwarded);
    expect(store.syncBatches()[0]!.events.filter((event) => event.kind === 'review')).toHaveLength(
      1,
    );
    expect((await source.reviewQueue('en')).map((item) => item.itemId)).toEqual(['hello']);
    expect(await source.words('es-CO')).toEqual([]);
  });

  it('concluir a mesma história de novo não duplica o evento', async () => {
    const { store, source } = guest();
    const event = {
      eventId: crypto.randomUUID(),
      course: 'en' as const,
      storyId: 'en-story-1',
      occurredAt: '2026-03-01T12:00:00.000Z',
    };
    await source.completeStory(event);
    await source.completeStory(event);
    expect(store.syncBatches()[0]!.events).toHaveLength(1);
    expect(store.xp()).toBeGreaterThan(0);
  });
});

describe('visitante: só confirma o que foi gravado', () => {
  it('sem conseguir gravar, o nome é recusado e não é aplicado depois', async () => {
    const device = memoryStorage();
    const save = device.setItem;
    const store = createGuestStore(device);
    const source = guestSource(store);
    store.completeLesson(done);
    device.setItem = () => {
      throw new DOMException('cheio', 'QuotaExceededError');
    };
    await expect(source.rename('Bia')).rejects.toMatchObject({ code: 'NOT_SAVED' });
    device.setItem = save;
    store.setCourse('en');
    expect((await source.flui()).name).toBeNull();
    expect(store.syncBatches()[0]!.events.map((event) => event.kind)).toEqual(['lessonCompleted']);
  });
});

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

  it('visitante sem espaço recebe a falha', async () => {
    const device = memoryStorage();
    device.setItem = full;
    await expect(guestSource(createGuestStore(device)).completeStory(event)).rejects.toThrow();
  });

  it('com conta sem espaço recebe a falha', async () => {
    const device = memoryStorage();
    device.setItem = full;
    const sync = createSync({ storage: device, autoSync: false, locks: null });
    sync.setAccount('u1');
    await expect(accountSource({} as Api, sync, 'u1').completeStory(event)).rejects.toThrow();
  });
});

describe('visitante: progresso e meta no aparelho', () => {
  const detail = {
    course: { id: 'en' as const },
    units: [{ level: 'pre-a1' as const, lessons: [{ id: lesson.id }, { id: 'outra' }] }],
  };

  it('resume o que foi feito e guarda a meta escolhida', async () => {
    const { store, source } = guest();
    store.completeLesson(done);
    await source.saveWeeklyGoal('en', 5);
    const summary = await source.summary(detail as never);
    expect(progressSummaryResponseSchema.parse(summary)).toEqual(summary);
    expect(summary).toMatchObject({ studyDays: 1, daysThisWeek: 1, stage: 'filhote' });
    expect(summary.courses[0]).toMatchObject({
      course: 'en',
      level: 'pre-a1',
      weeklyGoal: 5,
      completedLessonIds: [lesson.id],
    });
    expect(summary.courses[0]!.xp).toBe(store.xp());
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
    expect(store.ledger()).toEqual([]);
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
