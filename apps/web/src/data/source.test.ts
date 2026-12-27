import { progressSummaryResponseSchema, syncRequestSchema } from '@fluengo/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { createGuestStore } from '../storage/guest.ts';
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
  it('não grava compra nem nome no aparelho', async () => {
    const api = {
      buy: vi.fn(async () => ({})),
      fluiName: vi.fn(async () => ({})),
    } as unknown as Api;
    const store = createGuestStore(memoryStorage());
    const source = accountSource(api, store, 'u1');
    await source.buy('item');
    await source.rename('Bia');
    expect(api.buy).toHaveBeenCalledWith(expect.objectContaining({ itemId: 'item' }));
    expect(api.fluiName).toHaveBeenCalledWith(expect.objectContaining({ name: 'Bia' }));
    expect(store.syncBatches()).toEqual([]);
  });

  it('guarda a resposta da revisão só para a própria conta, até o servidor aceitar', () => {
    const store = createGuestStore(memoryStorage());
    const source = accountSource({} as Api, store, 'u1');
    const request = {
      eventId: crypto.randomUUID(),
      itemId: 'hello',
      text: 'hello',
      occurredAt: '2026-03-01T12:00:00.000Z',
    };
    source.holdReview(request);
    expect(source.pendingReviews()).toEqual([request]);
    expect(accountSource({} as Api, store, 'u2').pendingReviews()).toEqual([]);
    // Não entra na fila do visitante: nada sobe duas vezes.
    expect(store.syncBatches()).toEqual([]);
    source.settleReview(request.eventId);
    expect(source.pendingReviews()).toEqual([]);
  });
});
