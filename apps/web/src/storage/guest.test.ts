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
    createGuestStore(storage).recordAnswer(answer);
    const [first, second] = [storage.key(0)!, storage.key(1)!];
    storage.setItem(first, '{"order":"0","event":{"kind":"answer","eventId":"x"}}');
    expect(createGuestStore(storage).syncBatches()[0]!.events).toHaveLength(1);
    storage.setItem(second, '{quebrado');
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

/** Aparelho que pode deixar de ler ou de gravar, como num SecurityError ou em cota cheia. */
function flakyStorage() {
  const storage = memoryStorage();
  const { getItem, setItem } = storage;
  const broken = { read: false, write: false };
  storage.getItem = (name) => {
    if (broken.read) throw new Error('SecurityError');
    return getItem(name);
  };
  storage.setItem = (name, value) => {
    if (broken.write) throw new Error('QuotaExceededError');
    setItem(name, value);
  };
  return { storage, broken };
}

/** Histórico anterior: uma resposta, uma lição concluída e uma sessão aberta. */
function withHistory() {
  const flaky = flakyStorage();
  const store = createGuestStore(flaky.storage);
  store.recordAnswer(answer);
  store.completeLesson(done);
  store.saveSession({ ...startSession(lesson, version), lessonId: 'outra' });
  return flaky;
}

const kinds = (store: ReturnType<typeof createGuestStore>) =>
  store.syncBatches().flatMap((batch) => batch.events.map((event) => event.kind));

describe('leitura ou gravação que falha por um tempo', () => {
  it('não grava por cima do que não conseguiu ler e junta tudo quando a leitura volta', () => {
    const { storage, broken } = withHistory();
    const store = createGuestStore(storage);
    broken.read = true;
    expect(store.course()).toBeUndefined();
    store.setCourse('en');
    store.recordAnswer(answer);
    expect(store.saved()).toBe(false);
    expect(kinds(store)).toEqual(['answer']);
    broken.read = false;
    expect(store.saved()).toBe(true);
    const reopened = createGuestStore(storage);
    expect(kinds(reopened)).toEqual(['answer', 'lessonCompleted', 'answer']);
    expect(reopened.course()).toBe('en');
    expect(reopened.completedLessonIds()).toEqual([lesson.id]);
    expect(reopened.session('outra')).toBeDefined();
  });

  it('sobrevive a uma única leitura bloqueada seguida da escrita automática do curso', () => {
    const { storage } = withHistory();
    const { getItem } = storage;
    storage.getItem = (name) => {
      storage.getItem = getItem;
      throw new Error(`SecurityError ${name}`);
    };
    const store = createGuestStore(storage);
    store.course();
    store.setCourse('en');
    expect(kinds(createGuestStore(storage))).toEqual(['answer', 'lessonCompleted']);
  });

  it('junta com o que outra aba gravou enquanto a gravação falhava', () => {
    const { storage, broken } = withHistory();
    const first = createGuestStore(storage);
    broken.write = true;
    first.recordAnswer(answer);
    first.completeLesson(done);
    expect(first.saved()).toBe(false);
    broken.write = false;
    const second = createGuestStore(storage);
    second.recordAnswer(answer);
    second.completeLesson({ ...done, lessonId: 'outra' });
    first.clearSession('outra');
    expect(first.saved()).toBe(true);
    const reopened = createGuestStore(storage);
    expect(kinds(reopened)).toEqual([
      'answer',
      'lessonCompleted',
      'answer',
      'lessonCompleted',
      'answer',
      'lessonCompleted',
    ]);
    expect(reopened.completedLessonIds().sort()).toEqual([lesson.id, 'outra'].sort());
    expect(reopened.xp()).toBe(first.xp());
    expect(reopened.session('outra')).toBeUndefined();
  });
});
