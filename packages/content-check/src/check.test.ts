import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sampleSteps } from '@fluengo/contracts/fixtures';
import { afterEach, describe, expect, it } from 'vitest';
import { checkContent } from './index.ts';

type Json = Record<string, unknown>;

const words = ['hello', 'bye', 'thanks', 'please', 'name'];
const vocabulary = (list = words) =>
  list.map((w) => ({ id: `en-${w}`, target: w, pt: `pt ${w}`, example: w, examplePt: w }));

const steps = (): Json[] =>
  [
    sampleSteps.teach,
    sampleSteps.tip,
    sampleSteps.dialogue,
    sampleSteps.choose,
    sampleSteps.listen,
    sampleSteps.order,
    sampleSteps.type,
    sampleSteps.match,
    sampleSteps.speak,
    sampleSteps.teach,
  ].map((step, i) => ({ ...step, id: `s${String(i + 1).padStart(2, '0')}` }));

const lesson = (n: number, extra: Json = {}): Json => ({
  id: `en-pre-a1-u01-l0${n}`,
  unitId: 'en-pre-a1-u01',
  order: n,
  title: 'Oi',
  goal: 'Cumprimentar.',
  minutes: 4,
  review: 'draft',
  vocabulary: vocabulary(),
  steps: steps(),
  ...extra,
});

const unitDir = 'en/pre-a1/unit-01';
const l1 = `${unitDir}/lesson-01.json`;
const l2 = `${unitDir}/lesson-02.json`;

function validFiles(): Record<string, unknown> {
  return {
    'en/course.json': { id: 'en', title: 'Inglês', locale: 'en-US', levels: ['pre-a1'] },
    [`${unitDir}/unit.json`]: {
      id: 'en-pre-a1-u01',
      course: 'en',
      level: 'pre-a1',
      order: 1,
      title: 'Conversas',
      goal: 'Cumprimentar.',
      lessons: ['en-pre-a1-u01-l01'],
    },
    [l1]: lesson(1),
  };
}

function withReview(review: Json): Record<string, unknown> {
  const files = validFiles();
  const unit = files[`${unitDir}/unit.json`] as Json;
  unit.lessons = ['en-pre-a1-u01-l01', 'en-pre-a1-u01-l02'];
  files[l2] = lesson(2, review);
  return files;
}

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));

function check(files: Record<string, unknown>) {
  const root = mkdtempSync(join(tmpdir(), 'content-'));
  roots.push(root);
  for (const [path, value] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof value === 'string' ? value : JSON.stringify(value));
  }
  return checkContent(root);
}

/** Valida o exemplo depois de alterar a primeira lição. */
function checkLesson(change: (lesson: Json, steps: Json[]) => void) {
  const files = validFiles();
  const target = files[l1] as Json & { steps: Json[] };
  change(target, target.steps);
  return check(files);
}

describe('content:check', () => {
  it('passa sem a pasta de conteúdo e com pasta vazia', () => {
    expect(checkContent(join(tmpdir(), 'nao-existe-fluengo'))).toEqual({ files: 0, errors: [] });
    expect(check({})).toEqual({ files: 0, errors: [] });
  });

  it('passa com conteúdo válido', () => {
    expect(check(validFiles())).toEqual({ files: 3, errors: [] });
  });

  it('passa com lição de revisão que só repete vocabulário', () => {
    expect(check(withReview({ vocabulary: vocabulary(['hello']) })).errors).toEqual([]);
  });

  it('confere só a sintaxe de histórias e teste de nível', () => {
    const files = { ...validFiles(), 'en/placement.json': {}, 'en/stories/cafe.json': {} };
    expect(check(files).errors).toEqual([]);
    expect(check({ 'en/placement.json': '{' }).errors[0]?.file).toBe('en/placement.json');
  });

  it('aponta arquivo, passo e motivo de erro de formato', () => {
    const { errors } = checkLesson((_l, s) => delete s[3]!.answerId);
    expect(errors).toEqual([
      { file: l1, step: 's04', reason: expect.stringContaining('answerId') },
    ]);
  });

  const problems: [string, (lesson: Json, steps: Json[]) => void, RegExp, string?][] = [
    ['campo extra', (l) => (l.extra = 1), /extra/],
    ['menos de 10 passos', (_l, s) => s.pop(), /10 a 14 passos/],
    [
      'mais de 14 passos',
      (_l, s) => {
        for (let n = 11; n <= 15; n++) s.push({ ...sampleSteps.teach, id: `s${n}` });
      },
      /10 a 14 passos/,
    ],
    [
      '3 tips',
      (_l, s) => {
        s[0] = { ...sampleSteps.tip, id: 's01' };
        s[9] = { ...sampleSteps.tip, id: 's10' };
      },
      /2 passos tip/,
    ],
    ['sem listen', (_l, s) => (s[4] = { ...sampleSteps.teach, id: 's05' }), /listen/],
    ['sem speak', (_l, s) => (s[8] = { ...sampleSteps.teach, id: 's09' }), /speak/],
    ['sem dialogue', (_l, s) => (s[2] = { ...sampleSteps.teach, id: 's03' }), /dialogue/],
    [
      'sem order nem type',
      (_l, s) => {
        s[5] = { ...sampleSteps.teach, id: 's06' };
        s[6] = { ...sampleSteps.teach, id: 's07' };
      },
      /order ou type/,
    ],
    ['4 palavras', (l) => (l.vocabulary = vocabulary(words.slice(1))), /5 a 8/],
    ['9 palavras', (l) => (l.vocabulary = vocabulary([...words, 'a', 'b', 'c', 'd'])), /5 a 8/],
    ['vocabulário repetido', (l) => (l.vocabulary = vocabulary([...words, 'hello'])), /repetido/],
    ['id de passo fora de ordem', (_l, s) => (s[1]!.id = 's07'), /s02/, 's07'],
    ['resposta inexistente', (_l, s) => (s[3]!.answerId = 'z'), /answerId/, 's04'],
    [
      'opção com id repetido',
      (_l, s) => {
        s[3]!.options = [
          { id: 'a', text: 'x' },
          { id: 'a', text: 'y' },
        ];
      },
      /repetid/,
      's04',
    ],
    [
      'opção com texto repetido',
      (_l, s) => {
        s[3]!.options = [
          { id: 'a', text: 'hello' },
          { id: 'b', text: 'Hello!' },
        ];
      },
      /repetid/,
      's04',
    ],
    [
      'correta sempre na mesma posição',
      (_l, s) => {
        s[4]!.answerId = 'a';
        s[9] = { ...sampleSteps.choose, id: 's10' };
      },
      /posição/,
    ],
    ['token que falta', (_l, s) => (s[5]!.tokens = ['I', 'am']), /token/, 's06'],
    [
      'tokens já na ordem da resposta',
      (_l, s) => {
        s[5]!.tokens = ['I', 'am', 'Ana'];
        s[5]!.answers = [['I', 'am', 'Ana']];
      },
      /embaralh/,
      's06',
    ],
    [
      'par repetido',
      (_l, s) => {
        const [first, second] = sampleSteps.match.pairs;
        s[7]!.pairs = [first, second, first];
      },
      /repetid/,
      's08',
    ],
    ['id da lição errado', (l) => (l.id = 'en-pre-a1-u01-l09'), /id/],
    ['unidade errada', (l) => (l.unitId = 'en-pre-a1-u02'), /unitId/],
    ['ordem errada', (l) => (l.order = 2), /order/],
  ];

  it.each(problems)('recusa %s', (_name, change, reason, step) => {
    const { errors } = checkLesson(change);
    const found = errors.find((e) => e.file === l1 && reason.test(e.reason));
    expect(found, JSON.stringify(errors)).toBeDefined();
    if (step) expect(found?.step).toBe(step);
  });

  it('recusa vocabulário ou teach novo na lição de revisão', () => {
    const { errors } = check(withReview({ vocabulary: vocabulary(['coffee']) }));
    expect(errors).toContainEqual({ file: l2, reason: expect.stringContaining('revisão') });
    const changed = steps();
    changed[0] = { ...changed[0], target: 'coffee' };
    const teach = check(withReview({ vocabulary: [], steps: changed })).errors;
    expect(teach).toContainEqual({
      file: l2,
      step: 's01',
      reason: expect.stringContaining('revisão'),
    });
  });

  it('recusa o mesmo id de vocabulário com outra palavra', () => {
    const other = vocabulary(['hello']).map((v) => ({ ...v, target: 'hi' }));
    const { errors } = check(withReview({ vocabulary: other }));
    expect(errors).toContainEqual({ file: l2, reason: expect.stringContaining('en-hello') });
  });

  it('recusa o mesmo id com qualquer dado diferente, e aceita o item idêntico', () => {
    const changed = vocabulary(['hello']).map((v) => ({ ...v, example: 'Outro exemplo.' }));
    expect(check(withReview({ vocabulary: changed })).errors).toContainEqual({
      file: l2,
      reason: expect.stringContaining('en-hello'),
    });
    expect(check(withReview({ vocabulary: vocabulary(['hello']) })).errors).toEqual([]);
  });

  it.each([
    ['speak', 8, 'Nice to meet...'],
    ['speak', 8, 'Me llamo…'],
    ['listen', 4, 'I am...'],
  ])('recusa reticências no target de %s: %s', (_type, index, target) => {
    const { errors } = checkLesson((_l, s) => (s[index]!.target = target));
    expect(errors).toEqual([
      {
        file: l1,
        step: `s0${index + 1}`,
        reason: expect.stringContaining('reticências'),
      },
    ]);
  });

  it.each([
    ['en/course.json', /course\.json/],
    [`${unitDir}/unit.json`, /unit\.json/],
  ])('exige %s', (path, reason) => {
    const files = validFiles();
    delete files[path];
    expect(check(files).errors.some((e) => reason.test(e.reason))).toBe(true);
  });

  it('confere as referências entre unidade e lição', () => {
    const missing = validFiles();
    delete missing[l1];
    expect(check(missing).errors).toContainEqual({
      file: `${unitDir}/unit.json`,
      reason: expect.stringContaining('lesson-01.json'),
    });
    const orphan = { ...validFiles(), [l2]: lesson(2) };
    expect(check(orphan).errors).toContainEqual({
      file: l2,
      reason: expect.stringContaining('unit.json'),
    });
  });

  it('confere curso, nível e número da unidade com a pasta', () => {
    const files = validFiles();
    Object.assign(files[`${unitDir}/unit.json`] as Json, {
      course: 'es-CO',
      level: 'a1',
      order: 2,
    });
    const reasons = check(files).errors.map((e) => e.reason);
    for (const field of ['course', 'level', 'order']) {
      expect(reasons.some((r) => r.startsWith(field))).toBe(true);
    }
  });

  it('recusa locale e níveis incoerentes no course.json', () => {
    const files = validFiles();
    Object.assign(files['en/course.json'] as Json, { locale: 'es-CO', levels: ['a1', 'pre-a1'] });
    const found = check(files).errors.filter((e) => e.file === 'en/course.json');
    expect(found.map((e) => e.reason)).toEqual([
      expect.stringContaining('locale'),
      expect.stringContaining('levels'),
    ]);
  });

  it('recusa arquivo fora do formato', () => {
    const files = { ...validFiles(), 'en/extra.json': {} };
    expect(check(files).errors).toContainEqual({
      file: 'en/extra.json',
      reason: expect.stringContaining('caminho'),
    });
  });
});
