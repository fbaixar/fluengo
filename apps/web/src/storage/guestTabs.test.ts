// A fila do visitante com duas abas no mesmo aparelho e com o aparelho recusando gravação, e o que
// sobrou da versão que calculava o progresso no navegador.
import { describe, expect, it } from 'vitest';
import { completeLesson } from '../testing/guest.ts';
import { version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createGuestStore, type GuestStore } from './guest.ts';

const V1 = '11111111-1111-4111-8111-111111111111';
const V2 = '22222222-2222-4222-8222-222222222222';
const lesson = (lessonId: string) => ({ lessonId, lessonVersion: version });
const full = () => {
  throw new DOMException('cheio', 'QuotaExceededError');
};

/** Um aparelho; cada `tab()` é uma aba. */
function device() {
  const storage = memoryStorage();
  return { storage, tab: () => createGuestStore(storage) };
}
/** O que o envio faz quando o servidor responde. */
const sendAll = (store: GuestStore) => {
  for (const { events } of store.syncBatches())
    for (const { eventId } of events) expect(store.settle(eventId)).toBe(true);
};

describe('duas abas', () => {
  it('cada evento fica na sua chave, com a visita em que foi feito', () => {
    const { tab } = device();
    const a = tab();
    const b = tab();
    const first = completeLesson(a, lesson('l0'), V1);
    const second = completeLesson(b, lesson('l1'), null);
    expect(tab().unsent()).toBe(2);
    expect(tab().visitOf(first)).toBe(V1);
    b.stamp(first, V2);
    b.stamp(second, V2);
    expect(a.visitOf(first)).toBe(V1);
    expect(a.visitOf(second)).toBe(V2);
  });

  it('sair não apaga o evento que a outra aba acabou de gravar', () => {
    const { tab } = device();
    const a = tab();
    const b = tab();
    completeLesson(a, lesson('l0'));
    sendAll(a);
    completeLesson(b, lesson('l1'));
    a.forget();
    expect(a.unsent()).toBe(1);
  });

  it('a limpeza que não couber é concluída depois, sem levar o que é novo', () => {
    const { storage, tab } = device();
    const remove = storage.removeItem;
    const a = tab();
    completeLesson(a, lesson('l0'));
    storage.removeItem = full;
    for (const { eventId } of a.syncBatches()[0]!.events) expect(a.settle(eventId)).toBe(false);
    expect(a.saved()).toBe(false);
    completeLesson(tab(), lesson('l1'));
    storage.removeItem = remove;
    expect(a.saved()).toBe(true);
    expect(tab().unsent()).toBe(1);
  });

  it('a lição do visitante só sai do aparelho depois de a conta ter a cópia', () => {
    const { storage, tab } = device();
    const session = { lessonId: 'l0' } as Parameters<GuestStore['saveSession']>[0];
    tab().saveSession(session);
    const save = storage.setItem;
    storage.setItem = full;
    tab().adoptLessons('u1');
    storage.setItem = save;
    expect(tab().session('l0')).toEqual(session);
    tab().adoptLessons('u1');
    expect(tab().session('l0')).toBeUndefined();
    expect(tab().lessons('u1').session('l0')).toEqual(session);
  });

  it('o que o aparelho não deixa gravar fica na aba e é gravado quando couber', () => {
    const { storage, tab } = device();
    const save = storage.setItem;
    const a = tab();
    storage.setItem = full;
    completeLesson(a, lesson('l0'), V1);
    expect(a.saved()).toBe(false);
    expect(a.unsent()).toBe(1);
    expect(tab().unsent()).toBe(0);
    storage.setItem = save;
    expect(a.saved()).toBe(true);
    expect(tab().unsent()).toBe(1);
  });
});

describe('progresso deixado pela versão anterior', () => {
  const entry = { kind: 'story', course: 'en', storyId: 'en-story-1' };
  function old() {
    const { storage, tab } = device();
    const made = createGuestStore(memoryStorage());
    completeLesson(made, lesson('l0'));
    const event = made.syncBatches()[0]!.events[0]!;
    const put = (id: string, value: unknown) =>
      storage.setItem(`fluengo.guest.v1.event.${id}`, JSON.stringify(value));
    put(event.eventId, { order: '1', event, study: { entry: { kind: 'lesson' }, zone: 'UTC' } });
    // Já tinha subido: ficou só o lançamento.
    put('enviado', { order: '0', study: { entry, zone: 'UTC' } });
    storage.setItem('fluengo.guest.v1.goal.en', '5');
    return { storage, tab, event };
  }

  it('o evento sem resposta é a própria fila, com o mesmo eventId', () => {
    const { tab, event } = old();
    expect(tab().syncBatches()[0]!.events).toEqual([event]);
    expect(tab().visitOf(event.eventId)).toBeUndefined();
  });

  it('as histórias lidas são lidas uma vez e o lançamento sai do aparelho', () => {
    const { tab, event } = old();
    expect(tab().takeLegacyStories()).toEqual([{ course: 'en', storyId: 'en-story-1' }]);
    expect(tab().takeLegacyStories()).toEqual([]);
    expect(tab().syncBatches()[0]!.events).toEqual([event]);
  });

  it('a meta guardada só no aparelho sai depois de confirmada', () => {
    const { tab } = old();
    expect(tab().legacyGoals()).toEqual([{ course: 'en', days: 5 }]);
    tab().dropGoal('en');
    expect(tab().legacyGoals()).toEqual([]);
  });
});
