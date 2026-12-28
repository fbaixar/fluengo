// Correção pura: ignora maiúsculas, pontuação e espaços; acento diferente gera aviso.
import type { Answer, CourseId, Step } from '@fluengo/contracts';
import { sameSpeech } from './speech.ts';
import { normalize, stripAccents } from './text.ts';

export type Grade = 'correct' | 'accent' | 'incorrect';

const sSubjects = new Set('it he she that there here what where who how'.split(' '));
const dSubjects = new Set('i you he she it we they'.split(' '));
const suffixes = new Map([
  ["'m", 'am'],
  ["'re", 'are'],
  ["'ve", "'ve"],
  ["'ll", 'will'],
]);
// Só contrações que existem: "I cann't", "I don't've" e "she've" continuam erradas.
const bases = new Map([
  ["'m", new Set(['i'])],
  ["'re", new Set('you we they there what where who how'.split(' '))],
  [
    "'ve",
    new Set(
      "i you we they who would could should might must wouldn't couldn't shouldn't mightn't mustn't".split(
        ' ',
      ),
    ),
  ],
]);
const negatives = new Map([
  ...'do does did is are was were have has had would could should must might need'
    .split(' ')
    .map((verb): [string, string] => [`${verb}n't`, verb]),
  ["can't", 'can'],
  ["won't", 'will'],
]);

const skipped = new Set(
  'not already just never ever always also recently really finally only still both all i you he she it we they'.split(
    ' ',
  ),
);
const hasBefore = new Set(['been', 'got']);
// Particípios que não se confundem com o verbo na forma base, e os que se confundem.
const participles = new Set(
  `
    been got gotten done gone made had seen said told found left lost met bought brought
    thought taught caught built sent spent paid felt kept slept heard held stood understood
    won begun drunk sung swum known grown shown flown thrown drawn worn eaten written taken
    given driven broken chosen spoken forgotten fallen hidden ridden woken stolen beaten sold
    sat led meant dreamt learnt agreed
  `
    .trim()
    .split(/\s+/),
);
const samePast = new Set('come become run put cut read hit hurt let set cost shut'.split(' '));
const notPast = new Set('bed red wed shed sled hundred'.split(' '));
const isPast = (word: string) =>
  participles.has(word) || (/[^e]ed$/.test(word) && !notPast.has(word));

// Fim da frase ou da oração: "Yes, I'm." não vale por "Yes, I am.".
const clauseEnd = /^(?:[^\p{L}\p{M}\p{N}]*$|["'”»)]* *[.,;:!?…])/u;

// "'s" e "'d" viram uma só palavra: is e would, salvo antes de been, got, better ou particípio.
// Aceitar as duas leituras aprovaria "She has 20 years old" no lugar de "She's 20 years old".
// "'ve" só é have como auxiliar: "Can I've a sandwich?" continua errado.
// Com `nouns`, "'s" depois de qualquer nome é verbo ("The show's sold out"). Só vale para o texto
// do aluno: no gabarito, "my brother's car" aprovaria "my brother is car".
function expandEnglish(value: string, nouns = false): string[] {
  const text = value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'");
  const expanded: string[] = [];
  for (const match of text.matchAll(/[\p{L}\p{M}\p{N}]+(?:'[\p{L}\p{M}\p{N}]+)*/gu)) {
    let word = match[0];
    const last = clauseEnd.test(text.slice(match.index + word.length));
    const tail: string[] = [];
    while (word.includes("'")) {
      const at = word.lastIndexOf("'");
      const base = word.slice(0, at);
      const suffix = word.slice(at);
      const isNoun = nouns && suffix === "'s" && word !== "let's" && !base.includes("'");
      if (last && (suffix === "'ll" || isNoun || sSubjects.has(base) || dSubjects.has(base))) break;
      if (isNoun || (suffix === "'s" && sSubjects.has(base))) tail.unshift(suffix);
      else if (suffix === "'d" && dSubjects.has(base)) tail.unshift(suffix);
      else if (word === "let's") tail.unshift('us');
      else {
        const verb = negatives.get(word);
        if (verb) {
          tail.unshift('not');
          word = verb;
          break;
        }
        const auxiliary = suffixes.get(suffix);
        const allowed = bases.get(suffix);
        if (!auxiliary || (allowed ? !allowed.has(base) : base.includes("'"))) break;
        tail.unshift(auxiliary);
      }
      word = base;
    }
    if (word === 'cannot') expanded.push('can', 'not');
    else expanded.push(normalize(word));
    expanded.push(...tail);
  }
  return expanded.map((word, i) => {
    if (word !== "'s" && word !== "'d" && word !== "'ve") return word;
    const next = expanded.slice(i + 1).find((item) => !skipped.has(item)) ?? '';
    if (word === "'s") return hasBefore.has(next) ? 'has' : 'is';
    if (word === "'d") return next === 'better' || isPast(next) ? 'had' : 'would';
    return i === expanded.length - 1 || isPast(next) || samePast.has(next) ? 'have' : word;
  });
}

const firstPerson = new Map<CourseId | undefined, string>([
  ['es-CO', 'yo'],
  ['pt-BR', 'eu'],
]);
const beforeVerb = new Set(
  'não no nao também también tambien já ya nunca siempre sempre nos'.split(' '),
);

// Em espanhol e português, "yo" e "eu" são opcionais: "Yo quiero ir" vale por "Quiero ir". Ficam
// quando fazem falta: sujeito composto ("Ana y yo vamos") e fim de frase ("más alto que yo").
function dropFirstPerson(value: string, pronoun: string): string {
  const words = normalize(value).split(' ');
  return words
    .filter((word, i) => {
      if (word !== pronoun) return true;
      const next = words.slice(i + 1).find((item) => !beforeVerb.has(item));
      if (next === undefined || next === 'y' || next === 'e') return true;
      const joined = i > 0 && (words[i - 1] === 'y' || words[i - 1] === 'e');
      return joined && next.endsWith('mos');
    })
    .join(' ');
}

export function gradeText(
  answer: string,
  accepted: readonly string[],
  course?: CourseId,
): { result: Grade; matched?: string } {
  const given = normalize(answer);
  if (given !== '') {
    const exact = accepted.find((item) => normalize(item) === given);
    if (exact !== undefined) return { result: 'correct', matched: exact };
    if (course === 'en' || course === 'en-es') {
      const expanded = [expandEnglish(answer).join(' '), expandEnglish(answer, true).join(' ')];
      const matched = accepted.find((item) => expanded.includes(expandEnglish(item).join(' ')));
      if (matched !== undefined) return { result: 'correct', matched };
    }
    const pronoun = firstPerson.get(course);
    const reduce = (value: string) =>
      pronoun === undefined ? normalize(value) : dropFirstPerson(value, pronoun);
    const reduced = reduce(answer);
    const matched = accepted.find((item) => reduce(item) === reduced);
    if (matched !== undefined) return { result: 'correct', matched };
    const plain = stripAccents(reduced);
    const close = accepted.find((item) => stripAccents(reduce(item)) === plain);
    if (close !== undefined) return { result: 'accent', matched: close };
  }
  return { result: 'incorrect' };
}

const verdict = (ok: boolean): Grade => (ok ? 'correct' : 'incorrect');

/** Cada peça só pode ser usada quantas vezes aparece; a sequência é comparada peça a peça. */
function gradeOrder(
  available: readonly string[],
  answers: readonly (readonly string[])[],
  given: readonly string[],
): Grade {
  const left = [...available];
  for (const token of given) {
    const at = left.indexOf(token);
    if (at < 0) return 'incorrect';
    left.splice(at, 1);
  }
  const matches = (same: (a: string, b: string) => boolean) =>
    answers.some(
      (answer) => answer.length === given.length && answer.every((t, i) => same(t, given[i]!)),
    );
  if (matches((a, b) => normalize(a) === normalize(b))) return 'correct';
  const plain = (token: string) => stripAccents(normalize(token));
  return matches((a, b) => plain(a) === plain(b)) ? 'accent' : 'incorrect';
}

/** Usada no aparelho e no servidor. O idioma do curso decide como ler números na fala. */
export function gradeStep(step: Step, answer: Answer, course: CourseId): Grade | 'skipped' {
  if (step.type !== answer.type) {
    throw new Error(`Resposta "${answer.type}" não serve para o passo "${step.type}".`);
  }
  switch (step.type) {
    case 'choose':
    case 'listen':
      return verdict((answer as { optionId: string }).optionId === step.answerId);
    case 'order': {
      const { tokens } = answer as Extract<Answer, { type: 'order' }>;
      return gradeOrder(step.tokens, step.answers, tokens);
    }
    case 'type':
      return gradeText((answer as Extract<Answer, { type: 'type' }>).text, step.accepted, course)
        .result;
    case 'match': {
      const { pairs } = answer as Extract<Answer, { type: 'match' }>;
      const key = (pair: { target: string; pt: string }) => JSON.stringify([pair.target, pair.pt]);
      const given = new Set(pairs.map(key));
      return verdict(
        pairs.length === step.pairs.length && step.pairs.every((pair) => given.has(key(pair))),
      );
    }
    case 'speak': {
      const { transcript, skipped } = answer as Extract<Answer, { type: 'speak' }>;
      if (skipped) return 'skipped';
      // Acento vem do reconhecedor, não da pessoa: não gera aviso.
      return verdict(sameSpeech(step.target, transcript ?? '', course));
    }
    default:
      throw new Error(`O passo "${answer.type}" não é um exercício.`);
  }
}
