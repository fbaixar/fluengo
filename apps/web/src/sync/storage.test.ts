import type { SyncEvent } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createSyncStore, syncEventPrefix, syncRetryPrefix, syncStorageKey } from './storage.ts';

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

    expect(store.removeEvent('user-a', E1)).toBe(true);
    expect(store.listEvents('user-a').map((item) => item.event.eventId)).toEqual([E2, E3]);
    expect(new Set(eventIds(storage))).toEqual(new Set([E2, E3]));
  });

  it('migra o formato antigo sem perda, com duas abas migrando juntas', () => {
    const storage = memoryStorage();
    const rejected = {
      eventId: E3,
      code: 'NOT_FOUND',
      rejectedAt: new Date().toISOString(),
      event: doneEvent(E3),
    };
    storage.setItem(
      syncStorageKey,
      JSON.stringify({
        owners: [
          {
            ownerId: 'user-a',
            events: [doneEvent(E1), doneEvent(E2)],
            guestEvents: [doneEvent(EG)],
            rejected: [rejected],
          },
        ],
        guestClaims: [],
        guestDone: [],
        confirmed: [],
      }),
    );
    const tab1 = createSyncStore(storage);
    const tab2 = createSyncStore(storage);
    const originalSet = storage.setItem.bind(storage);
    let interleaved = false;
    storage.setItem = (key, value) => {
      originalSet(key, value);
      if (!interleaved && key.startsWith(syncEventPrefix)) {
        interleaved = true;
        expect(tab2.migrateLegacy()).toBe(true);
      }
    };
    expect(tab1.migrateLegacy()).toBe(true);
    storage.setItem = originalSet;
    expect(storage.getItem(syncStorageKey)).toBeNull();
    expect(tab1.listEvents('user-a').map((item) => item.event.eventId)).toEqual([EG, E1, E2]);
    expect(tab1.listRejected('user-a')).toMatchObject([{ eventId: E3, code: 'NOT_FOUND' }]);
    expect(new Set(eventIds(storage))).toEqual(new Set([EG, E1, E2]));
  });

  it('cópia do visitante é conferida e uma segunda conta não pega o mesmo evento', () => {
    const storage = memoryStorage();
    const store = createSyncStore(storage);
    expect(store.copyGuestEvent('user-a', doneEvent(EG))).toBe('saved');
    expect(store.findEventOwner(EG)).toEqual({ ownerId: 'user-a', guest: true });
    expect(store.copyGuestEvent('user-a', doneEvent(EG))).toBe('owned-same');
    expect(store.copyGuestEvent('user-b', doneEvent(EG))).toBe('owned-other');
    expect(store.listEvents('user-b')).toEqual([]);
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
    expect(storage.getItem(retryKey)).toBeNull();
    storage.setItem(retryKey, '{quebrado');
    expect(store.loadRetry('user-a', now)).toBeNull();
  });
});
