import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  accountExportResponseSchema,
  deviceRegistrationResponseSchema,
  expectedUserHeader,
  profileResponseSchema,
  rankingResponseSchema,
  visitHeader,
  type CourseId,
  type LedgerEntry,
} from '@fluengo/contracts';
import { addDays, communityWeek, weekNumber, weekOf } from '@fluengo/learning';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { closeWeeks } from './community/badges.ts';
import { createProfiles } from './community/profile.ts';
import type { Orm } from './db/client.ts';
import { badges, closedWeeks, events, postReports, posts, profiles, users } from './db/schema.ts';
import { startTestApp, type TestApp } from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
const lessonId = catalog.course('en')!.body.units[0]!.lessons[0]!.id;
const lessonVersion = catalog.lesson(lessonId)!.body.version;
const password = 'senha-segura-1';
const DAY = 86_400;
const DAY_MS = DAY * 1000;
const HOUR_MS = 3_600_000;

let t: TestApp;
let personSeq = 0;

beforeAll(async () => {
  t = await startTestApp({ catalog });
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.reset();
  personSeq = 0;
});

const code = (reply: { status: number; body: { error?: { code?: string } } }) => [
  reply.status,
  reply.body?.error?.code,
];

const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function codeFor(n: number) {
  let value = n;
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out = alphabet[value % alphabet.length]! + out;
    value = Math.floor(value / alphabet.length);
  }
  return `FL-${out}`;
}

const profileOf = async (cookie: string, headers: Record<string, string> = {}) =>
  profileResponseSchema.parse((await t.request('GET', '/profile', { cookie, headers })).body);
const setProfile = (cookie: string, body: unknown, headers: Record<string, string> = {}) =>
  t.request('PUT', '/profile', { cookie, body, headers });
const rankingOf = async (
  cookie: string,
  language: string,
  week: 'current' | 'last' = 'last',
  headers: Record<string, string> = {},
) =>
  rankingResponseSchema.parse(
    (await t.request('GET', `/ranking?language=${language}&week=${week}`, { cookie, headers }))
      .body,
  );

async function addPerson(options: { community?: boolean; country?: string | null } = {}) {
  const userId = randomUUID();
  const email = `person-${personSeq}@example.test`;
  const publicId = codeFor(personSeq);
  personSeq += 1;
  await t.db.orm.insert(users).values({ id: userId, email, passwordHash: 'x' });
  await t.db.orm.insert(profiles).values({
    userId,
    publicId,
    country: options.country === undefined ? 'BR' : options.country,
    community: options.community ?? true,
  });
  return { userId, email, publicId };
}

interface EventInput {
  userId: string;
  kind: 'lesson' | 'review' | 'story' | 'help' | 'buy' | 'name';
  course?: CourseId;
  xp?: number;
  name?: string;
  occurredAt?: string;
  recordedAt?: Date | string | null;
}

async function addEvent(input: EventInput) {
  const eventId = randomUUID();
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  const base = { eventId, occurredAt, day: occurredAt.slice(0, 10) };
  const course = input.course ?? 'en';
  const xp = input.xp ?? 20;
  let entry: LedgerEntry;
  if (input.kind === 'lesson' || input.kind === 'review' || input.kind === 'story') {
    const study = {
      ...base,
      course,
      xp,
      seeds: xp,
      stage: 'filhote' as const,
      grants: [],
      milestones: [],
    };
    entry =
      input.kind === 'lesson'
        ? { ...study, kind: 'lesson', lessonId }
        : input.kind === 'review'
          ? { ...study, kind: 'review', itemId: 'en-hello' }
          : { ...study, kind: 'story', storyId: 'en-story-test' };
  } else if (input.kind === 'help') {
    entry = { ...base, kind: 'help', course, xp, seeds: xp };
  } else if (input.kind === 'name') {
    entry = { ...base, kind: 'name', name: input.name ?? 'Luna' };
  } else {
    entry = { ...base, kind: 'buy', itemId: 'mirtilos', cost: 10 };
  }
  const recordedAt =
    input.recordedAt === undefined
      ? new Date()
      : input.recordedAt === null
        ? null
        : new Date(input.recordedAt);
  await t.db.orm.insert(events).values({
    userId: input.userId,
    eventId,
    kind: input.kind === 'lesson' ? 'lessonCompleted' : input.kind,
    entry,
    receipt: { xpAwarded: 0 },
    recordedAt,
  });
  return eventId;
}

async function addPost(values: {
  id?: string;
  userId: string;
  questionId?: string | null;
  course?: CourseId;
  body?: string;
  createdAt: Date;
  helpedAt?: Date | null;
}) {
  const id = values.id ?? randomUUID();
  await t.db.orm.insert(posts).values({
    id,
    userId: values.userId,
    questionId: values.questionId ?? null,
    course: values.course ?? 'en',
    lessonId,
    body: values.body ?? 'Como se diz isso?',
    createdAt: values.createdAt,
    helpedAt: values.helpedAt ?? null,
  });
  return id;
}

describe('perfil', () => {
  it('nasce no primeiro GET, guarda país e nome do Flui, e não mostra e-mail nem id interno', async () => {
    const email = 'ana@example.test';
    const registered = await t.register(email);
    const cookie = registered.cookie!;
    const userId = registered.body.user.id as string;

    expect(code(await t.request('GET', '/profile'))).toEqual([401, 'UNAUTHENTICATED']);
    expect(
      code(
        await t.request('PUT', '/profile', {
          body: { country: null, community: true },
        }),
      ),
    ).toEqual([401, 'UNAUTHENTICATED']);
    expect(code(await t.request('GET', '/ranking?language=en'))).toEqual([401, 'UNAUTHENTICATED']);

    const firstReply = await t.request('GET', '/profile', { cookie });
    expect(firstReply.status).toBe(200);
    expect(firstReply.headers.get('cache-control')).toBe('no-store');
    const first = profileResponseSchema.parse(firstReply.body);
    expect(first).toMatchObject({
      fluiName: null,
      initial: 'F',
      country: null,
      community: false,
      badges: [],
      helped: 0,
      nextHelpXp: 5,
    });
    expect(first.publicId).toMatch(/^FL-[2-9A-HJKMNP-Z]{6}$/);
    expect(firstReply.text).not.toContain(email);
    expect(firstReply.text).not.toContain(userId);
    expect((await profileOf(cookie)).publicId).toBe(first.publicId);

    for (const bad of ['XX', 'UK', 'EU', 'ZZ', 'br', 'BR '])
      expect(code(await setProfile(cookie, { country: bad, community: true }))).toEqual([
        400,
        'VALIDATION_FAILED',
      ]);
    expect(code(await setProfile(cookie, { country: 'BR', community: true, extra: true }))).toEqual(
      [400, 'VALIDATION_FAILED'],
    );

    const savedReply = await setProfile(cookie, { country: 'BR', community: true });
    expect(savedReply.status).toBe(200);
    expect(profileResponseSchema.parse(savedReply.body)).toMatchObject({
      country: 'BR',
      community: true,
    });
    expect(savedReply.text).not.toContain(email);
    expect(savedReply.text).not.toContain(userId);

    const changed = await setProfile(
      cookie,
      { country: 'CO', community: false },
      { [expectedUserHeader]: randomUUID() },
    );
    expect(code(changed)).toEqual([409, 'ACCOUNT_CHANGED']);
    expect((await profileOf(cookie)).country).toBe('BR');

    await t.request('POST', '/progress/lessons', {
      cookie,
      body: {
        eventId: randomUUID(),
        lessonId,
        lessonVersion,
        occurredAt: new Date().toISOString(),
      },
    });
    const later = new Date(Date.now() - 60_000).toISOString();
    const earlier = new Date(Date.now() - 120_000).toISOString();
    // O nome mais novo no relógio do pedido chega primeiro; vale ele, não o último recebido.
    expect(
      (
        await t.request('PUT', '/flui/name', {
          cookie,
          body: { eventId: randomUUID(), occurredAt: later, name: 'Bia' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await t.request('PUT', '/flui/name', {
          cookie,
          body: { eventId: randomUUID(), occurredAt: earlier, name: 'Luna' },
        })
      ).status,
    ).toBe(200);
    expect(await profileOf(cookie)).toMatchObject({ fluiName: 'Bia-Flui', initial: 'B' });

    for (let i = 0; i < 5; i += 1) await addEvent({ userId, kind: 'help', xp: 5 });
    const helped = await profileOf(cookie);
    expect(helped).toMatchObject({ helped: 5, nextHelpXp: 8 });
    expect((await setProfile(cookie, { country: null, community: true })).status).toBe(200);
    expect(await profileOf(cookie)).toMatchObject({
      country: null,
      fluiName: 'Bia-Flui',
      initial: 'B',
    });
  });

  it('ensure é idempotente e people busca em lote só quem participa', async () => {
    const store = createProfiles(t.db.orm, () => new Date());
    const registered = await t.register('ana@example.test');
    const userId = registered.body.user.id as string;
    const created = await t.db.orm.transaction((tx) => store.ensure(tx, userId));
    const again = await t.db.orm.transaction((tx) => store.ensure(tx, userId));
    expect(created.publicId).toMatch(/^FL-[2-9A-HJKMNP-Z]{6}$/);
    expect(again.publicId).toBe(created.publicId);
    expect((await store.of(userId)).publicId).toBe(created.publicId);

    const peopleIds = Array.from({ length: 10 }, () => randomUUID());
    const rows = peopleIds.map((id, i) => ({
      id,
      email: `lote-${i}@example.test`,
      passwordHash: 'x',
    }));
    await t.db.orm.insert(users).values(rows);
    await t.db.orm.insert(profiles).values(
      peopleIds.map((id, i) => ({
        userId: id,
        publicId: codeFor(i + 1),
        country: 'CO',
        community: i !== 0,
      })),
    );
    const withoutProfile = randomUUID();
    await t.db.orm.insert(users).values({
      id: withoutProfile,
      email: 'sem-perfil@example.test',
      passwordHash: 'x',
    });
    await addEvent({
      userId: peopleIds[1]!,
      kind: 'name',
      name: 'Luna',
      occurredAt: '2027-01-01T12:00:00.000Z',
    });
    await addEvent({
      userId: peopleIds[1]!,
      kind: 'name',
      name: 'Bia',
      occurredAt: '2027-01-02T12:00:00.000Z',
    });
    await t.db.orm.insert(badges).values([
      { userId: peopleIds[1]!, week: '2026-12-07', kind: 'gold', language: 'en' },
      { userId: peopleIds[1]!, week: '2026-12-14', kind: 'silver', language: 'en' },
      { userId: peopleIds[1]!, week: '2026-12-21', kind: 'bronze', language: 'en' },
      { userId: peopleIds[1]!, week: '2026-12-28', kind: 'gold', language: 'en' },
      { userId: peopleIds[2]!, week: '2026-12-28', kind: 'full-week', language: '' },
    ]);

    let queries = 0;
    const counting = new Proxy(t.db.orm, {
      get(target, property) {
        if (['select', 'insert', 'update', 'delete'].includes(String(property))) queries += 1;
        const value = Reflect.get(target, property) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }) as Orm;
    const map = await store.people(
      counting,
      [...peopleIds, withoutProfile, peopleIds[1]!],
      'pt-BR',
    );
    expect(queries).toBe(3);
    expect(map.has(peopleIds[0]!)).toBe(false);
    expect(map.has(withoutProfile)).toBe(false);
    expect(map.size).toBe(9);
    expect(map.get(peopleIds[1]!)).toMatchObject({
      publicId: codeFor(2),
      fluiName: 'Bia-Flui',
      initial: 'B',
      country: 'CO',
    });
    expect(map.get(peopleIds[1]!)!.badges.map((badge) => badge.week)).toEqual([
      '2026-12-28',
      '2026-12-21',
      '2026-12-14',
    ]);
    expect(map.get(peopleIds[1]!)!.badges[0]).toMatchObject({
      kind: 'gold',
      language: 'en',
      weekNumber: weekNumber('2026-12-28'),
    });
    expect(map.get(peopleIds[2]!)!.fluiName).toBeNull();
    expect(map.get(peopleIds[2]!)!.initial).toBe('F');
    expect(map.get(peopleIds[2]!)!.badges).toEqual([
      {
        kind: 'full-week',
        language: null,
        week: '2026-12-28',
        weekNumber: weekNumber('2026-12-28'),
      },
    ]);
  });
});

describe('ranking', () => {
  it('soma por dia de Brasília com teto, desempata por quem chegou antes, junta idiomas e esconde quem não participa', async () => {
    const ana = await t.register('ana@example.test');
    const anaCookie = ana.cookie!;
    const anaId = ana.body.user.id as string;
    const anaProfile = profileResponseSchema.parse(
      (await setProfile(anaCookie, { country: 'BR', community: true })).body,
    );

    const bob = await addPerson();
    const carol = await addPerson();
    const dave = await addPerson({ community: false });
    const last = weekOf(addDays(communityWeek(new Date()).week, -7));
    const at = (day: number, hour: number) =>
      new Date(last.startsAt.getTime() + day * DAY_MS + hour * HOUR_MS);

    // Ana: 600 num dia (teto 400) e 500 no outro (teto 400) = 800; chega aos 800 às 12h do dia 2.
    await addEvent({
      userId: anaId,
      kind: 'lesson',
      xp: 300,
      recordedAt: at(1, 12),
    });
    await addEvent({
      userId: anaId,
      kind: 'review',
      course: 'en-es',
      xp: 300,
      recordedAt: at(1, 13),
    });
    await addEvent({ userId: anaId, kind: 'story', xp: 500, recordedAt: at(2, 12) });

    // Bob: 400 nos dois dias = 800, mas chega aos 800 às 11h do dia 2.
    await addEvent({ userId: bob.userId, kind: 'lesson', xp: 400, recordedAt: at(1, 10) });
    await addEvent({
      userId: bob.userId,
      kind: 'review',
      course: 'en-es',
      xp: 400,
      recordedAt: at(2, 11),
    });
    await addEvent({
      userId: bob.userId,
      kind: 'lesson',
      course: 'es-CO',
      xp: 50,
      recordedAt: at(1, 9),
    });
    // Compra não pontua.
    await addEvent({ userId: bob.userId, kind: 'buy', recordedAt: at(2, 12) });

    // Carol: lição, revisão, história e ajuda somam 400 no mesmo dia.
    await addEvent({ userId: carol.userId, kind: 'lesson', xp: 20, recordedAt: at(1, 8) });
    await addEvent({ userId: carol.userId, kind: 'review', xp: 30, recordedAt: at(1, 9) });
    await addEvent({ userId: carol.userId, kind: 'story', xp: 50, recordedAt: at(1, 10) });
    await addEvent({ userId: carol.userId, kind: 'help', xp: 300, recordedAt: at(1, 11) });

    // Dave não participa, mesmo com XP maior.
    await addEvent({ userId: dave.userId, kind: 'lesson', xp: 1000, recordedAt: at(1, 8) });

    const reply = await t.request('GET', '/ranking?language=en&week=last', {
      cookie: anaCookie,
    });
    expect(reply.status).toBe(200);
    expect(reply.headers.get('cache-control')).toBe('no-store');
    const en = rankingResponseSchema.parse(reply.body);
    expect(en).toMatchObject({
      language: 'en',
      week: last.week,
      weekNumber: last.weekNumber,
      endsAt: last.endsAt.toISOString(),
      participating: true,
      me: { position: 2, xp: 800 },
    });
    expect(en.entries.map((entry) => [entry.person.publicId, entry.position, entry.xp])).toEqual([
      [bob.publicId, 1, 800],
      [anaProfile.publicId, 2, 800],
      [carol.publicId, 3, 400],
    ]);
    expect(en.entries.map((entry) => entry.me)).toEqual([false, true, false]);
    expect(en.entries[1]!.person.fluiName).toBeNull();
    expect(en.entries[1]!.person.initial).toBe('F');
    expect(reply.text).not.toContain('ana@example.test');
    expect(reply.text).not.toContain(anaId);
    expect(reply.text).not.toContain(bob.email);
    expect(reply.text).not.toContain(bob.userId);
    expect(reply.text).not.toContain(dave.email);
    expect(reply.text).not.toContain(dave.userId);

    const es = await rankingOf(anaCookie, 'es', 'last');
    expect(es.entries).toHaveLength(1);
    expect(es.entries[0]).toMatchObject({
      position: 1,
      xp: 50,
      person: { publicId: bob.publicId },
    });
    expect(await rankingOf(anaCookie, 'pt', 'last')).toMatchObject({
      entries: [],
      me: null,
    });
  });

  it('vira a semana na segunda-feira à meia-noite de Brasília', async () => {
    const ana = await t.register('ana@example.test');
    const cookie = ana.cookie!;
    const userId = ana.body.user.id as string;
    await setProfile(cookie, { country: 'BR', community: true });
    const current = communityWeek(new Date());
    const boundary = current.startsAt;

    await addEvent({
      userId,
      kind: 'lesson',
      xp: 10,
      recordedAt: new Date(boundary.getTime() - 1),
    });
    await addEvent({
      userId,
      kind: 'lesson',
      xp: 20,
      recordedAt: boundary,
    });

    expect(await rankingOf(cookie, 'en', 'last')).toMatchObject({
      weekNumber: weekNumber(addDays(current.week, -7)),
      entries: [{ position: 1, xp: 10 }],
      me: { position: 1, xp: 10 },
    });
    expect(await rankingOf(cookie, 'en', 'current')).toMatchObject({
      week: current.week,
      weekNumber: current.weekNumber,
      entries: [{ position: 1, xp: 20 }],
      me: { position: 1, xp: 20 },
    });
  });

  it('quem desliga a comunidade sai do ranking na hora, e evento sem recorded_at não conta', async () => {
    const ana = await t.register('ana@example.test');
    const bia = await t.register('bia@example.test');
    const carol = await addPerson();
    const anaId = ana.body.user.id as string;
    const biaId = bia.body.user.id as string;
    await setProfile(ana.cookie!, { country: 'BR', community: true });
    const biaProfile = profileResponseSchema.parse(
      (await setProfile(bia.cookie!, { country: 'BR', community: true })).body,
    );
    const last = weekOf(addDays(communityWeek(new Date()).week, -7));
    const when = new Date(last.startsAt.getTime() + 2 * DAY_MS + 12 * HOUR_MS);

    await addEvent({ userId: anaId, kind: 'lesson', xp: 20, recordedAt: when });
    await addEvent({ userId: biaId, kind: 'lesson', xp: 50, recordedAt: when });
    // Sem recorded_at, não entra mesmo com occurredAt na semana.
    await addEvent({
      userId: anaId,
      kind: 'lesson',
      xp: 500,
      occurredAt: when.toISOString(),
      recordedAt: null,
    });
    await addEvent({
      userId: carol.userId,
      kind: 'lesson',
      xp: 900,
      occurredAt: when.toISOString(),
      recordedAt: null,
    });

    expect(
      (await rankingOf(ana.cookie!, 'en', 'last')).entries.map((e) => e.person.publicId),
    ).toEqual([biaProfile.publicId, (await profileOf(ana.cookie!)).publicId]);
    expect((await rankingOf(ana.cookie!, 'en', 'last')).me).toEqual({ position: 2, xp: 20 });

    const off = await setProfile(bia.cookie!, { country: 'BR', community: false });
    expect(profileResponseSchema.parse(off.body).community).toBe(false);
    const asBia = await rankingOf(bia.cookie!, 'en', 'last');
    expect(asBia).toMatchObject({ participating: false, me: null });
    expect(asBia.entries.map((entry) => entry.person.publicId)).not.toContain(biaProfile.publicId);
    const asAna = await rankingOf(ana.cookie!, 'en', 'last');
    expect(asAna.entries.map((entry) => entry.person.publicId)).toEqual([
      (await profileOf(ana.cookie!)).publicId,
    ]);
    expect(asAna.me).toEqual({ position: 1, xp: 20 });
    expect(await rankingOf(ana.cookie!, 'en', 'last')).toMatchObject({
      entries: [{ xp: 20 }],
    });
    expect(asAna.entries.some((entry) => entry.person.publicId === carol.publicId)).toBe(false);
  });

  it('mostra até 50 lugares e o meu lugar mesmo fora deles', async () => {
    const ana = await t.register('ana@example.test');
    const cookie = ana.cookie!;
    const anaId = ana.body.user.id as string;
    await setProfile(cookie, { country: 'BR', community: true });
    const last = weekOf(addDays(communityWeek(new Date()).week, -7));
    for (let i = 0; i < 51; i += 1) {
      const person = await addPerson();
      await addEvent({
        userId: person.userId,
        kind: 'lesson',
        xp: 1000 - i,
        recordedAt: new Date(last.startsAt.getTime() + i * 60_000),
      });
    }
    await addEvent({
      userId: anaId,
      kind: 'lesson',
      xp: 1,
      recordedAt: new Date(last.endsAt.getTime() - HOUR_MS),
    });

    const reply = await t.request('GET', '/ranking?language=en&week=last', { cookie });
    const body = rankingResponseSchema.parse(reply.body);
    expect(body.entries).toHaveLength(50);
    expect(body.entries.map((entry) => entry.position)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 1),
    );
    expect(body.entries.some((entry) => entry.me)).toBe(false);
    expect(body.me).toEqual({ position: 52, xp: 1 });
    expect(body.participating).toBe(true);
  });

  it('XP de visitante ganho numa semana passa para a conta e conta naquela semana', async () => {
    const email = 'gu@example.test';
    await t.register(email);
    const opened = await t.request('POST', '/device/registration', {
      body: { client: 'web', appVersion: '1.0.0', locale: 'pt-BR' },
    });
    expect(opened.status).toBe(200);
    const install = opened.cookie!;
    const { visit } = deviceRegistrationResponseSchema.parse(opened.body);
    const completed = await t.request('POST', '/progress/lessons', {
      cookie: install,
      headers: { [expectedUserHeader]: 'guest', [visitHeader]: visit },
      body: {
        eventId: randomUUID(),
        lessonId,
        lessonVersion,
        occurredAt: new Date().toISOString(),
      },
    });
    expect(completed.status).toBe(200);
    expect(completed.body.xpAwarded).toBe(20);

    t.advance(7 * DAY);
    const login = await t.request('POST', '/session', {
      cookie: install,
      body: { email, password, client: 'web' },
    });
    expect(login.status).toBe(200);
    const session = login.cookie!;
    expect((await t.request('GET', '/progress/summary', { cookie: session })).body.xp).toBe(20);
    expect((await setProfile(session, { country: 'BR', community: true })).status).toBe(200);

    const last = await rankingOf(session, 'en', 'last');
    expect(last.entries).toHaveLength(1);
    expect(last.entries[0]).toMatchObject({ position: 1, xp: 20, me: true });
    expect(last.me).toEqual({ position: 1, xp: 20 });
    const current = await rankingOf(session, 'en', 'current');
    expect(current).toMatchObject({ entries: [], me: null, participating: true });
  });
});

describe('selos e fechamento', () => {
  it('fecha da semana mais antiga com atividade até a passada, dá os selos e fechar duas vezes não muda', async () => {
    const W = '2027-01-04';
    const week = weekOf(W);
    const before = weekOf(addDays(W, -7));
    const closeNow = () => new Date('2027-01-11T12:00:00.000Z');
    const at = (day: number, hour = 12) =>
      new Date(week.startsAt.getTime() + day * DAY_MS + hour * HOUR_MS);

    const a = await addPerson();
    const b = await addPerson();
    const c = await addPerson();
    const d = await addPerson();
    const e = await addPerson();
    const f = await addPerson();
    const hidden = await addPerson({ community: false });

    // Semana anterior: só d pontua; precisa fechar também, mesmo vazia de outros.
    await addEvent({
      userId: d.userId,
      kind: 'lesson',
      xp: 40,
      recordedAt: new Date(before.startsAt.getTime() + DAY_MS + HOUR_MS),
    });
    // Ranking de inglês na semana W: a, b, c, d.
    await addEvent({ userId: a.userId, kind: 'lesson', xp: 100, recordedAt: at(0, 10) });
    await addEvent({ userId: b.userId, kind: 'lesson', xp: 80, recordedAt: at(0, 11) });
    await addEvent({ userId: c.userId, kind: 'lesson', xp: 60, recordedAt: at(0, 12) });
    await addEvent({ userId: d.userId, kind: 'lesson', xp: 40, recordedAt: at(0, 13) });
    await addEvent({
      userId: hidden.userId,
      kind: 'lesson',
      xp: 999,
      recordedAt: at(0, 9),
    });
    // Espanhol: só e.
    await addEvent({
      userId: e.userId,
      kind: 'lesson',
      course: 'es-CO',
      xp: 50,
      recordedAt: at(1, 10),
    });
    // Semana completa: f estuda nos sete dias.
    for (let day = 0; day < 7; day += 1)
      await addEvent({ userId: f.userId, kind: 'review', xp: 1, recordedAt: at(day, 11) });

    const asker1 = await addPerson();
    const asker2 = await addPerson();
    const teacher = await addPerson();
    const helper = await addPerson();
    const own = await addPerson();
    const q1 = await addPost({ userId: asker1.userId, createdAt: at(1, 8) });
    const q2 = await addPost({ userId: asker2.userId, createdAt: at(1, 8) });
    const q3 = await addPost({ userId: asker1.userId, createdAt: at(1, 8) });
    const q4 = await addPost({ userId: asker1.userId, createdAt: at(1, 8) });
    const q5 = await addPost({ userId: asker1.userId, createdAt: at(1, 8) });
    const q6 = await addPost({ userId: own.userId, createdAt: at(1, 8) });
    // teacher: duas pessoas diferentes marcaram "me ajudou".
    await addPost({
      userId: teacher.userId,
      questionId: q1,
      createdAt: at(1, 9),
      helpedAt: at(1, 10),
    });
    await addPost({
      userId: teacher.userId,
      questionId: q2,
      createdAt: at(1, 9),
      helpedAt: at(1, 11),
    });
    // helper: três dúvidas diferentes; teacher empataria em 1 pessoa distinta (asker1).
    await addPost({
      userId: helper.userId,
      questionId: q3,
      createdAt: at(1, 9),
      helpedAt: at(1, 10),
    });
    await addPost({
      userId: helper.userId,
      questionId: q4,
      createdAt: at(1, 9),
      helpedAt: at(1, 10),
    });
    await addPost({ userId: helper.userId, questionId: q5, createdAt: at(1, 9) });
    // Resposta à própria dúvida não conta.
    await addPost({
      userId: own.userId,
      questionId: q6,
      createdAt: at(1, 9),
      helpedAt: at(1, 10),
    });
    // Fora da semana não conta.
    await addPost({
      userId: helper.userId,
      questionId: q1,
      createdAt: at(8, 9),
      helpedAt: at(8, 10),
    });

    await closeWeeks(t.db.orm, closeNow);
    const rows = await t.db.orm.select().from(badges);
    const has = (userId: string, kind: string, language: string, targetWeek = W) =>
      rows.some(
        (row) =>
          row.userId === userId &&
          row.kind === kind &&
          row.language === language &&
          row.week === targetWeek,
      );
    expect(has(a.userId, 'gold', 'en')).toBe(true);
    expect(has(b.userId, 'silver', 'en')).toBe(true);
    expect(has(c.userId, 'bronze', 'en')).toBe(true);
    expect(has(d.userId, 'gold', 'en')).toBe(false);
    expect(has(d.userId, 'gold', 'en', before.week)).toBe(true);
    expect(has(e.userId, 'gold', 'es')).toBe(true);
    expect(rows.filter((row) => row.kind === 'teacher')).toEqual([
      expect.objectContaining({ userId: teacher.userId, language: 'en', week: W }),
    ]);
    expect(rows.filter((row) => row.kind === 'helper')).toEqual([
      expect.objectContaining({ userId: helper.userId, language: 'en', week: W }),
    ]);
    expect(rows.filter((row) => row.kind === 'full-week')).toEqual([
      expect.objectContaining({ userId: f.userId, language: '', week: W }),
    ]);
    expect(rows.some((row) => row.userId === hidden.userId)).toBe(false);
    expect(rows.some((row) => row.userId === own.userId)).toBe(false);

    const closedList = await t.db.orm.select().from(closedWeeks);
    expect(closedList.map((row) => row.week).sort()).toEqual([before.week, W]);
    expect(closedList.find((row) => row.week === W)?.closedAt).toEqual(closeNow());

    const sorted = (list: typeof rows) =>
      list.map((row) => `${row.userId}|${row.week}|${row.kind}|${row.language}`).sort();
    await closeWeeks(t.db.orm, closeNow);
    const again = await t.db.orm.select().from(badges);
    expect(sorted(again)).toEqual(sorted(rows));
    expect(await t.db.orm.select().from(closedWeeks)).toHaveLength(2);

    const store = createProfiles(t.db.orm, () => new Date());
    const people = await store.people(
      t.db.orm,
      [a.userId, f.userId, d.userId, hidden.userId],
      'pt-BR',
    );
    expect(people.has(hidden.userId)).toBe(false);
    expect(people.get(a.userId)!.badges).toEqual([
      expect.objectContaining({ kind: 'gold', language: 'en', week: W, weekNumber: 1 }),
    ]);
    expect(people.get(f.userId)!.badges).toEqual([
      expect.objectContaining({
        kind: 'full-week',
        language: null,
        week: W,
        weekNumber: 1,
      }),
    ]);
    expect(people.get(d.userId)!.badges).toEqual([
      expect.objectContaining({ kind: 'gold', language: 'en', week: before.week }),
    ]);
  });
});

describe('dados da conta', () => {
  it('exporta perfil, selos e publicações da comunidade', async () => {
    const email = 'exporta@example.test';
    const registered = await t.register(email);
    const cookie = registered.cookie!;
    const userId = registered.body.user.id as string;
    const profile = await profileOf(cookie);
    expect((await setProfile(cookie, { country: 'CO', community: true })).status).toBe(200);
    await t.db.orm.insert(badges).values([
      { userId, week: '2026-12-21', kind: 'silver', language: 'en' },
      { userId, week: '2026-12-28', kind: 'gold', language: 'en' },
      { userId, week: '2026-12-28', kind: 'full-week', language: '' },
    ]);
    const questionId = await addPost({
      userId,
      body: 'Dúvida exportada',
      createdAt: new Date('2026-12-29T10:00:00.000Z'),
    });
    const answerId = await addPost({
      userId,
      questionId,
      body: 'Resposta exportada',
      createdAt: new Date('2026-12-29T11:00:00.000Z'),
      helpedAt: new Date('2026-12-29T12:00:00.000Z'),
    });
    const other = await addPerson();
    const otherPostId = await addPost({
      userId: other.userId,
      body: 'Publicação de outra pessoa',
      createdAt: new Date('2026-12-29T13:00:00.000Z'),
    });
    await t.db.orm.insert(postReports).values([
      {
        postId: otherPostId,
        userId,
        reason: 'spam',
        createdAt: new Date('2026-12-29T14:00:00.000Z'),
      },
      {
        postId: questionId,
        userId: other.userId,
        reason: 'offensive',
        createdAt: new Date('2026-12-29T15:00:00.000Z'),
      },
    ]);

    const reply = await t.request('GET', '/account/export', { cookie });
    expect(reply.status).toBe(200);
    const data = accountExportResponseSchema.parse(reply.body);
    expect(data.community).toMatchObject({
      publicId: profile.publicId,
      country: 'CO',
      community: true,
    });
    expect(data.community!.badges).toEqual([
      expect.objectContaining({ kind: 'gold', language: 'en', week: '2026-12-28', weekNumber: 53 }),
      expect.objectContaining({
        kind: 'full-week',
        language: null,
        week: '2026-12-28',
        weekNumber: 53,
      }),
      expect.objectContaining({
        kind: 'silver',
        language: 'en',
        week: '2026-12-21',
        weekNumber: 52,
      }),
    ]);
    expect(data.community!.posts).toEqual([
      {
        id: questionId,
        questionId: null,
        lessonId,
        text: 'Dúvida exportada',
        createdAt: '2026-12-29T10:00:00.000Z',
      },
      {
        id: answerId,
        questionId,
        lessonId,
        text: 'Resposta exportada',
        createdAt: '2026-12-29T11:00:00.000Z',
      },
    ]);
    expect(data.community!.reports).toEqual([
      { postId: otherPostId, reason: 'spam', createdAt: '2026-12-29T14:00:00.000Z' },
    ]);
    expect(reply.text).not.toContain('Publicação de outra pessoa');
    expect(reply.text).not.toContain(other.email);
  });

  it('excluir a conta apaga perfil, selos, publicações e eventos da comunidade', async () => {
    const registered = await t.register('apaga@example.test');
    const cookie = registered.cookie!;
    const userId = registered.body.user.id as string;
    await profileOf(cookie);
    await setProfile(cookie, { country: 'BR', community: true });
    await t.db.orm.insert(badges).values({
      userId,
      week: '2026-12-28',
      kind: 'gold',
      language: 'en',
    });
    const postId = await addPost({
      userId,
      body: 'Vou apagar',
      createdAt: new Date('2026-12-29T10:00:00.000Z'),
    });
    await addEvent({ userId, kind: 'lesson', xp: 20 });
    await t.db.orm.insert(postReports).values({
      postId,
      userId,
      reason: 'spam',
      createdAt: new Date('2026-12-29T10:05:00.000Z'),
    });

    const removed = await t.request('DELETE', '/account', {
      cookie,
      body: { password },
    });
    expect(removed.status).toBe(204);
    const dump = await t.db.dump();
    expect(dump.profiles).toHaveLength(0);
    expect(dump.badges).toHaveLength(0);
    expect(dump.posts).toHaveLength(0);
    expect(dump.post_reports).toHaveLength(0);
    expect(dump.events).toHaveLength(0);
    expect(await t.db.orm.select().from(profiles).where(eq(profiles.userId, userId))).toHaveLength(
      0,
    );
  });
});
