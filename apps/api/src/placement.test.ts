import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  accountExportResponseSchema,
  apiErrorSchema,
  placementAnswerResponseSchema,
  placementStartResponseSchema,
  type PlacementQuestion,
} from '@fluengo/contracts';
import type { PlacementBank } from '@fluengo/contracts/placement-bank';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { startTestApp, type RequestOptions, type TestApp } from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 30_000 });

const root = join(import.meta.dirname, '../../../content');
const bankOf = (course: string) =>
  JSON.parse(readFileSync(join(root, course, 'placement.json'), 'utf8')) as PlacementBank;
const catalog = loadCatalog(root);

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp({ catalog });
});
beforeEach(async () => {
  await t.reset();
});
afterAll(async () => {
  await t.close();
});

type Mode = 'right' | 'wrong' | 'dontKnow';
interface Started {
  attemptId: string;
  number: number;
  question: PlacementQuestion;
}

const answerKey = (course: string, questionId: string) =>
  bankOf(course)
    .bands.flatMap((band) => band.questions)
    .find((q) => q.questionId === questionId)!.answerId;

function answerFor(course: string, attemptId: string, question: PlacementQuestion, mode: Mode) {
  const ids = { attemptId, questionId: question.questionId };
  if (mode === 'dontKnow') return { ...ids, dontKnow: true };
  const right = answerKey(course, question.questionId);
  const wrong = question.options.find((o) => o.id !== right)!.id;
  return { ...ids, optionId: mode === 'right' ? right : wrong };
}

const start = async (course: string, init: RequestOptions = {}) => {
  const reply = await t.request('POST', '/placement', { ...init, body: { course } });
  expect(reply.status).toBe(200);
  return placementStartResponseSchema.parse(reply.body);
};
const answer = (body: unknown, init: RequestOptions = {}) =>
  t.request('POST', '/placement/answers', { ...init, body });
const errorOf = (reply: { status: number; body: unknown }) => [
  reply.status,
  apiErrorSchema.parse(reply.body).error.code,
];

async function finish(course: string, mode: Mode, init: RequestOptions = {}) {
  const first: Started = await start(course, init);
  const asked = [first.question.questionId];
  const sent: unknown[] = [];
  const texts = [JSON.stringify(first)];
  let current = first.question;
  for (;;) {
    const body = answerFor(course, first.attemptId, current, mode);
    sent.push(body);
    const reply = await answer(body, init);
    expect(reply.status).toBe(200);
    texts.push(reply.text);
    const next = placementAnswerResponseSchema.parse(reply.body);
    if (next.done) return { attemptId: first.attemptId, asked, sent, texts, result: next };
    expect(next.number).toBe(asked.length + 1);
    current = next.question;
    asked.push(current.questionId);
  }
}

describe.each(['en', 'es-CO'])('teste de nível de %s', (course) => {
  const { bands } = bankOf(course);

  it('sem conta, quem acerta tudo fica na última faixa e nenhuma resposta sai', async () => {
    const run = await finish(course, 'right');
    const top = bands.at(-1)!;
    expect(run.result).toEqual({
      done: true,
      level: top.level,
      suggestedLessonId: top.startLessonId,
    });
    expect(run.asked.length).toBeLessThanOrEqual(12);
    expect(new Set(run.asked).size).toBe(run.asked.length);
    // Só nomes de campo: a palavra pode aparecer no texto de uma pergunta.
    for (const text of run.texts) {
      expect(text).not.toMatch(/"\w*(answer|correct|unitId)\w*":/i);
    }
  });

  it.each<Mode>(['wrong', 'dontKnow'])('respostas %s levam ao começo', async (mode) => {
    const run = await finish(course, mode);
    expect(run.result).toEqual({
      done: true,
      level: bands[0]!.level,
      suggestedLessonId: bands[0]!.startLessonId,
    });
  });
});

describe('erros e adulteração', () => {
  it.each<[string, unknown]>([
    ['curso inexistente', { course: 'fr' }],
    ['campo a mais', { course: 'en', answers: [] }],
    ['sem corpo', undefined],
  ])('não começa com %s', async (_, body) => {
    expect(errorOf(await t.request('POST', '/placement', { body }))).toEqual([
      400,
      'VALIDATION_FAILED',
    ]);
  });

  it('recusa tentativa desconhecida', async () => {
    const { question } = await start('en');
    const body = answerFor('en', '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f', question, 'right');
    expect(errorOf(await answer(body))).toEqual([404, 'NOT_FOUND']);
  });

  it('recusa pergunta não feita, opção inexistente e estado enviado pelo cliente', async () => {
    const { attemptId, question } = await start('en');
    const other = bankOf('en')
      .bands.flatMap((band) => band.questions)
      .find((q) => q.questionId !== question.questionId)!;
    const good = answerFor('en', attemptId, question, 'right');
    const bad: unknown[] = [
      { attemptId, questionId: other.questionId, optionId: other.answerId },
      { attemptId, questionId: question.questionId, optionId: 'z' },
      { ...good, correct: true },
      { ...good, level: 'a1' },
      { ...good, dontKnow: true },
    ];
    for (const body of bad) {
      expect(errorOf(await answer(body))).toEqual([400, 'VALIDATION_FAILED']);
    }
    // Nada disso andou o teste.
    const reply = await answer(good);
    expect(reply.body).toMatchObject({ done: false, number: 2 });
  });

  it('reenvio devolve a mesma resposta, mesmo trocando a alternativa', async () => {
    const { attemptId, question } = await start('en');
    const body = answerFor('en', attemptId, question, 'wrong');
    const first = await answer(body);
    expect((await answer(body)).body).toEqual(first.body);
    expect((await answer(answerFor('en', attemptId, question, 'right'))).body).toEqual(first.body);
  });

  it('reenvios antigos e simultâneos não mudam o resultado', async () => {
    const run = await finish('en', 'right');
    for (const body of [...run.sent].reverse()) expect((await answer(body)).status).toBe(200);
    expect((await answer(run.sent.at(-1))).body).toEqual(run.result);

    const { attemptId, question } = await start('en');
    const body = answerFor('en', attemptId, question, 'right');
    const replies = await Promise.all(Array.from({ length: 5 }, () => answer(body)));
    for (const reply of replies) expect(reply.body).toEqual(replies[0]!.body);
    expect(replies[0]!.body).toMatchObject({ done: false, number: 2 });
  });

  it('mantém as regras de origem', async () => {
    const reply = await t.request('POST', '/placement', {
      body: { course: 'en' },
      origin: 'https://outro.example',
    });
    expect(errorOf(reply)).toEqual([403, 'ORIGIN_NOT_ALLOWED']);
  });
});

describe('quem responde', () => {
  it('a tentativa de uma conta só anda com ela', async () => {
    const ana = { cookie: (await t.register('ana@example.com')).cookie };
    const bia = { cookie: (await t.register('bia@example.com')).cookie };
    const { attemptId, question } = await start('en', ana);
    const body = answerFor('en', attemptId, question, 'right');
    expect(errorOf(await answer(body, bia))).toEqual([404, 'NOT_FOUND']);
    expect(errorOf(await answer(body))).toEqual([404, 'NOT_FOUND']);
    expect((await answer(body, ana)).body).toMatchObject({ done: false, number: 2 });
  });

  it('o reteste evita as perguntas da tentativa anterior da pessoa', async () => {
    const ana = { cookie: (await t.register('ana@example.com')).cookie };
    const before = await finish('en', 'right', ana);
    const again = await finish('en', 'right', ana);
    expect(again.asked.filter((id) => before.asked.includes(id))).toEqual([]);
    // Só a anterior é guardada, e o segundo reteste continua funcionando.
    await finish('en', 'right', ana);
    const { placement_attempts } = await t.db.dump();
    expect(placement_attempts).toHaveLength(1);
  });

  // As perguntas voltam em retestes: a exportação nunca diz o que foi acerto.
  it.each<Mode>(['right', 'wrong', 'dontKnow'])(
    'durante e depois do teste, a exportação traz o que se respondeu (%s), sem o acerto',
    async (mode) => {
      const ana = { cookie: (await t.register('ana@example.com')).cookie };
      const exported = async () => {
        const reply = await t.request('GET', '/account/export', ana);
        expect(reply.text).not.toMatch(/correct|answerId|nextId/i);
        return accountExportResponseSchema.parse(reply.body).events;
      };
      const event = (answers: unknown[], rest: object = {}) => ({
        kind: 'placement',
        course: 'en',
        startedAt: expect.any(String),
        answers,
        ...rest,
      });
      const first = await start('en', ana);
      const given: unknown[] = [];
      expect(await exported()).toEqual([event(given)]);
      let question = first.question;
      for (;;) {
        const body = answerFor('en', first.attemptId, question, mode);
        const reply = await answer(body, ana);
        const next = placementAnswerResponseSchema.parse(reply.body);
        const { questionId, optionId, dontKnow } = body as Record<string, unknown>;
        given.push(mode === 'dontKnow' ? { questionId, dontKnow } : { questionId, optionId });
        if (next.done) {
          const { level, suggestedLessonId } = next;
          expect(await exported()).toEqual([
            event(given, { result: { level, suggestedLessonId } }),
          ]);
          break;
        }
        expect(await exported()).toEqual([event(given)]);
        question = next.question;
      }
    },
  );

  it('excluir a conta apaga o teste', async () => {
    const ana = { cookie: (await t.register('ana@example.com')).cookie };
    await finish('en', 'right', ana);
    const gone = await t.request('DELETE', '/account', {
      ...ana,
      body: { password: 'senha-segura-1' },
    });
    expect(gone.status).toBe(204);
    expect((await t.db.dump()).placement_attempts).toEqual([]);
  });

  it('tentativa de visitante vence e é apagada', async () => {
    const { attemptId, question } = await start('en');
    t.advance(25 * 60 * 60);
    const body = answerFor('en', attemptId, question, 'right');
    expect(errorOf(await answer(body))).toEqual([404, 'NOT_FOUND']);
    await t.purge();
    expect((await t.db.dump()).placement_attempts).toEqual([]);
  });

  it('um banco republicado encerra as tentativas em andamento', async () => {
    const { attemptId, question } = await start('en');
    await t.db.orm.execute(sql`update placement_attempts set bank_version = 'antiga'`);
    const body = answerFor('en', attemptId, question, 'right');
    expect(errorOf(await answer(body))).toEqual([404, 'NOT_FOUND']);
  });
});

describe('limites', () => {
  it('uma turma de 40 na mesma rede faz o teste inteiro', async () => {
    const runs = [];
    for (let student = 0; student < 40; student++) runs.push(await finish('en', 'right'));
    expect(runs).toHaveLength(40);
  }, 180_000);

  it('um IP que insiste em começar é barrado, e volta na janela seguinte', async () => {
    let status = 200;
    let started = 0;
    while (status === 200 && started < 1000) {
      const reply = await t.request('POST', '/placement', { body: { course: 'en' } });
      status = reply.status;
      if (status === 200) started += 1;
      else {
        expect(errorOf(reply)).toEqual([429, 'RATE_LIMITED']);
        expect(Number(reply.headers.get('retry-after'))).toBeGreaterThan(0);
      }
    }
    expect(started).toBe(400);
    t.advance(3600);
    await start('en');
  }, 120_000);
});
it('pede nova sessão antes de trocar de dono no nível', async () => {
  const { cookie } = await t.register('nivel@example.com');
  const stale = { headers: { 'x-fluengo-expected-user': '11111111-1111-4111-8111-111111111111' } };
  const guest = { headers: { 'x-fluengo-expected-user': 'guest' } };
  const begin = (init: RequestOptions) =>
    t.request('POST', '/placement', { ...init, body: { course: 'en' } });
  expect(errorOf(await begin(stale))).toEqual([401, 'UNAUTHENTICATED']);
  expect(errorOf(await begin({ ...guest, cookie }))).toEqual([409, 'ACCOUNT_CHANGED']);
  expect((await t.db.dump()).placement_attempts).toEqual([]);
  const first = await start('en', { cookie });
  const body = answerFor('en', first.attemptId, first.question, 'right');
  expect(errorOf(await answer(body, stale))).toEqual([401, 'UNAUTHENTICATED']);
  expect(errorOf(await answer(body, { ...guest, cookie }))).toEqual([409, 'ACCOUNT_CHANGED']);
  expect(errorOf(await answer(body, guest))).toEqual([404, 'NOT_FOUND']);
  await start('en', guest);
});
