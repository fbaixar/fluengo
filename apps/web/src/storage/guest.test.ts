import { syncRequestSchema } from '@fluengo/contracts';
import { startSession } from '@fluengo/learning';
import { describe, expect, it } from 'vitest';
import { createGuestStore } from './guest.ts';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';

const units = [{ id: lesson.unitId, course: 'en' as const, lessons: [lesson.id, 'outra'] }];
const done = { course: 'en' as const, lessonId: lesson.id, lessonVersion: version, units };
const answer = {
  lessonId: lesson.id,
  lessonVersion: version,
  stepId: 's04',
  answer: { type: 'choose' as const, optionId: 'a' },
};

describe('armazenamento do visitante', () => {
  it('guarda eventos no formato do POST /progress/sync, com id único e versão', () => {
    const store = createGuestStore(memoryStorage());
    store.recordAnswer(answer);
    store.recordAnswer(answer);
    store.completeLesson(done);
    const [batch, ...rest] = store.syncBatches('America/Sao_Paulo');
    expect(rest).toEqual([]);
    expect(syncRequestSchema.parse(batch)).toEqual(batch);
    expect(batch).toMatchObject({ guest: true, timeZone: 'America/Sao_Paulo' });
    expect(batch!.events.map((event) => event.kind)).toEqual([
      'answer',
      'answer',
      'lessonCompleted',
    ]);
    expect(new Set(batch!.events.map((event) => event.eventId)).size).toBe(3);
    expect(batch!.events.every((e) => 'lessonVersion' in e && e.lessonVersion === version)).toBe(
      true,
    );
  });

  it('separa a fila em lotes de até 200', () => {
    const store = createGuestStore(memoryStorage());
    for (let i = 0; i < 201; i++) store.recordAnswer(answer);
    expect(store.syncBatches().map((batch) => batch.events.length)).toEqual([200, 1]);
  });

  it('soma o XP pelas regras de learning e lembra as lições concluídas', () => {
    const store = createGuestStore(memoryStorage());
    const first = store.completeLesson(done);
    const again = store.completeLesson(done);
    expect(first.xpAwarded).toBeGreaterThan(again.xpAwarded);
    expect(again.totalXp).toBe(first.xpAwarded + again.xpAwarded);
    expect(store.xp()).toBe(again.totalXp);
    expect(store.completedLessonIds()).toEqual([lesson.id]);
  });

  it('sobrevive a recarregar a página e guarda a sessão da lição', () => {
    const storage = memoryStorage();
    const session = startSession(lesson, version);
    createGuestStore(storage).saveSession(session);
    createGuestStore(storage).setCourse('es-CO');
    const reopened = createGuestStore(storage);
    expect(reopened.session(lesson.id)).toEqual(session);
    expect(reopened.course()).toBe('es-CO');
    reopened.clearSession(lesson.id);
    expect(createGuestStore(storage).session(lesson.id)).toBeUndefined();
  });

  it('ignora dado corrompido sem perder os eventos válidos', () => {
    const storage = memoryStorage();
    createGuestStore(storage).recordAnswer(answer);
    const key = storage.key(0)!;
    const saved = JSON.parse(storage.getItem(key)!);
    saved.events.push({ kind: 'answer', eventId: 'x' });
    storage.setItem(key, JSON.stringify(saved));
    expect(createGuestStore(storage).syncBatches()[0]!.events).toHaveLength(1);
    storage.setItem(key, '{quebrado');
    expect(createGuestStore(storage).syncBatches()).toEqual([]);
  });

  it('continua em memória quando o aparelho não deixa gravar', () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    const store = createGuestStore(storage);
    store.recordAnswer(answer);
    expect(store.syncBatches()[0]!.events).toHaveLength(1);
    expect(store.saved()).toBe(false);
  });
});
