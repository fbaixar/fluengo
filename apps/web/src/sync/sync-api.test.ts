/// <reference types="node" />
// Prova com a API real em PGlite: reenviar depois de perder a resposta não duplica XP nem
// sementes.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  progressSummaryResponseSchema,
  syncRequestSchema,
  type SyncEvent,
} from '@fluengo/contracts';
import { learningConfig } from '@fluengo/learning';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from '../../../api/src/catalog.ts';
import { origin, startTestApp, type TestApp } from '../../../api/src/testing.ts';
import { createGuestStore } from '../storage/guest.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createSync } from './index.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../../content'));
const course = catalog.course('en')!.body;
const firstLesson = course.units[0]!.lessons[0]!.id;
const firstVersion = catalog.lesson(firstLesson)!.body.version;
const units = course.units.map((unit) => ({
  id: unit.id,
  course: 'en' as const,
  lessons: unit.lessons.map((item) => item.id),
}));

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ catalog });
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.reset();
});

function apiSender(cookie: string, loseFirst: boolean) {
  const bodies: ReturnType<typeof syncRequestSchema.parse>[] = [];
  let syncCalls = 0;
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^\/api/, '');
    const method = (init?.method ?? 'GET').toUpperCase();
    const isSync = method === 'POST' && path === '/progress/sync';
    if (isSync) {
      syncCalls += 1;
      bodies.push(syncRequestSchema.parse(JSON.parse(String(init?.body ?? '{}'))));
    }
    const headers = new Headers(init?.headers);
    headers.set('cookie', cookie);
    headers.set('origin', origin);
    const response = await fetch(`${t.url}${path}`, {
      method,
      headers,
      ...(init?.body === undefined ? {} : { body: init.body }),
      ...(init?.signal ? { signal: init.signal } : {}),
    });
    if (loseFirst && isSync && syncCalls === 1) {
      await response.text();
      throw new TypeError('resposta perdida depois de o servidor gravar');
    }
    return response;
  }) as typeof fetch;
  return { send, bodies };
}

const summary = async (cookie: string) =>
  progressSummaryResponseSchema.parse(
    (await t.request('GET', '/progress/summary', { cookie })).body,
  );

describe('reenvio contra a API real em PGlite', () => {
  it('cookie troca entre GET e POST: outra aba não recebe o lote e A volta uma vez', async () => {
    const a = await t.register('a@example.com');
    const b = await t.register('b@example.com');
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.completeLesson({
      course: 'en',
      lessonId: firstLesson,
      lessonVersion: firstVersion,
      units,
    });
    const original = guest.syncBatches()[0]!.events;
    const first = apiSender(a.cookie!, false);
    const second = apiSender(b.cookie!, false);
    let switched = false;
    let reads = 0;
    const send: typeof fetch = (input, init) => {
      if (init?.method === 'POST') switched = true;
      else if (switched) reads++;
      return (switched ? second : first).send(input, init);
    };
    const tab = createSync({ storage, guestStore: guest, send, autoSync: false });
    tab.setAccount(a.body.user.id);
    expect(await tab.flush()).toMatchObject({ pending: 1, failure: 'account-changed' });
    expect(reads).toBe(1);
    expect(tab.rejectedEvents()).toEqual([]);
    const other = createSync({
      storage,
      guestStore: createGuestStore(storage),
      send: second.send,
      autoSync: false,
    });
    other.setAccount(b.body.user.id);
    expect((await other.flush()).pending).toBe(0);
    expect(second.bodies).toHaveLength(1);
    expect((await summary(b.cookie!)).xp).toBe(0);

    other.dispose();
    tab.dispose();
    const back = createSync({
      storage,
      guestStore: createGuestStore(storage),
      send: first.send,
      autoSync: false,
    });
    back.setAccount(a.body.user.id);
    expect((await back.flush()).pending).toBe(0);
    await back.flush();
    expect(first.bodies.map((batch) => batch.events)).toEqual([original]);
    expect((await summary(a.cookie!)).xp).toBe(learningConfig.xp.lessonFirst);
    back.dispose();
  });

  it('evento da conta reenviado não duplica XP nem sementes', async () => {
    const registered = await t.register('sync-conta@example.com');
    const cookie = registered.cookie!;
    const userId = registered.body.user.id as string;
    const event: SyncEvent = {
      kind: 'lessonCompleted',
      eventId: randomUUID(),
      lessonId: firstLesson,
      lessonVersion: firstVersion,
      occurredAt: new Date().toISOString(),
    };
    const { send, bodies } = apiSender(cookie, true);
    const sync = createSync({ storage: memoryStorage(), send, autoSync: false });
    sync.setAccount(userId);
    expect(sync.enqueue(event)).toBe('saved');

    const first = await sync.flush();
    expect(first).toMatchObject({ status: 'failed', pending: 1, failure: 'network' });
    const afterSave = await summary(cookie);
    expect(afterSave.xp).toBe(learningConfig.xp.lessonFirst);
    expect(afterSave.seeds).toBeGreaterThan(0);

    const retried = await sync.flush();
    expect(retried).toMatchObject({ status: 'idle', pending: 0 });
    const afterRetry = await summary(cookie);
    expect(afterRetry.xp).toBe(afterSave.xp);
    expect(afterRetry.seeds).toBe(afterSave.seeds);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]!.events.map((item) => item.eventId)).toEqual([event.eventId]);
    sync.dispose();
  });

  it('progresso de visitante reenviado com guest:true não duplica XP nem sementes', async () => {
    const registered = await t.register('sync-visitante@example.com');
    const cookie = registered.cookie!;
    const userId = registered.body.user.id as string;
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.completeLesson({
      course: 'en',
      lessonId: firstLesson,
      lessonVersion: firstVersion,
      units,
    });
    const guestEventId = guest.syncBatches()[0]!.events[0]!.eventId;
    const { send, bodies } = apiSender(cookie, true);
    const sync = createSync({
      storage,
      guestStore: guest,
      send,
      autoSync: false,
    });
    sync.setAccount(userId);

    const first = await sync.flush();
    expect(first).toMatchObject({ status: 'failed', pending: 1, failure: 'network' });
    expect(bodies[0]!.guest).toBe(true);
    const afterSave = await summary(cookie);
    expect(afterSave.xp).toBe(learningConfig.xp.lessonFirst);
    expect(afterSave.seeds).toBeGreaterThan(0);

    const retried = await sync.flush();
    expect(retried).toMatchObject({ status: 'idle', pending: 0 });
    const afterRetry = await summary(cookie);
    expect(afterRetry.xp).toBe(afterSave.xp);
    expect(afterRetry.seeds).toBe(afterSave.seeds);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]!.events[0]!.eventId).toBe(guestEventId);
    expect(guest.syncBatches()).toEqual([]);
    sync.dispose();
  });
});
