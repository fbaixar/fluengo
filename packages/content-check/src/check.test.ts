import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleSteps } from '@fluengo/contracts/fixtures';
import type { Story as ContractStory } from '@fluengo/contracts';
import type { PlacementBank } from '@fluengo/contracts/placement-bank';
import { afterEach, describe, expect, it } from 'vitest';
import { checkContent } from './index.ts';
import { checkPlacement } from './placement.ts';
import type { CourseInfo, Fail } from './shared.ts';
import { checkStory } from './story.ts';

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
    'en/course.json': {
      id: 'en',
      title: 'Inglês',
      from: 'pt-BR',
      locale: 'en-US',
      levels: ['pre-a1'],
    },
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

  it('mantém os cursos atuais válidos', () => {
    const root = fileURLToPath(new URL('../../../content', import.meta.url));
    const report = checkContent(root);
    expect(report.files).toBeGreaterThan(0);
    expect(report.errors).toEqual([]);
  });

  it('passa com lição de revisão que só repete vocabulário', () => {
    expect(check(withReview({ vocabulary: vocabulary(['hello']) })).errors).toEqual([]);
  });

  it('aponta JSON inválido em histórias e teste de nível', () => {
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

  it('aceita curso novo em construção, mesmo com unidades e sem histórias nem placement', () => {
    const files = {
      'en-es/course.json': {
        id: 'en-es',
        title: 'Inglês para espanhóis',
        from: 'es-CO',
        locale: 'en-US',
        levels: ['pre-a1'],
      },
      'en-es/pre-a1/unit-01/unit.json': {
        id: 'en-es-pre-a1-u01',
        course: 'en-es',
        level: 'pre-a1',
        order: 1,
        title: 'Conversas',
        goal: 'Cumprimentar.',
        lessons: ['en-es-pre-a1-u01-l01'],
      },
      'en-es/pre-a1/unit-01/lesson-01.json': lesson(1, {
        id: 'en-es-pre-a1-u01-l01',
        unitId: 'en-es-pre-a1-u01',
      }),
    };
    expect(check(files)).toEqual({ files: 3, errors: [] });
  });

  it('aceita pastas dos cursos novos sem confundir en com en-es', () => {
    const files = {
      'en-es/course.json': {
        id: 'en-es',
        title: 'Inglês para espanhóis',
        from: 'es-CO',
        locale: 'en-US',
        levels: ['pre-a1'],
      },
      'pt-BR/course.json': {
        id: 'pt-BR',
        title: 'Português para espanhóis',
        from: 'es-CO',
        locale: 'pt-BR',
        levels: ['pre-a1'],
      },
    };
    expect(check(files).errors).toEqual([]);
    const wrong = {
      ...files,
      'en-es/unit.json': {},
    };
    expect(check(wrong).errors).toContainEqual({
      file: 'en-es/unit.json',
      reason: expect.stringContaining('caminho'),
    });
    const confused = {
      ...files,
      'en/course.json': {
        id: 'en-es',
        title: 'Inglês',
        from: 'es-CO',
        locale: 'en-US',
        levels: ['pre-a1'],
      },
    };
    expect(check(confused).errors).toContainEqual({
      file: 'en/course.json',
      reason: expect.stringContaining('"en"'),
    });
  });
});

const storyFile = 'en/stories/cafe.json';
const bankFile = 'en/placement.json';

const story = (): Json => ({
  id: 'en-story-cafe',
  course: 'en',
  level: 'pre-a1',
  fromUnitId: 'en-pre-a1-u01',
  title: { target: 'Coffee', pt: 'Café' },
  summary: 'Ana pede um café.',
  minutes: 3,
  review: 'draft',
  characters: [{ id: 'ana', name: 'Ana', role: 'Cliente' }],
  glossary: [{ target: 'coffee', pt: 'café' }],
  scenes: [
    {
      id: 'c01',
      lines: [
        { speaker: 'narration', target: 'Ana wants coffee.', pt: 'Ana quer café.' },
        { speaker: 'ana', target: 'Hello!', pt: 'Olá!' },
      ],
      question: { ...sampleSteps.choose, id: 's01' },
    },
  ],
});

const bankQuestion = (n: number): Json => ({
  questionId: `en-q${n}`,
  unitId: 'en-pre-a1-u01',
  prompt: `Pergunta ${n}`,
  options: [
    { id: 'a', text: 'hello' },
    { id: 'b', text: 'bye' },
    { id: 'c', text: 'name' },
  ],
  answerId: ['a', 'b', 'c'][n % 3],
});

const bank = (): Json => ({
  course: 'en',
  review: 'draft',
  bands: [
    {
      level: 'pre-a1',
      startLessonId: 'en-pre-a1-u01-l01',
      questions: [1, 2, 3, 4, 5, 6].map(bankQuestion),
    },
  ],
});

type Story = {
  [key: string]: unknown;
  characters: Json[];
  glossary: Json[];
  scenes: { id: string; lines: Json[]; question?: Json }[];
};
type Bank = {
  [key: string]: unknown;
  bands: { level: string; startLessonId: string; questions: Json[] }[];
};

function checkWith(file: string, value: unknown) {
  return check({ ...validFiles(), [file]: value });
}

function expectProblem(errors: { file: string; reason: string }[], file: string, reason: RegExp) {
  const found = errors.find((e) => e.file === file && reason.test(e.reason));
  expect(found, JSON.stringify(errors)).toBeDefined();
}

describe('content:check de histórias', () => {
  it('passa com história válida', () => {
    expect(checkWith(storyFile, story()).errors).toEqual([]);
  });

  const problems: [string, (s: Story) => void, RegExp][] = [
    ['formato vazio', (s) => delete s.scenes[0]!.lines[0]!.pt, /pt/],
    ['texto vazio', (s) => (s.scenes[0]!.lines[0]!.target = ' '), /texto vazio/],
    ['id que não bate com o arquivo', (s) => (s.id = 'en-story-tea'), /"en-story-cafe"/],
    ['curso errado', (s) => (s.course = 'es-CO'), /course/],
    ['nível fora do curso', (s) => (s.level = 'a1'), /level/],
    ['unidade inexistente', (s) => (s.fromUnitId = 'en-pre-a1-u09'), /unidade .* não existe/],
    ['personagem inexistente', (s) => (s.scenes[0]!.lines[1]!.speaker = 'bia'), /"bia"/],
    ['personagem sem fala', (s) => s.characters.push({ id: 'bo', name: 'Bo', role: 'x' }), /"bo"/],
    ['personagem repetido', (s) => s.characters.push({ ...s.characters[0]! }), /repetido/],
    ['personagem chamado narration', (s) => (s.characters[0]!.id = 'narration'), /reservado/],
    ['cena fora de ordem', (s) => (s.scenes[0]!.id = 'c02'), /"c01"/],
    ['pergunta fora de ordem', (s) => (s.scenes[0]!.question!.id = 's02'), /"s01"/],
    ['sem pergunta', (s) => delete s.scenes[0]!.question, /ao menos 1 pergunta/],
    ['resposta fora das opções', (s) => (s.scenes[0]!.question!.answerId = 'z'), /answerId/],
    ['pronúncia igual ao texto', (s) => (s.scenes[0]!.lines[1]!.say = 'Hello!'), /say/],
    ['glossário fora da história', (s) => (s.glossary[0]!.target = 'tea'), /não aparece/],
    ['glossário repetido', (s) => s.glossary.push({ ...s.glossary[0]! }), /repetid/],
    ['glossário com palavra já ensinada', (s) => (s.glossary[0]!.target = 'hello'), /já ensinad/],
    [
      'glossário longo demais',
      (s) => {
        s.glossary = Array.from({ length: 11 }, () => ({ target: 'coffee', pt: 'café' }));
      },
      /no máximo 10/,
    ],
    [
      'falas demais para o nível',
      (s) => {
        for (let i = 0; i < 24; i++)
          s.scenes[0]!.lines.push({ speaker: 'ana', target: 'Hi', pt: 'Oi' });
      },
      /no máximo 24 falas/,
    ],
    [
      'palavras demais para o nível',
      (s) => {
        for (let i = 0; i < 20; i++)
          s.scenes[0]!.lines.push({ speaker: 'ana', target: 'a b c d e f g h', pt: 'x' });
      },
      /no máximo 150 palavras/,
    ],
    [
      'fala comprida demais',
      (s) => (s.scenes[0]!.lines[1]!.target = 'one two three four five six seven '.repeat(2)),
      /no máximo 12 palavras/,
    ],
    ['tempo demais', (s) => (s.minutes = 6), /minutes/],
    [
      'glossário com palavra ensinada sem o artigo',
      (s) => (s.glossary[0]!.target = 'the hello'),
      /já ensinad/,
    ],
    ['HTML no texto', (s) => (s.scenes[0]!.lines[1]!.target = '<b>Hello!</b>'), /HTML/],
    ['HTML no resumo', (s) => (s.summary = 'Ana.<br/>Fim.'), /HTML/],
    [
      'listen com frase fora da cena',
      (s) => (s.scenes[0]!.question = { ...sampleSteps.listen, id: 's01', target: 'Good night' }),
      /não está nas falas da cena/,
    ],
    ['campo ausente', (s) => delete s.summary, /campo obrigatório ausente/],
  ];

  it.each(problems)('recusa %s', (_name, change, reason) => {
    const value = story() as Story;
    change(value);
    expectProblem(checkWith(storyFile, value).errors, storyFile, reason);
  });

  it('recusa nome de arquivo que não é slug', () => {
    const file = 'en/stories/Meu Café.json';
    expectProblem(checkWith(file, story()).errors, file, /slug/);
  });
});

describe('content:check do teste de nível', () => {
  it('passa com banco válido', () => {
    expect(checkWith(bankFile, bank()).errors).toEqual([]);
  });

  const problems: [string, (b: Bank) => void, RegExp][] = [
    ['curso errado', (b) => (b.course = 'es-CO'), /course/],
    ['faixa com poucas perguntas', (b) => b.bands[0]!.questions.pop(), /ao menos 6/],
    ['id repetido', (b) => (b.bands[0]!.questions[1]!.questionId = 'en-q1'), /repetido/],
    ['id sem o curso', (b) => (b.bands[0]!.questions[1]!.questionId = 'q2'), /"en-"/],
    [
      'id de curso maior que começa com o mesmo prefixo',
      (b) => (b.bands[0]!.questions[1]!.questionId = 'en-es-q2'),
      /"en-"/,
    ],
    ['enunciado repetido', (b) => (b.bands[0]!.questions[1]!.prompt = 'Pergunta 1'), /repetid/],
    ['unidade inexistente', (b) => (b.bands[0]!.questions[0]!.unitId = 'x'), /não existe/],
    ['lição inicial inexistente', (b) => (b.bands[0]!.startLessonId = 'x'), /startLessonId/],
    ['resposta fora das opções', (b) => (b.bands[0]!.questions[0]!.answerId = 'z'), /answerId/],
    [
      'só duas opções',
      (b) => {
        b.bands[0]!.questions[0]!.options = [
          { id: 'a', text: 'x' },
          { id: 'b', text: 'y' },
        ];
        b.bands[0]!.questions[0]!.answerId = 'a';
      },
      /3 a 4 opções/,
    ],
    [
      'ids de opção fora de ordem',
      (b) => {
        b.bands[0]!.questions[0]!.options = [
          { id: 'certa', text: 'x' },
          { id: 'b', text: 'y' },
          { id: 'c', text: 'z' },
        ];
      },
      /a, b, c/,
    ],
    [
      'opções com texto repetido',
      (b) => {
        b.bands[0]!.questions[0]!.options = [
          { id: 'a', text: 'x' },
          { id: 'b', text: 'X!' },
          { id: 'c', text: 'z' },
        ];
      },
      /texto repetido/,
    ],
    [
      'correta sempre na mesma posição',
      (b) => b.bands[0]!.questions.forEach((q) => (q.answerId = 'a')),
      /posição/,
    ],
    [
      'opção "não sei"',
      (b) => {
        (b.bands[0]!.questions[0]!.options as Json[])[2] = { id: 'c', text: 'Não sei.' };
      },
      /a tela já mostra/,
    ],
    ['faixas demais', (b) => (b.bands = Array(16).fill(b.bands[0])), /no máximo 15 faixas/],
    ['faixas fora de ordem', (b) => b.bands.push(structuredClone(b.bands[0]!)), /ordem de estudo/],
  ];

  it.each(problems)('recusa %s', (_name, change, reason) => {
    const value = bank() as Bank;
    change(value);
    expectProblem(checkWith(bankFile, value).errors, bankFile, reason);
  });

  it('exige faixa de cada nível, unidade medida e começo na primeira lição', () => {
    const files = {
      ...validFiles(),
      'en/course.json': {
        id: 'en',
        title: 'Inglês',
        from: 'pt-BR',
        locale: 'en-US',
        levels: ['pre-a1', 'a1'],
      },
      'en/pre-a1/unit-02/unit.json': {
        id: 'en-pre-a1-u02',
        course: 'en',
        level: 'pre-a1',
        order: 2,
        title: 'x',
        goal: 'x',
        lessons: ['en-pre-a1-u02-l01'],
      },
      'en/pre-a1/unit-02/lesson-01.json': lesson(1, {
        id: 'en-pre-a1-u02-l01',
        unitId: 'en-pre-a1-u02',
      }),
      [bankFile]: bank(),
    };
    const late = files[bankFile] as Bank;
    late.bands[0]!.startLessonId = 'en-pre-a1-u02-l01';
    const { errors } = check(files);
    expectProblem(errors, bankFile, /nível "a1"/);
    expectProblem(errors, bankFile, /"en-pre-a1-u02" não tem pergunta/);
    expectProblem(errors, bankFile, /primeira lição do curso/);
    expectProblem(errors, bankFile, /fora da faixa/);
  });
});

describe('content:check dependente do idioma do curso', () => {
  it.each(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas'])(
    'em pt-BR, o artigo "%s" não conta no glossário',
    (article) => {
      const errors: string[] = [];
      const fail: Fail = (reason) => void errors.push(reason);
      const capitalized = `${article[0]!.toUpperCase()}${article.slice(1)}`;
      const course: CourseInfo = {
        id: 'pt-BR',
        from: 'es-CO',
        locale: 'pt-BR',
        levels: ['pre-a1'],
        units: [
          {
            id: 'pt-BR-pre-a1-u01',
            level: 'pre-a1',
            lessonIds: ['pt-BR-pre-a1-u01-l01'],
            taught: new Set(['café']),
          },
        ],
      };
      const story: ContractStory = {
        id: 'pt-BR-story-cafe',
        course: 'pt-BR',
        level: 'pre-a1',
        fromUnitId: 'pt-BR-pre-a1-u01',
        title: { target: 'Café', pt: 'Café' },
        summary: 'Ana pede um café.',
        minutes: 3,
        review: 'draft',
        characters: [{ id: 'ana', name: 'Ana', role: 'Cliente' }],
        glossary: [{ target: `${article} café`, pt: 'café' }],
        scenes: [
          {
            id: 'c01',
            lines: [
              {
                speaker: 'ana',
                target: `${capitalized} café aqui.`,
                pt: `${capitalized} café aqui.`,
              },
            ],
            question: { ...sampleSteps.choose, type: 'choose' as const, id: 's01' },
          },
        ],
      };
      checkStory(story, 'cafe', course, fail);
      expect(errors).toContainEqual(expect.stringContaining('já ensinado'));
    },
  );

  it('em curso para quem fala espanhol, "No sé" também é opção proibida', () => {
    const errors: string[] = [];
    const course: CourseInfo = {
      id: 'en-es',
      from: 'es-CO',
      locale: 'en-US',
      levels: ['pre-a1'],
      units: [
        {
          id: 'en-es-pre-a1-u01',
          level: 'pre-a1',
          lessonIds: ['en-es-pre-a1-u01-l01'],
          taught: new Set(),
        },
      ],
    };
    const bank: PlacementBank = {
      course: 'en-es',
      review: 'draft',
      bands: [
        {
          level: 'pre-a1',
          startLessonId: 'en-es-pre-a1-u01-l01',
          questions: [1, 2, 3, 4, 5, 6].map((n) => ({
            questionId: `en-es-q${n}`,
            unitId: 'en-es-pre-a1-u01',
            prompt: `Pregunta ${n}`,
            options: [
              { id: 'a', text: n === 1 ? 'No sé.' : 'hello' },
              { id: 'b', text: 'bye' },
              { id: 'c', text: 'name' },
            ],
            answerId: ['a', 'b', 'c'][n % 3]!,
          })),
        },
      ],
    };
    checkPlacement(bank, course, (reason) => void errors.push(reason));
    expect(errors).toEqual([expect.stringContaining('a tela já mostra')]);
  });
});

describe('content:check de A2', () => {
  const twoDigits = (n: number) => String(n).padStart(2, '0');
  const a2Words = (group: number) => Array.from({ length: 5 }, (_, i) => `a2word${group}${i}`);

  function a2Files(
    levels: string[] = ['pre-a1', 'a1', 'a2'],
    unitNumber = 1,
    lessonCount = 4,
  ): Record<string, unknown> {
    const code = twoDigits(unitNumber);
    const unitId = `en-a2-u${code}`;
    const dir = `en/a2/unit-${code}`;
    const lessonIds = Array.from(
      { length: lessonCount },
      (_, i) => `${unitId}-l${twoDigits(i + 1)}`,
    );
    const files: Record<string, unknown> = {
      'en/course.json': {
        id: 'en',
        title: 'Inglês',
        from: 'pt-BR',
        locale: 'en-US',
        levels,
      },
      [`${dir}/unit.json`]: {
        id: unitId,
        course: 'en',
        level: 'a2',
        order: unitNumber,
        title: 'Mudança de planos',
        goal: 'Entender mudança de horário.',
        lessons: lessonIds,
      },
    };
    lessonIds.forEach((id, i) => {
      const n = i + 1;
      const isReview = lessonCount > 1 && n === lessonCount;
      files[`${dir}/lesson-${twoDigits(n)}.json`] = lesson(n, {
        id,
        unitId,
        order: n,
        vocabulary: isReview ? [] : vocabulary(a2Words(i)),
        steps: steps(),
      });
    });
    return files;
  }

  const a2Story = (): Json => ({
    id: 'en-story-mudanca',
    course: 'en',
    level: 'a2',
    fromUnitId: 'en-a2-u01',
    title: { target: 'The change', pt: 'A mudança' },
    summary: 'Ana avisa que o encontro mudou.',
    minutes: 10,
    review: 'draft',
    characters: [{ id: 'ana', name: 'Ana', role: 'Amiga' }],
    glossary: [{ target: 'meeting', pt: 'encontro' }],
    scenes: [
      {
        id: 'c01',
        lines: [
          {
            speaker: 'narration',
            target: 'Ana calls about the meeting.',
            pt: 'Ana liga sobre o encontro.',
          },
          { speaker: 'ana', target: 'The meeting changed.', pt: 'O encontro mudou.' },
        ],
        question: { ...sampleSteps.choose, id: 's01' },
      },
    ],
  });

  const a2Bank = (): Json => ({
    course: 'en',
    review: 'draft',
    bands: [
      {
        level: 'a2',
        startLessonId: 'en-a2-u01-l01',
        questions: [1, 2, 3, 4, 5, 6].map((n) => ({
          questionId: `en-q${n}`,
          unitId: 'en-a2-u01',
          prompt: `Pergunta ${n}`,
          options: [
            { id: 'a', text: 'x' },
            { id: 'b', text: 'y' },
            { id: 'c', text: 'z' },
          ],
          answerId: ['a', 'b', 'c'][n % 3],
        })),
      },
    ],
  });

  it('passa com unidade A2 de quatro lições e mantém Pré-A1 e A1', () => {
    expect(check(a2Files())).toEqual({ files: 6, errors: [] });
  });

  it('recusa título de unidade repetido no curso', () => {
    const files = { ...a2Files(), ...a2Files(undefined, 2) };
    expect(check(files).errors).toContainEqual({
      file: 'en/a2/unit-02/unit.json',
      reason: 'title: "Mudança de planos" já é o título de en-a2-u01',
    });
  });

  it('recusa unidade A2 quando o curso não declara A2', () => {
    const { errors } = check(a2Files(['pre-a1', 'a1']));
    expect(errors).toContainEqual({
      file: 'en/a2/unit-01/unit.json',
      reason: expect.stringContaining('não está em levels'),
    });
  });

  it('aceita história de A2 e recusa tempo acima do limite', () => {
    const files = a2Files(['a2']);
    const story = a2Story();
    files['en/stories/mudanca.json'] = story;
    expect(check(files)).toEqual({ files: 7, errors: [] });
    const late = structuredClone(story) as Json;
    late.minutes = 11;
    files['en/stories/mudanca.json'] = late;
    expect(check(files).errors).toContainEqual({
      file: 'en/stories/mudanca.json',
      reason: expect.stringContaining('minutes'),
    });
  });

  it('aceita faixa A2 no teste de nível', () => {
    const files = a2Files(['a2']);
    files['en/placement.json'] = a2Bank();
    expect(check(files)).toEqual({ files: 7, errors: [] });
  });

  it('recusa C2 em arquivo, curso, história e teste de nível', () => {
    const c2Path = { ...a2Files(), 'en/c2/unit-01/unit.json': {} };
    expect(check(c2Path).errors).toContainEqual({
      file: 'en/c2/unit-01/unit.json',
      reason: expect.stringContaining('caminho'),
    });

    const c2Course = a2Files(['pre-a1', 'a1', 'a2', 'c2']);
    expect(
      check(c2Course).errors.some((e) => e.file === 'en/course.json' && /levels/.test(e.reason)),
    ).toBe(true);

    const files = a2Files(['a2']);
    const story = a2Story();
    story.level = 'c2';
    files['en/stories/mudanca.json'] = story;
    expect(check(files).errors).toContainEqual({
      file: 'en/stories/mudanca.json',
      reason: expect.stringContaining('level'),
    });

    const bankFiles = a2Files(['a2']);
    const bank = a2Bank();
    ((bank.bands as Json[])[0] as Json).level = 'c2';
    bankFiles['en/placement.json'] = bank;
    expect(check(bankFiles).errors).toContainEqual({
      file: 'en/placement.json',
      reason: expect.stringContaining('level'),
    });
  });

  it('recusa mais de quatro lições por unidade e unidade além da 15ª', () => {
    expect(check(a2Files(['pre-a1', 'a1', 'a2'], 1, 5)).errors).toContainEqual({
      file: 'en/a2/unit-01/unit.json',
      reason: expect.stringContaining('no máximo 4 lições'),
    });
    expect(check(a2Files(['pre-a1', 'a1', 'a2'], 16, 4)).errors).toContainEqual({
      file: 'en/a2/unit-16/unit.json',
      reason: expect.stringContaining('no máximo 15 unidades'),
    });
  });
});
