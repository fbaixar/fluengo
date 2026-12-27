import type { SyncEvent } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createSyncStore, ensureQueue, syncStorageKey } from './storage.ts';

const E1 = '11111111-1111-4111-8111-111111111111';
const E2 = '22222222-2222-4222-8222-222222222222';
const E3 = '33333333-3333-4333-8333-333333333333';
const E4 = '44444444-4444-4444-8444-444444444444';

const doneEvent = (eventId: string): SyncEvent => ({
  kind: 'lessonCompleted',
  eventId,
  lessonId: lesson.id,
  lessonVersion: version,
  occurredAt: new Date().toISOString(),
});

const savedIds = (storage: Storage): string[] => {
  const saved = JSON.parse(storage.getItem(syncStorageKey)!) as {
    owners: { events: SyncEvent[] }[];
  };
  return saved.owners[0]!.events.map((event) => event.eventId);
};

describe('fusão da cópia em memória com o aparelho', () => {
  it('junta por eventId o que a memória e outra aba guardaram depois de uma falha', () => {
    const storage = memoryStorage();
    const originalSet = storage.setItem.bind(storage);
    let full = false;
    storage.setItem = (key, value) => {
      if (full && key === syncStorageKey) throw new Error('QuotaExceededError');
      originalSet(key, value);
    };
    const tab1 = createSyncStore(storage);
    const tab2 = createSyncStore(storage);
    tab1.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E1)));
    full = true;
    const failed = tab1.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E2)));
    expect(failed.saved).toBe(false);
    full = false;
    tab2.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E3)));
    tab1.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E4)));

    const ids = savedIds(storage);
    expect(ids).toHaveLength(4);
    expect(new Set(ids)).toEqual(new Set([E1, E2, E3, E4]));
  });

  it('não ressuscita evento confirmado nesta aba enquanto outra aba guardava eventos', () => {
    const storage = memoryStorage();
    const originalSet = storage.setItem.bind(storage);
    let full = false;
    storage.setItem = (key, value) => {
      if (full && key === syncStorageKey) throw new Error('QuotaExceededError');
      originalSet(key, value);
    };
    const tab1 = createSyncStore(storage);
    const tab2 = createSyncStore(storage);
    tab1.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E1), doneEvent(E2)));
    full = true;
    const failed = tab1.update((data) => {
      const queue = ensureQueue(data, 'user-a');
      queue.events = queue.events.filter((event) => event.eventId !== E1);
    });
    expect(failed.saved).toBe(false);
    full = false;
    tab2.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E3)));
    tab1.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E4)));

    const ids = savedIds(storage);
    expect(new Set(ids)).toEqual(new Set([E2, E3, E4]));
  });

  it('não ressuscita evento que outra aba confirmou enquanto esta estava só em memória', () => {
    const storage = memoryStorage();
    const originalSet = storage.setItem.bind(storage);
    let full = false;
    storage.setItem = (key, value) => {
      if (full && key === syncStorageKey) throw new Error('QuotaExceededError');
      originalSet(key, value);
    };
    const tab1 = createSyncStore(storage);
    const tab2 = createSyncStore(storage);
    tab1.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E1), doneEvent(E2)));
    full = true;
    const failed = tab1.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E3)));
    expect(failed.saved).toBe(false);
    full = false;
    tab2.update((data) => {
      const queue = ensureQueue(data, 'user-a');
      queue.events = queue.events.filter((event) => event.eventId !== E1);
    });
    tab1.update((data) => ensureQueue(data, 'user-a').events.push(doneEvent(E4)));

    const ids = savedIds(storage);
    expect(ids).not.toContain(E1);
    expect(new Set(ids)).toEqual(new Set([E2, E3, E4]));
  });
});
