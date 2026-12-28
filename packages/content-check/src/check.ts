// Valida content/: formato, IDs, ordem, referências e regras contáveis de docs/CONTEUDO.md.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  courseIdSchema,
  courseSchema,
  lessonSchema,
  levelSchema,
  storySchema,
  unitSchema,
} from '@fluengo/contracts';
import { placementBankSchema } from '@fluengo/contracts/placement-bank';
import type { Course, Lesson, Level, Step, Unit, Vocabulary } from '@fluengo/contracts';
import { z } from 'zod';
import { checkPlacement } from './placement.ts';
import {
  checkStep,
  hasRepeated,
  maxLessonsPerUnit,
  maxUnitsPerLevel,
  plain,
  two,
} from './shared.ts';
import type { CourseInfo, Fail, Problem, UnitInfo } from './shared.ts';
import { checkStory } from './story.ts';

export type { Problem } from './shared.ts';

export interface Report {
  files: number;
  errors: Problem[];
}

const ptDefault = z.locales.pt().localeError;
const ptBr: z.core.$ZodErrorMap = (issue) => {
  if (issue.input === undefined && ['invalid_type', 'invalid_value'].includes(issue.code!)) {
    return 'campo obrigatório ausente';
  }
  if (issue.code === 'too_small' && issue.origin === 'string') {
    return 'texto vazio; escreva o texto ou remova o campo';
  }
  return ptDefault(issue);
};
function listJson(root: string): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .map((path) => path.replaceAll('\\', '/'))
    .filter((path) => path.endsWith('.json'))
    .sort();
}

export function checkContent(root: string): Report {
  const paths = listJson(root);
  const errors: Problem[] = [];
  const failAt =
    (file: string): Fail =>
    (reason, step) =>
      void errors.push(step ? { file, step, reason } : { file, reason });

  const data = new Map<string, unknown>();
  for (const file of paths) {
    try {
      data.set(file, JSON.parse(readFileSync(join(root, file), 'utf8').replace(/^\uFEFF/, '')));
    } catch (error) {
      failAt(file)(`JSON inválido: ${(error as Error).message}`);
    }
  }

  /** Devolve o valor validado, ou registra cada problema de formato. */
  function parse<T>(schema: z.ZodType<T>, file: string): T | undefined {
    if (!data.has(file)) return undefined;
    const raw = data.get(file);
    const result = schema.safeParse(raw, { error: ptBr });
    if (result.success) return result.data;
    for (const issue of result.error.issues) {
      const [first, index] = issue.path;
      const step =
        first === 'steps' && typeof index === 'number'
          ? (raw as { steps: { id?: unknown }[] }).steps[index]?.id
          : undefined;
      const where = issue.path.join('.') || '(raiz)';
      failAt(file)(`${where}: ${issue.message}`, typeof step === 'string' ? step : undefined);
    }
    return undefined;
  }

  const courses = new Set<string>();
  const unitDirs = new Set<string>();
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const coursePattern = [...courseIdSchema.options]
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join('|');
  const levelPattern = [...levelSchema.options]
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join('|');
  const contentPath = new RegExp(
    `^(${coursePattern})/(?:(course\\.json|placement\\.json|stories/[^/]+\\.json)|((?:${levelPattern})/unit-\\d{2})/(?:unit|lesson-\\d{2})\\.json)$`,
  );
  for (const file of paths) {
    const match = contentPath.exec(file);
    if (!match) {
      failAt(file)('caminho fora do formato de docs/CONTEUDO.md');
      continue;
    }
    const [, course, , unitDir] = match;
    courses.add(course!);
    if (unitDir) unitDirs.add(`${course}/${unitDir}`);
  }

  const levels = new Map<string, Level[]>();
  const coursesInfo = new Map<string, Course>();
  const units = new Map<string, UnitInfo[]>();
  for (const id of courses) {
    const file = `${id}/course.json`;
    if (!paths.includes(file)) {
      failAt(file)('falta o course.json deste curso');
      continue;
    }
    const parsed = parse(courseSchema, file);
    if (!parsed) continue;
    if (parsed.id !== id) failAt(file)(`id: deve ser "${id}", como a pasta`);
    levels.set(id, parsed.levels);
    coursesInfo.set(id, parsed);
  }

  // Ordem de estudo: pre-a1 antes de a1, a1 antes de a2, unidades em sequência.
  const order = (dir: string) => {
    const [course = '', level = '', folder = ''] = dir.split('/');
    const position = levelSchema.options.indexOf(level as Level);
    return `${course}/${String(position).padStart(2, '0')}/${folder}`;
  };
  const known = new Map<string, Map<string, Vocabulary>>();
  const taught = new Map<string, Set<string>>();
  /** O título nomeia a unidade na trilha e no leitor de tela, então não se repete no curso. */
  const titles = new Map<string, string>();

  for (const dir of [...unitDirs].sort((a, b) => order(a).localeCompare(order(b)))) {
    const [course, level, folder] = dir.split('/') as [string, string, string];
    const number = Number(folder.slice(-2));
    const unitFile = `${dir}/unit.json`;
    const lessonFiles = paths.filter((p) => p.startsWith(`${dir}/lesson-`));
    if (!paths.includes(unitFile)) {
      failAt(unitFile)('falta o unit.json desta unidade');
    }
    const unit: Unit | undefined = parse(unitSchema, unitFile);

    // O documento só mostra o inglês; aceita "es-co-…" e "es-CO-…".
    const unitIds = [course, course.toLowerCase()].map((c) => `${c}-${level}-u${two(number)}`);
    const unitId = unit && unitIds.includes(unit.id) ? unit.id : undefined;

    if (unit) {
      const fail = failAt(unitFile);
      if (!unitId) fail(`id: deve ser "${unitIds.at(-1)}"`);
      if (unit.course !== course) fail(`course: deve ser "${course}", como a pasta`);
      if (unit.level !== level) fail(`level: deve ser "${level}", como a pasta`);
      if (unit.order !== number) fail(`order: deve ser ${number}, como a pasta`);
      const title = `${course}/${plain(unit.title)}`;
      const sameTitle = titles.get(title);
      if (sameTitle) fail(`title: "${unit.title}" já é o título de ${sameTitle}`);
      else titles.set(title, unit.id);
      if (levels.get(course)?.includes(level as Level) === false) {
        fail(`level: "${level}" não está em levels do course.json`);
      }
      const unitLimit = maxUnitsPerLevel[level as Level];
      if (number > unitLimit) {
        fail(`order: no máximo ${unitLimit} unidades em ${level}, esta é a ${number}ª`);
      }
      if (unit.lessons.length > maxLessonsPerUnit) {
        fail(
          `lessons: no máximo ${maxLessonsPerUnit} lições por unidade, há ${unit.lessons.length}`,
        );
      }
      unit.lessons.forEach((id, i) => {
        const name = `lesson-${two(i + 1)}.json`;
        if (!paths.includes(`${dir}/${name}`)) fail(`lessons: "${id}" pede o arquivo ${name}`);
      });
    }

    const vocabulary = known.get(course) ?? new Map<string, Vocabulary>();
    const targets = taught.get(course) ?? new Set<string>();
    known.set(course, vocabulary);
    taught.set(course, targets);

    for (const file of lessonFiles) {
      const fail = failAt(file);
      const position = Number(file.slice(-7, -5));
      if (unit && position > unit.lessons.length) {
        fail('lição não está em lessons do unit.json');
      }
      const lesson = parse(lessonSchema, file);
      if (!lesson) continue;

      const prefix = unit?.id ?? unitIds.at(-1)!;
      const expected = unit?.lessons[position - 1] ?? `${prefix}-l${two(position)}`;
      if (lesson.id !== expected || lesson.id !== `${prefix}-l${two(position)}`) {
        fail(`id: deve ser "${prefix}-l${two(position)}", igual em lessons do unit.json`);
      }
      if (lesson.unitId !== prefix) fail(`unitId: deve ser "${prefix}"`);
      if (lesson.order !== position) fail(`order: deve ser ${position}, como o arquivo`);

      const isReview = !!unit && unit.lessons.length > 1 && position === unit.lessons.length;
      checkVocabulary(lesson, isReview, vocabulary, targets, fail);
      checkSteps(lesson.steps, fail);
    }

    if (unit) {
      const list = units.get(course) ?? [];
      units.set(course, list);
      list.push({
        id: unit.id,
        level: level as Level,
        lessonIds: unit.lessons,
        taught: new Set(targets),
      });
    }
  }

  // Histórias e teste de nível, depois das lições, de que dependem.
  for (const id of courses) {
    if (!levels.has(id)) continue;
    const info = coursesInfo.get(id)!;
    const course: CourseInfo = {
      id,
      from: info.from,
      locale: info.locale,
      levels: info.levels,
      units: units.get(id) ?? [],
    };
    for (const file of paths.filter((p) => p.startsWith(`${id}/stories/`))) {
      const story = parse(storySchema, file);
      if (story) checkStory(story, file.slice(`${id}/stories/`.length, -5), course, failAt(file));
    }
    const file = `${id}/placement.json`;
    const bank = parse(placementBankSchema, file);
    if (bank) checkPlacement(bank, course, failAt(file));
  }

  return { files: paths.length, errors };
}

function checkVocabulary(
  lesson: Lesson,
  isReview: boolean,
  vocabulary: Map<string, Vocabulary>,
  targets: Set<string>,
  fail: Fail,
) {
  if (hasRepeated(lesson.vocabulary.map((v) => v.id))) fail('vocabulary: id repetido na lição');
  if (hasRepeated(lesson.vocabulary.map((v) => plain(v.target)))) {
    fail('vocabulary: target repetido na lição');
  }

  let fresh = 0;
  for (const item of lesson.vocabulary) {
    const earlier = vocabulary.get(item.id);
    const fields = ['target', 'pt', 'example', 'examplePt'] as const;
    if (earlier && fields.some((field) => earlier[field] !== item[field])) {
      fail(`vocabulary: o id "${item.id}" já existe com outros dados`);
    }
    if (!earlier && !targets.has(plain(item.target))) {
      fresh += 1;
      if (isReview) fail(`vocabulary: lição de revisão não traz palavra nova ("${item.target}")`);
    }
  }
  if (!isReview && (fresh < 5 || fresh > 8)) {
    fail(`vocabulary: são 5 a 8 palavras ou expressões novas, há ${fresh}`);
  }

  for (const item of lesson.vocabulary) {
    vocabulary.set(item.id, item);
    targets.add(plain(item.target));
  }
  for (const step of lesson.steps) {
    if (step.type !== 'teach') continue;
    const target = plain(step.target);
    if (isReview && !targets.has(target)) {
      fail(`lição de revisão não ensina conteúdo novo ("${step.target}")`, step.id);
    }
    targets.add(target);
  }
}

function checkSteps(steps: Step[], fail: Fail) {
  const count = (type: Step['type']) => steps.filter((s) => s.type === type).length;
  if (steps.length < 10 || steps.length > 14) {
    fail(`são 10 a 14 passos por lição, há ${steps.length}`);
  }
  if (count('tip') > 2) fail(`no máximo 2 passos tip, há ${count('tip')}`);
  for (const type of ['listen', 'speak', 'dialogue'] as const) {
    if (count(type) === 0) fail(`falta ao menos 1 passo ${type}`);
  }
  if (count('order') + count('type') === 0) fail('falta ao menos 1 passo order ou type');

  const positions: number[] = [];
  steps.forEach((step, i) => {
    if (step.id !== `s${two(i + 1)}`) fail(`id: deve ser "s${two(i + 1)}"`, step.id);
    checkStep(step, (reason) => fail(reason, step.id));
    if (step.type === 'choose' || step.type === 'listen') {
      const position = step.options.findIndex((o) => o.id === step.answerId);
      if (position >= 0) positions.push(position);
    }
  });
  if (positions.length >= 3 && new Set(positions).size === 1) {
    fail('varie a posição da resposta correta em choose e listen');
  }
}
