import type { SyncEvent } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createSyncStore, syncEventPrefix, syncRetryPrefix } from './storage.ts';

it('conta excluída sai também da memória; a outra conta e a posse alheia ficam', () => {
  const store = createSyncStore(undefined);
  const event = (eventId: string) => ({
    kind: 'story' as const,
    eventId,
    course: 'en' as const,
    storyId: 'h1',
    occurredAt: '2026-07-01T12:00:00.000Z',
  });
  const [a, b] = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'];
  store.enqueueEvent('u1', event(a));
  store.enqueueEvent('u2', event(b));
  store.forget('u1', () => undefined);
  expect(store.listEvents('u1')).toEqual([]);
  expect(store.listEvents('u2')).toHaveLength(1);
});

const E1 = '11111111-1111-4111-8111-111111111111';
const E2 = '22222222-2222-4222-8222-222222222222';
const E3 = '33333333-3333-4333-8333-333333333333';
const EG = '44444444-4444-4444-8444-444444444444';

const doneEvent = (eventId: string): SyncEvent => ({
  kind: 'lessonCompleted',
  eventId,
  lessonId: lesson.id,
  lessonVersion: version,
  occurredAt: new Date().toISOString(),
});

const eventIds = (storage: Storage): string[] => {
  const ids: string[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(syncEventPrefix)) continue;
    try {
      const saved = JSON.parse(storage.getItem(key) ?? '') as {
        event?: { eventId?: string };
      };
      if (typeof saved.event?.eventId === 'string') ids.push(saved.event.eventId);
    } catch {
      // corrompido não conta
    }
  }
  return ids;
};

describe('armazenamento por evento', () => {
  it('incluir evento nunca regrava os outros e confirmar só apaga a chave dele', () => {
    const storage = memoryStorage();
    const store = createSyncStore(storage);
    expect(store.enqueueEvent('user-a', doneEvent(E1))).toBe('saved');
    expect(store.enqueueEvent('user-a', doneEvent(E2))).toBe('saved');
    expect(store.listEvents('user-a').map((item) => item.event.eventId)).toEqual([E1, E2]);

    const originalSet = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (!key.startsWith(syncEventPrefix)) {
        throw new Error('gravar evento não pode mexer em outra chave');
      }
      originalSet(key, value);
    };
    expect(store.enqueueEvent('user-a', doneEvent(E3))).toBe('saved');
    storage.setItem = originalSet;

    store.removeEvent('user-a', E1);
    expect(store.listEvents('user-a').map((item) => item.event.eventId)).toEqual([E2, E3]);
    expect(new Set(eventIds(storage))).toEqual(new Set([E2, E3]));
  });

  it('a posse é uma chave só, fica com a primeira conta e sai quando nada dela resta', () => {
    const storage = memoryStorage();
    const store = createSyncStore(storage);
    const events = [doneEvent(E1), doneEvent(E2)];
    const read = () => events;
    expect(store.claim('user-a', [E1, E2], false)).toBe(true);
    expect(storage.length).toBe(1);
    // Posse concorrente (só possível sem exclusão entre abas): vale a de menor nome.
    expect(store.claim('user-b', [E2, E3], false)).toBe(true);
    expect(store.guestQueue('user-a', read)).toMatchObject({ mine: events, free: [] });
    expect(store.guestQueue('user-b', read)).toMatchObject({ mine: [], free: [] });

    store.releaseClaims((id) => id === E2);
    expect(storage.length).toBe(2);
    store.releaseClaims(() => false);
    expect(storage.length).toBe(0);
  });

  it('a posse de evento que só existia na memória não é apagada', () => {
    const storage = memoryStorage();
    const store = createSyncStore(storage);
    store.claim('user-a', [EG], true);
    store.releaseClaims(() => false);
    expect(store.guestQueue('user-b', () => [doneEvent(EG)])).toMatchObject({ mine: [], free: [] });
  });
  it('descarta prazo compartilhado corrompido ou absurdo', () => {
    const storage = memoryStorage();
    const store = createSyncStore(storage);
    const now = Date.now();
    store.saveRetry('user-a', { until: now + 30_000, failure: 'rate-limit', attempts: 1 });
    expect(store.loadRetry('user-a', now)).toEqual({
      until: now + 30_000,
      failure: 'rate-limit',
      attempts: 1,
    });
    let retryKey = '';
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith(syncRetryPrefix)) retryKey = key;
    }
    expect(retryKey).not.toBe('');
    storage.setItem(
      retryKey,
      JSON.stringify({ until: now + 10_000_000_000_000, failure: 'rate-limit', attempts: 1 }),
    );
    expect(store.loadRetry('user-a', now)).toBeNull();
    storage.setItem(retryKey, '{quebrado');
    expect(store.loadRetry('user-a', now)).toBeNull();
  });
});
