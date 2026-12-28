// O que não pode subir continua no aparelho: nada sai sem o servidor confirmar aquele item.
import { describe, expect, it } from 'vitest';
import { completeLesson } from '../testing/guest.ts';
import { version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createGuestStore } from './guest.ts';

const day = 24 * 60 * 60 * 1000;
const lesson = { lessonId: 'en-pre-a1-u01-l01', lessonVersion: version };
const badKey = 'fluengo.guest.v1.event.quebrado';
/** Como um registro antigo estragado: a lição sem versão. */
const bad = JSON.stringify({
  order: '1',
  event: {
    kind: 'lessonCompleted',
    eventId: 'quebrado',
    occurredAt: new Date().toISOString(),
    lessonId: lesson.lessonId,
    lessonVersion: null,
  },
  study: { entry: { kind: 'lesson' }, zone: 'UTC' },
});

describe('registro que o contrato recusa', () => {
  function device() {
    const storage = memoryStorage();
    storage.setItem(badKey, bad);
    completeLesson(createGuestStore(storage), lesson);
    return { storage, store: createGuestStore(storage) };
  }

  it('fica intacto na migração e ao sair, fora da fila', () => {
    const { storage, store } = device();
    store.takeLegacyStories();
    store.forget();
    expect(storage.getItem(badKey)).toBe(bad);
    expect(store.syncBatches()[0]!.events).toHaveLength(1);
    expect(store.unsent()).toBe(1);
    expect(store.stuck()).toBe(1);
  });

  it('não é confundido com o que já tinha subido', () => {
    const { storage, store } = device();
    storage.setItem('fluengo.guest.v1.event.enviado', JSON.stringify({ order: '0', study: {} }));
    store.takeLegacyStories();
    expect(storage.getItem('fluengo.guest.v1.event.enviado')).toBeNull();
    expect(storage.getItem(badKey)).toBe(bad);
  });
});

describe('fila velha demais', () => {
  it('não sobe mais, mas continua no aparelho e é contada', () => {
    let now = Date.now();
    const storage = memoryStorage();
    const store = createGuestStore(storage, () => new Date(now));
    completeLesson(store, lesson, '11111111-1111-4111-8111-111111111111');
    now += 181 * day;
    expect(store.unsent()).toBe(0);
    expect(store.stuck()).toBe(1);
  });
});

describe('meta guardada só no aparelho', () => {
  function device() {
    const storage = memoryStorage();
    storage.setItem('fluengo.guest.v1.goal.en', '6');
    return createGuestStore(storage);
  }

  it('passa a quem entra, some da vista do visitante e sobrevive à saída', () => {
    const store = device();
    store.adoptGoals('a');
    store.forget();
    expect(store.legacyGoals()).toEqual([]);
    expect(store.legacyGoals('b')).toEqual([]);
    expect(store.legacyGoals('a')).toEqual([{ course: 'en', days: 6 }]);
    store.dropGoal('en', 'a');
    expect(store.legacyGoals('a')).toEqual([]);
  });

  it('não toma o lugar da que a pessoa já esperava enviar', () => {
    const storage = memoryStorage();
    storage.setItem('fluengo.guest.v1.goal.@a.en', '2');
    storage.setItem('fluengo.guest.v1.goal.en', '6');
    const store = createGuestStore(storage);
    store.adoptGoals('a');
    expect(store.legacyGoals('a')).toEqual([{ course: 'en', days: 2 }]);
  });
});
