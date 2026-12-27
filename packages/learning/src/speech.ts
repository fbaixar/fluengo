// Fala: o reconhecedor troca números por extenso por algarismos ("seven" vira "7").
// Algarismo só vale pelo número de mesmo valor; palavra com palavra continua exata.
import type { CourseId } from '@fluengo/contracts';
import { normalize, stripAccents } from './text.ts';

type Words = readonly string[];
type Parse = (words: Words) => number | undefined;

/** Posição na lista = valor. */
const table = (list: string, start = 0, step = 1) =>
  new Map(list.split(' ').map((word, i) => [word, start + i * step]));

const enUnits = table(
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen ' +
    'fifteen sixteen seventeen eighteen nineteen',
);
const enTens = table('twenty thirty forty fifty sixty seventy eighty ninety', 20, 10);

// Sem acentos. "un" e "una" sozinhos são artigos, então não entram aqui.
const esUnits = table('cero uno dos tres cuatro cinco seis siete ocho nueve');
const esSmall = new Map([
  ...esUnits,
  ...table(
    'diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte ' +
      'veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete ' +
      'veintiocho veintinueve',
    10,
  ),
  ['veintiun', 21],
  ['veintiuna', 21],
]);
/** Dentro de número composto ("treinta y un", "ciento una") eles contam. */
const esCompoundUnits = new Map([...esUnits, ['un', 1], ['una', 1]]);
const esTens = table('treinta cuarenta cincuenta sesenta setenta ochenta noventa', 30, 10);
const esHundreds = new Map(
  ['doscient', 'trescient', 'cuatrocient', 'quinient', 'seiscient', 'setecient', 'ochocient']
    .concat('novecient')
    .flatMap((stem, i) => [`${stem}os`, `${stem}as`].map((word) => [word, (i + 2) * 100])),
);

const digits: Parse = ([word, ...rest]) =>
  rest.length === 0 && /^\d+$/.test(word ?? '') ? Number(word) : undefined;

const enBelow100: Parse = ([first = '', second, ...rest]) => {
  if (rest.length > 0) return undefined;
  if (second === undefined) return enUnits.get(first) ?? enTens.get(first);
  const tens = enTens.get(first);
  const unit = enUnits.get(second);
  return tens !== undefined && unit !== undefined && unit > 0 && unit < 10
    ? tens + unit
    : undefined;
};

/** `<cabeça> <escala> [and] <resto>`, como "two thousand and five". */
function enScaled(
  words: Words,
  at: number,
  scale: number,
  head: Parse,
  tail: Parse,
): number | undefined {
  const before = words.slice(0, at);
  const after = words.slice(at + 1);
  if (after[0] === 'and' && after.length > 1) after.shift();
  const times = before.length === 1 && before[0] === 'a' ? 1 : (head(before) ?? digits(before));
  const rest = after.length === 0 ? 0 : tail(after);
  if (!times || times >= 1000 || rest === undefined || rest >= scale) return undefined;
  return times * scale + rest;
}

const enBelow1000: Parse = (words) => {
  const at = words.indexOf('hundred');
  // A cabeça vai até 99 por causa de preços como "fifteen hundred".
  return at < 0 ? enBelow100(words) : enScaled(words, at, 100, enBelow100, enBelow100);
};

const parseEnglish: Parse = (words) => {
  const at = words.indexOf('thousand');
  return at < 0 ? enBelow1000(words) : enScaled(words, at, 1000, enBelow1000, enBelow1000);
};

function esBelow100(words: Words, units: Map<string, number>): number | undefined {
  const [first = '', and, last = ''] = words;
  if (words.length === 1) return units.get(first) ?? esSmall.get(first) ?? esTens.get(first);
  const tens = esTens.get(first);
  const unit = esCompoundUnits.get(last);
  return words.length === 3 && and === 'y' && tens !== undefined && unit ? tens + unit : undefined;
}

function esBelow1000(words: Words, units: Map<string, number>): number | undefined {
  const [first = '', ...rest] = words;
  if (first === 'cien' && rest.length === 0) return 100;
  const hundreds = first === 'ciento' ? 100 : esHundreds.get(first);
  if (hundreds === undefined) return esBelow100(words, units);
  if (rest.length === 0) return first === 'ciento' ? undefined : hundreds;
  const tail = esBelow100(rest, esCompoundUnits);
  return tail ? hundreds + tail : undefined;
}

const parseSpanish: Parse = (words) => {
  const at = words.indexOf('mil');
  if (at < 0) return esBelow1000(words, esUnits);
  const before = words.slice(0, at);
  const after = words.slice(at + 1);
  const times = before.length === 0 ? 1 : (esBelow1000(before, esCompoundUnits) ?? digits(before));
  const tail = after.length === 0 ? 0 : esBelow1000(after, esCompoundUnits);
  return times && times < 1000 && tail !== undefined ? times * 1000 + tail : undefined;
};

const parsers: Record<CourseId, Parse> = { en: parseEnglish, 'es-CO': parseSpanish };
/** Maior número por extenso aceito, em palavras. */
const longest = 12;

function tokens(value: string): string[] {
  // "2.000" e "2,000" são dois mil.
  const joined = value.replace(/\b\d{1,3}(?:[.,]\d{3})+\b/g, (n) => n.replace(/[.,]/g, ''));
  return stripAccents(normalize(joined)).split(' ').filter(Boolean);
}

export function sameSpeech(target: string, transcript: string, course: CourseId): boolean {
  const expected = tokens(target);
  const heard = tokens(transcript);
  const parse = parsers[course];
  const seen = new Set<string>();

  /** `a[i]` é algarismo e um trecho de `b` a partir de `j` diz o mesmo número. */
  function number(a: Words, i: number, b: Words, j: number, next: (end: number) => boolean) {
    const value = digits([a[i]!]);
    if (value === undefined) return false;
    for (let end = j + 1; end <= Math.min(b.length, j + longest); end++) {
      if (parse(b.slice(j, end)) === value && next(end)) return true;
    }
    return false;
  }

  function match(i: number, j: number): boolean {
    if (i === expected.length || j === heard.length) {
      return i === expected.length && j === heard.length;
    }
    const key = `${i},${j}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return (
      (expected[i] === heard[j] && match(i + 1, j + 1)) ||
      number(expected, i, heard, j, (end) => match(i + 1, end)) ||
      number(heard, j, expected, i, (end) => match(end, j + 1))
    );
  }

  return expected.length > 0 && match(0, 0);
}
