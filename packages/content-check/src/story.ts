// Regras contáveis das histórias (docs/CONTEUDO.md).
import { narrator } from '@fluengo/contracts';
import type { Level, Story } from '@fluengo/contracts';
import { checkStep, hasRepeated, plain, two, type CourseInfo, type Fail } from './shared.ts';

export const storyLimits: Record<
  Level,
  { lines: number; words: number; wordsPerLine: number; minutes: number }
> = {
  'pre-a1': { lines: 24, words: 150, wordsPerLine: 12, minutes: 5 },
  a1: { lines: 40, words: 350, wordsPerLine: 20, minutes: 8 },
  a2: { lines: 56, words: 500, wordsPerLine: 24, minutes: 10 },
  b1: { lines: 64, words: 750, wordsPerLine: 32, minutes: 12 },
  b2: { lines: 72, words: 1000, wordsPerLine: 40, minutes: 15 },
  c1: { lines: 80, words: 1300, wordsPerLine: 48, minutes: 18 },
};
const maxGlossary = 10;

const countWords = (value: string) => plain(value).split(' ').filter(Boolean).length;

export function checkStory(story: Story, slug: string, course: CourseInfo, fail: Fail) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    fail('nome do arquivo: use um slug em minúsculas, sem acento, com hífens (ex.: o-cafe.json)');
  }
  const id = `${course.id}-story-${slug}`;
  if (story.id !== id) fail(`id: deve ser "${id}", como a pasta e o arquivo`);
  if (story.course !== course.id) fail(`course: deve ser "${course.id}", como a pasta`);
  if (!course.levels.includes(story.level)) {
    fail(`level: "${story.level}" não está em levels do course.json`);
  }

  const unit = course.units.find((u) => u.id === story.fromUnitId);
  if (!unit) {
    fail(`fromUnitId: a unidade "${story.fromUnitId}" não existe; use o id de um unit.json`);
  } else if (unit.level !== story.level) {
    fail(`fromUnitId: "${unit.id}" é do nível "${unit.level}"; ajuste level ou fromUnitId`);
  }

  for (const value of allTexts(story)) {
    if (/<\/?[a-z][^>]*>/i.test(value))
      fail(`HTML não é permitido; deixe só o texto em "${value}"`);
  }
  checkCast(story, fail);
  checkScenes(story, fail);
  checkLength(story, fail);
  checkGlossary(story, course, unit?.taught, fail);
}

/** Todos os textos da história, em qualquer profundidade. */
function allTexts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.values(value).flatMap(allTexts);
}

function checkCast(story: Story, fail: Fail) {
  const ids = story.characters.map((c) => c.id);
  if (hasRepeated(ids) || hasRepeated(story.characters.map((c) => plain(c.name)))) {
    fail('characters: id ou nome repetido; cada personagem aparece uma vez');
  }
  if (ids.includes(narrator)) {
    fail(`characters: "${narrator}" é reservado para a narração; troque o id`);
  }

  const speakers = story.scenes.flatMap((scene) => scene.lines.map((line) => line.speaker));
  for (const speaker of new Set(speakers)) {
    if (speaker !== narrator && !ids.includes(speaker)) {
      fail(`speaker: "${speaker}" não está em characters; declare ou use "${narrator}"`);
    }
  }
  for (const id of ids) {
    if (!speakers.includes(id)) fail(`characters: "${id}" não tem fala; remova ou dê uma fala`);
  }
}

function checkScenes(story: Story, fail: Fail) {
  let questions = 0;
  const positions: number[] = [];
  story.scenes.forEach((scene, i) => {
    if (scene.id !== `c${two(i + 1)}`) fail(`scenes.${i}.id: deve ser "c${two(i + 1)}"`);
    for (const line of scene.lines) {
      if (line.say === line.target) {
        fail(`say: igual a target em "${line.target}"; remova o campo`);
      }
    }
    const { question } = scene;
    if (!question) return;
    questions += 1;
    if (question.id !== `s${two(questions)}`) {
      fail(`id: a pergunta deve ser "s${two(questions)}"`, question.id);
    }
    checkStep(question, (reason) => fail(reason, question.id));
    if (question.type === 'listen') {
      const heard = ` ${plain(question.target)} `;
      const spoken = scene.lines.flatMap((line) => [line.target, line.say ?? '']);
      if (!spoken.some((line) => ` ${plain(line)} `.includes(heard))) {
        fail(`target: "${question.target}" não está nas falas da cena`, question.id);
      }
    }
    positions.push(question.options.findIndex((o) => o.id === question.answerId));
  });
  if (questions === 0) fail('scenes: inclua ao menos 1 pergunta de compreensão');
  if (positions.length >= 3 && new Set(positions).size === 1) {
    fail('varie a posição da resposta correta nas perguntas');
  }
}

function checkLength(story: Story, fail: Fail) {
  const limit = storyLimits[story.level];
  const lines = story.scenes.flatMap((scene) => scene.lines);
  if (lines.length > limit.lines) {
    fail(`história longa: no máximo ${limit.lines} falas em ${story.level}, há ${lines.length}`);
  }
  const words = lines.reduce((sum, line) => sum + countWords(line.target), 0);
  if (words > limit.words) {
    fail(`história longa: no máximo ${limit.words} palavras em ${story.level}, há ${words}`);
  }
  for (const line of lines) {
    if (countWords(line.target) > limit.wordsPerLine) {
      fail(
        `fala longa: no máximo ${limit.wordsPerLine} palavras em ${story.level}; divida "${line.target}"`,
      );
    }
  }
  if (story.minutes > limit.minutes) {
    fail(`minutes: no máximo ${limit.minutes} em ${story.level}, há ${story.minutes}`);
  }
}

/** Artigos iniciais, por idioma-alvo: "a key" ensinada cobre "key" no glossário. */
const articles: Record<CourseInfo['locale'], RegExp> = {
  'en-US': /^(a|an|the) /,
  'es-CO': /^(un|una|unos|unas|el|la|los|las) /,
  'pt-BR': /^(o|a|os|as|um|uma|uns|umas) /,
  'it-IT': /^(il|lo|la|i|gli|le|un|uno|una) /,
};

function checkGlossary(
  story: Story,
  course: CourseInfo,
  taught: ReadonlySet<string> | undefined,
  fail: Fail,
) {
  const bare = (value: string) => value.replace(articles[course.locale], '');
  const known = new Set([...(taught ?? [])].map(bare));
  if (story.glossary.length > maxGlossary) {
    fail(`glossary: no máximo ${maxGlossary} itens, há ${story.glossary.length}`);
  }
  const targets = story.glossary.map((item) => plain(item.target));
  if (hasRepeated(targets)) fail('glossary: target repetido; deixe um só');
  const shown = story.scenes
    .flatMap((scene) => scene.lines.map((line) => line.target))
    .map((line) => ` ${plain(line)} `);
  story.glossary.forEach((item, i) => {
    const target = targets[i]!;
    if (!shown.some((line) => line.includes(` ${target} `))) {
      fail(`glossary: "${item.target}" não aparece na história; remova ou use numa fala`);
    }
    if (known.has(bare(target))) {
      fail(`glossary: "${item.target}" já ensinado nas lições; o glossário é só para o novo`);
    }
  });
}
