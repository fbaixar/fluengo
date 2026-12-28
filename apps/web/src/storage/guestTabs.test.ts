// O que a integração guarda para o visitante (palavras, metas, loja, histórias, envio e limpeza),
// com duas abas no mesmo aparelho e com o aparelho recusando gravação.
import { describe, expect, it } from 'vitest';
import { version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createGuestStore, type GuestStore } from './guest.ts';

const vocabulary = [
  { id: 'hello', target: 'Hello', pt: 'Olá', example: 'Hello!', examplePt: 'Olá!' },
  { id: 'bye', target: 'Bye', pt: 'Tchau', example: 'Bye!', examplePt: 'Tchau!' },
];
const lesson = (lessonId: string) => ({
  course: 'en' as const,
  lessonId,
  lessonVersion: version,
  units: [],
  vocabulary,
});
const detail = {
  course: { id: 'en' as const },
  units: [{ level: 'pre-a1' as const, lessons: [{ id: 'l0' }] }],
} as never;
const story = {
  eventId: '00000000-0000-4000-8000-000000000001',
  course: 'en' as const,
  storyId: 'en-story-1',
  occurredAt: '2026-03-01T12:00:00.000Z',
};
const full = () => {
  throw new DOMException('cheio', 'QuotaExceededError');
};

/** Um aparelho com relógio; cada `tab()` é uma aba. */
function device() {
  const storage = memoryStorage();
  let now = new Date('2026-03-01T12:00:00.000Z');
  return {
    storage,
    tab: () => createGuestStore(storage, () => now),
    later: (days: number) => (now = new Date(now.getTime() + days * 86_400_000)),
    answer: (store: GuestStore, itemId: string, eventId = crypto.randomUUID() as string) =>
      store.answerReview({ eventId, itemId, text: itemId, occurredAt: now.toISOString() }),
  };
}
const ids = (store: GuestStore) => store.reviewQueue('en').map((item) => item.itemId);
/** O que o envio faz quando o servidor responde. */
const sendAll = (store: GuestStore) => {
  for (const { events } of store.syncBatches())
    for (const { eventId } of events) expect(store.settle(eventId)).toBe(true);
};

describe('duas abas', () => {
  it('meta, palavras, história e revisão de uma não apagam as da outra', () => {
    const { tab, later, answer } = device();
    const a = tab();
    const b = tab();
    a.completeLesson(lesson('l0'));
    b.setWeeklyGoal('en', 5);
    a.completeStory(story);
    later(1);
    answer(b, 'hello');
    for (const store of [a, b, tab()]) {
      expect(store.words('en').map((word) => word.itemId)).toEqual(['hello', 'bye']);
      expect(ids(store)).toEqual(['bye']);
      expect(store.summary(detail).courses[0]!.weeklyGoal).toBe(5);
      expect(store.ledger().map((entry) => entry.kind)).toEqual(['lesson', 'story', 'review']);
    }
  });

  it('o mesmo item respondido nas duas rende uma vez e anda uma vez', () => {
    const { tab, later, answer } = device();
    const a = tab();
    const b = tab();
    a.completeLesson(lesson('l0'));
    later(1);
    expect(answer(a, 'hello').xpAwarded).toBeGreaterThan(0);
    expect(answer(b, 'hello').xpAwarded).toBe(0);
    expect(a.ledger().filter((entry) => entry.kind === 'review')).toHaveLength(1);
    expect(a.words('en')[0]!.box).toBe(1);
  });

  it('reenviar uma resposta já aceita não recoloca o evento na fila', () => {
    const { tab, later, answer } = device();
    const a = tab();
    a.completeLesson(lesson('l0'));
    later(1);
    const first = answer(a, 'hello');
    sendAll(tab());
    expect(answer(a, 'hello', first.eventId).xpAwarded).toBe(first.xpAwarded);
    expect(a.unsent()).toBe(0);
  });

  it('sair não apaga o evento que a outra aba acabou de gravar', () => {
    const { tab } = device();
    const a = tab();
    const b = tab();
    a.completeLesson(lesson('l0'));
    sendAll(a);
    b.completeLesson(lesson('l1'));
    a.forget();
    expect(a.unsent()).toBe(1);
    expect(tab().completedLessonIds()).toEqual(['l1']);
  });

  it('o que saiu do aparelho não volta por uma aba que já tinha lido', () => {
    const { tab } = device();
    const a = tab();
    const b = tab();
    a.completeLesson(lesson('l0'));
    a.setWeeklyGoal('en', 5);
    a.setCourse('en');
    expect(b.completedLessonIds()).toEqual(['l0']);
    sendAll(a);
    a.forget();
    expect(b.completedLessonIds()).toEqual([]);
    expect(b.words('en')).toEqual([]);
    expect(b.summary(detail).courses[0]!.weeklyGoal).toBe(3);
    expect(b.course()).toBe('en');
  });

  it('depois de enviado, palavras, XP, compras e nome continuam no aparelho', () => {
    const { tab } = device();
    const a = tab();
    for (let i = 0; i < 40; i++) a.completeLesson(lesson(`l${i}`));
    a.rename('Bia');
    a.buy('cachecol-listrado');
    a.completeStory(story);
    const before = a.ledger();
    sendAll(a);
    expect(tab().ledger()).toEqual(before);
    expect(tab().words('en')).toHaveLength(2);
  });
});

describe('o aparelho recusa a gravação', () => {
  it('compra e nome são recusados e não aparecem depois', () => {
    const { storage, tab } = device();
    const save = storage.setItem;
    const a = tab();
    a.completeLesson(lesson('l0'));
    storage.setItem = full;
    expect(() => a.rename('Bia')).toThrow(expect.objectContaining({ code: 'NOT_SAVED' }));
    storage.setItem = save;
    expect(a.saved()).toBe(true);
    expect(a.ledger().map((entry) => entry.kind)).toEqual(['lesson']);
    expect(a.unsent()).toBe(1);
  });

  it('lição, revisão, meta e história ficam na aba e são gravadas quando couber', () => {
    const { storage, tab, later, answer } = device();
    const save = storage.setItem;
    const a = tab();
    storage.setItem = full;
    a.completeLesson(lesson('l0'));
    a.setWeeklyGoal('en', 5);
    a.completeStory(story);
    later(1);
    answer(a, 'hello');
    expect(a.saved()).toBe(false);
    expect(a.unsent()).toBe(3);
    expect(ids(a)).toEqual(['bye']);
    expect(tab().unsent()).toBe(0);
    storage.setItem = save;
    expect(a.saved()).toBe(true);
    expect(tab().unsent()).toBe(3);
    expect(ids(tab())).toEqual(['bye']);
    expect(tab().summary(detail).courses[0]!.weeklyGoal).toBe(5);
  });

  it('a limpeza que não couber é concluída depois, sem levar o que é novo', () => {
    const { storage, tab } = device();
    const remove = storage.removeItem;
    const a = tab();
    a.completeLesson(lesson('l0'));
    sendAll(a);
    storage.removeItem = full;
    a.forget();
    expect(a.saved()).toBe(false);
    expect(a.completedLessonIds()).toEqual([]);
    tab().completeLesson(lesson('l1'));
    storage.removeItem = remove;
    expect(a.saved()).toBe(true);
    expect(tab().completedLessonIds()).toEqual(['l1']);
  });
});
