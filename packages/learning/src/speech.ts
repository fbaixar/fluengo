// Fala: o reconhecedor troca o que foi dito por algarismos ("seven" vira "7", "five thirty"
// vira "5:30"). Um bloco de algarismos vale pelas formas que uma pessoa diz: por extenso,
// dígito a dígito, hora ou preço. Palavra com palavra continua exata, e o que não é
// reconhecido (sinal, moeda, fração, unidade, decimal) fica para a comparação de texto.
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

// Português sem acentos, como os tokens chegam depois de `stripAccents`.
const ptDigit = table('zero um dois tres quatro cinco seis sete oito nove');
const ptUnits = new Map([...ptDigit, ['uma', 1], ['duas', 2]]);
const ptSmall = new Map([
  ...ptUnits,
  ...table('dez onze doze treze catorze quinze dezesseis dezessete dezoito dezenove', 10),
  ['quatorze', 14],
]);
const ptTens = table('vinte trinta quarenta cinquenta sessenta setenta oitenta noventa', 20, 10);
const ptHundreds = new Map(
  [
    'duzent',
    'trezent',
    'quatrocent',
    'quinhent',
    'seiscent',
    'setecent',
    'oitocent',
    'novecent',
  ].flatMap((stem, i) => [`${stem}os`, `${stem}as`].map((word) => [word, (i + 2) * 100])),
);

// Italiano sem acentos, como os tokens chegam depois de `stripAccents`.
const itDigit = table('zero uno due tre quattro cinque sei sette otto nove');
const itSimple = [
  'zero',
  'uno',
  'due',
  'tre',
  'quattro',
  'cinque',
  'sei',
  'sette',
  'otto',
  'nove',
  'dieci',
  'undici',
  'dodici',
  'tredici',
  'quattordici',
  'quindici',
  'sedici',
  'diciassette',
  'diciotto',
  'diciannove',
] as const;
const itTensWords = [
  'venti',
  'trenta',
  'quaranta',
  'cinquanta',
  'sessanta',
  'settanta',
  'ottanta',
  'novanta',
] as const;
const itFused = new Map<string, number>();
itSimple.forEach((word, value) => itFused.set(word, value));
const itBelow100: string[] = [...itSimple];
for (const [index, tens] of itTensWords.entries()) {
  const base = (index + 2) * 10;
  itBelow100[base] = tens;
  itFused.set(tens, base);
  for (let unit = 1; unit <= 9; unit++) {
    const word = (unit === 1 || unit === 8 ? tens.slice(0, -1) : tens) + itSimple[unit]!;
    itBelow100[base + unit] = word;
    itFused.set(word, base + unit);
  }
}
const itHundreds = [
  'cento',
  'duecento',
  'trecento',
  'quattrocento',
  'cinquecento',
  'seicento',
  'settecento',
  'ottocento',
  'novecento',
] as const;
for (const [index, hundreds] of itHundreds.entries()) {
  const base = (index + 1) * 100;
  itFused.set(hundreds, base);
  for (let unit = 1; unit <= 99; unit++) {
    const rest = itBelow100[unit]!;
    const fused = hundreds + rest;
    itFused.set(fused, base + unit);
    if (/^[aeiou]/.test(rest)) itFused.set(hundreds.slice(0, -1) + rest, base + unit);
  }
}

function parseItalianWord(token: string): number | undefined {
  const exact = itFused.get(token);
  if (exact !== undefined) return exact;
  if (token === 'mille') return 1000;
  if (token.startsWith('mille') && token.length > 5) {
    const rest = parseItalianWord(token.slice(5));
    return rest !== undefined && rest < 1000 ? 1000 + rest : undefined;
  }
  const at = token.lastIndexOf('mila');
  if (at > 0) {
    const times = parseItalianWord(token.slice(0, at));
    const tail = token.slice(at + 4);
    const rest = tail === '' ? 0 : parseItalianWord(tail);
    return times !== undefined && times > 1 && times < 1000 && rest !== undefined && rest < 1000
      ? times * 1000 + rest
      : undefined;
  }
  return undefined;
}

const parseItalian: Parse = (words) => {
  if (words.length === 0) return undefined;
  if (words.length === 1) return parseItalianWord(words[0]!);
  let total = 0;
  for (const word of words) {
    const value = parseItalianWord(word);
    if (value === undefined) return undefined;
    total += value;
  }
  return total;
};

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

function ptBelow100(words: Words): number | undefined {
  if (words.length === 0) return undefined;
  if (words.length === 1) return ptSmall.get(words[0]!) ?? ptTens.get(words[0]!);
  const [first = '', connector, last = ''] = words;
  if (words.length === 3 && connector === 'e') {
    const tens = ptTens.get(first);
    const unit = ptSmall.get(last);
    return tens !== undefined && unit !== undefined && unit > 0 && unit < 10
      ? tens + unit
      : undefined;
  }
  return undefined;
}

function ptBelow1000(words: Words): number | undefined {
  const [first = '', ...rest] = words;
  if (first === 'cem') return rest.length === 0 ? 100 : undefined;
  if (first === 'cento') {
    const tailWords = rest[0] === 'e' ? rest.slice(1) : rest;
    const tail = ptBelow100(tailWords);
    return tail !== undefined && tail > 0 && tail < 100 ? 100 + tail : undefined;
  }
  const hundreds = ptHundreds.get(first);
  if (hundreds !== undefined) {
    if (rest.length === 0) return hundreds;
    const tailWords = rest[0] === 'e' ? rest.slice(1) : rest;
    const tail = ptBelow100(tailWords);
    return tail !== undefined && tail > 0 && tail < 100 ? hundreds + tail : undefined;
  }
  return ptBelow100(words);
}

const parsePortuguese: Parse = (words) => {
  const at = words.indexOf('mil');
  if (at < 0) return ptBelow1000(words);
  const before = words.slice(0, at);
  const rawAfter = words.slice(at + 1);
  const after = rawAfter[0] === 'e' ? rawAfter.slice(1) : rawAfter;
  const times = before.length === 0 ? 1 : (ptBelow1000(before) ?? digits(before));
  const tail = after.length === 0 ? 0 : ptBelow1000(after);
  return times && times < 1000 && tail !== undefined && tail < 1000
    ? times * 1000 + tail
    : undefined;
};

/** Chave de hora ou preço: "five thirty" e "5:30" são `t:5:30`. */
const clock = (hour: number, minutes: number) => `t:${hour}:${String(minutes).padStart(2, '0')}`;

function italianTimes(words: Words): string[] {
  const keys: string[] = [];
  const add = (hour: number | undefined, minutes: number | undefined) => {
    if (
      hour !== undefined &&
      hour >= 0 &&
      hour <= 23 &&
      minutes !== undefined &&
      minutes >= 0 &&
      minutes < 60
    )
      keys.push(clock(hour, minutes));
  };
  const endsWith = (...tail: string[]) =>
    words.length > tail.length &&
    tail.every((word, index) => words[words.length - tail.length + index] === word);
  if (endsWith('e', 'mezza') || endsWith('e', 'mezzo')) add(parseItalian(words.slice(0, -2)), 30);
  if (endsWith('e', 'quarto') || endsWith('e', 'un', 'quarto'))
    add(parseItalian(words.slice(0, words.at(-2) === 'un' ? -3 : -2)), 15);
  if (endsWith('e', 'tre', 'quarti')) add(parseItalian(words.slice(0, -3)), 45);
  if (endsWith('meno', 'un', 'quarto')) {
    const hour = parseItalian(words.slice(0, -3));
    if (hour !== undefined) add(hour === 0 ? 23 : hour - 1, 45);
  }
  for (let at = 1; at < words.length - 1; at++) {
    if (words[at] !== 'e') continue;
    const rest = words.slice(at + 1);
    if (rest.length === 1 && (rest[0] === 'mezza' || rest[0] === 'mezzo')) continue;
    const hour = parseItalian(words.slice(0, at));
    const minutes = parseItalian(rest);
    if (hour !== undefined && minutes !== undefined && minutes >= 1 && minutes < 60)
      add(hour, minutes);
  }
  return keys;
}

function englishTimes(words: Words): string[] {
  const keys: string[] = [];
  const add = (hour: Words, minutes: number | undefined) => {
    const value = enBelow100(hour);
    if (value && minutes !== undefined) keys.push(clock(value, minutes));
  };
  const [first, second] = words;
  if (words.at(-1) === 'oclock') add(words.slice(0, -1), 0);
  if (second === 'past' && first === 'half') add(words.slice(2), 30);
  if (second === 'past' && first === 'quarter') add(words.slice(2), 15);
  if (words.at(-2) === 'oh') {
    const unit = enUnits.get(words.at(-1)!);
    if (unit && unit < 10) add(words.slice(0, -2), unit);
  }
  for (let at = 1; at < words.length; at++) {
    const minutes = enBelow100(words.slice(at));
    if (minutes !== undefined && minutes >= 10) add(words.slice(0, at), minutes);
  }
  return keys;
}

const esHour: Parse = (words) =>
  words.length === 1 && words[0] === 'una' ? 1 : esBelow100(words, esUnits);

function spanishTimes(words: Words): string[] {
  const keys: string[] = [];
  const add = (hour: Words, minutes: number | undefined, limit = 99) => {
    const value = esHour(hour);
    if (value && value <= limit && minutes !== undefined) keys.push(clock(value, minutes));
  };
  if (words.at(-2) === 'en' && words.at(-1) === 'punto') add(words.slice(0, -2), 0, 23);
  for (let at = 1; at < words.length; at++) {
    const rest = words.slice(at);
    if (rest[0] === 'y') {
      const part = rest.slice(1);
      const named = part.length === 1 ? { media: 30, cuarto: 15 }[part[0]!] : undefined;
      const minutes = named ?? esBelow100(part, esCompoundUnits);
      if (minutes && minutes < 60) add(words.slice(0, at), minutes, 23);
    } else {
      const minutes = esBelow100(rest, esCompoundUnits);
      if (minutes !== undefined && minutes >= 10) add(words.slice(0, at), minutes);
    }
  }
  return keys;
}

const ptHour: Parse = (words) => {
  if (words.length === 1 && /^\d+$/.test(words[0]!)) {
    const value = Number(words[0]);
    return value >= 1 && value <= 23 ? value : undefined;
  }
  const value = ptBelow100(words);
  return value !== undefined && value >= 1 && value <= 23 ? value : undefined;
};

function ptMinutes(words: Words): number | undefined {
  if (words.length === 1 && /^\d+$/.test(words[0]!)) {
    const value = Number(words[0]);
    return value > 0 && value < 60 ? value : undefined;
  }
  if (words.length === 1 && words[0] === 'meia') return 30;
  const value = ptBelow100(words);
  return value !== undefined && value > 0 && value < 60 ? value : undefined;
}

const beforeHour = new Set(['para', 'pra', 'pras']);

function portugueseTimes(words: Words): string[] {
  const keys: string[] = [];
  const add = (hour: number | undefined, minutes: number | undefined) => {
    if (hour !== undefined && minutes !== undefined) keys.push(clock(hour, minutes));
  };
  const named =
    words[0] === 'meio' && words[1] === 'dia'
      ? 12
      : words[0] === 'meia' && words[1] === 'noite'
        ? 0
        : undefined;
  if (named !== undefined) {
    if (words.length === 2) add(named, 0);
    else if (words.length >= 3 && words[2] === 'e') add(named, ptMinutes(words.slice(3)));
  }
  for (let at = 1; at < words.length - 1; at++) {
    if (words[at] !== 'e') continue;
    const hour = ptHour(words.slice(0, at));
    if (hour === undefined) continue;
    add(hour, ptMinutes(words.slice(at + 1)));
  }
  const para = words.findIndex((word) => beforeHour.has(word));
  if (para > 0 && para < words.length - 1) {
    const minutes = ptMinutes(words.slice(0, para));
    const rest = words.slice(para + 1);
    const hourWords =
      rest[0] === 'a' || rest[0] === 'as' || rest[0] === 'o' || rest[0] === 'os'
        ? rest.slice(1)
        : rest;
    const namedHour =
      hourWords.length === 2 && hourWords[0] === 'meio' && hourWords[1] === 'dia'
        ? 12
        : hourWords.length === 2 && hourWords[0] === 'meia' && hourWords[1] === 'noite'
          ? 0
          : undefined;
    const hour = namedHour ?? ptHour(hourWords);
    if (minutes !== undefined && hour !== undefined) {
      const previous = 60 - minutes;
      if (hour === 0) {
        keys.push(clock(23, previous));
      } else if (hour === 1) {
        keys.push(clock(12, previous));
        keys.push(clock(0, previous));
      } else {
        keys.push(clock(hour - 1, previous));
      }
    }
  }
  return keys;
}

/** Centavos de um bloco de algarismos em reais: "12", "12,50", "12.50", "1.250,00", "2,000". */
function centsOf(token: string): number | undefined {
  const found =
    /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(token) ??
    /^(\d+)\.(\d{1,2})$/.exec(token) ??
    /^(\d{1,3}(?:,\d{3})+)$/.exec(token);
  if (!found) return undefined;
  const [, whole = '', fraction = ''] = found;
  return Number(whole.replace(/[.,]/g, '')) * 100 + Number(fraction.padEnd(2, '0'));
}

/** Centavos de um número de reais dito antes da unidade, em algarismos ou por extenso. */
function reaisOf(words: Words): number | undefined {
  if (words.length === 1 && numeric.test(words[0]!)) return centsOf(words[0]!);
  const value = parsePortuguese(words);
  return value === undefined ? undefined : value * 100;
}

/** Os centavos depois do "e": de 1 a 99. */
function centsPart(words: Words): number | undefined {
  const [first = ''] = words;
  const value =
    words.length === 1 && /^\d{1,2}$/.test(first) ? Number(first) : parsePortuguese(words);
  return value !== undefined && value > 0 && value < 100 ? value : undefined;
}

/** "e <centavos> [centavos]" a partir de `at`; sem a palavra "centavos", "um" é artigo. */
function centsAfter(raw: Words, at: number): { cents: number; end: number } | undefined {
  if (raw[at] !== 'e') return undefined;
  for (let end = Math.min(raw.length, at + 4); end > at + 1; end--) {
    const part = raw.slice(at + 1, end);
    const cents = centsPart(part);
    if (cents === undefined) continue;
    // "dez reais e dois reais" são duas quantias, não R$ 10,02.
    if (raw[end] === 'reais' || raw[end] === 'real') return undefined;
    if (raw[end] === 'centavos' || raw[end] === 'centavo') return { cents, end: end + 1 };
    if (part[0] !== 'um' && part[0] !== 'uma') return { cents, end };
  }
  return undefined;
}

/**
 * Toda quantia explícita vira um token `$<centavos>`, que nunca é lido como hora. "real",
 * "reais" e "centavos" só contam logo depois de um número. O singular "real" só fecha "um"
 * ou "1", no fim da frase ou antes dos centavos: no meio ele pode ser adjetivo ("um real
 * problema") e fica como palavra, que ainda casa com R$ 1 (ver `portugueseAmounts`).
 * Limite: "reais" depois de número é sempre moeda, mesmo em "dois reais perigos".
 */
function moneyTokens(raw: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < raw.length) {
    const word = raw[i]!;
    const isCents = word === 'centavos' || word === 'centavo';
    if (isCents || word === 'reais' || word === 'real') {
      // O maior número que termina aqui: "vinte e cinco", não só "cinco".
      const start = out.findIndex((_, at) => reaisOf(out.slice(at)) !== undefined);
      const number = start < 0 ? [] : out.slice(start);
      let total = reaisOf(number);
      let end = i + 1;
      if (total !== undefined && isCents) total = total % 100 === 0 ? total / 100 : undefined;
      else if (total !== undefined) {
        const more = total % 100 === 0 ? centsAfter(raw, end) : undefined;
        if (more) ({ end } = more);
        const one = number.length === 1 && (number[0] === 'um' || number[0] === '1');
        if (word === 'real' && !(one && (more || end === raw.length))) total = undefined;
        else total += more?.cents ?? 0;
      }
      if (total !== undefined) {
        out.splice(start, number.length, `$${total}`);
        i = end;
        continue;
      }
    }
    out.push(word);
    i += 1;
  }
  return out;
}

const dayParts = new Set(['manha', 'tarde', 'noite', 'madrugada']);
const hourUnits = new Set(['hora', 'horas']);

/** O maior número que começa em `at`: "cinco", "vinte e três", "17" ou um "5:30" já escrito. */
function numberAt(raw: Words, at: number) {
  const written = /^(\d{1,2}):([0-5]\d)$/.exec(raw[at] ?? '');
  if (written) {
    const [, hour, minutes] = written;
    return { end: at + 1, hour: Number(hour), minutes: Number(minutes) };
  }
  // O maior primeiro: em "cento e duas horas" a hora não é "duas".
  for (let end = Math.min(raw.length, at + 6); end > at; end--) {
    const part = raw.slice(at, end);
    const hour = digits(part) ?? parsePortuguese(part);
    if (hour !== undefined) return { end, hour, minutes: undefined };
  }
  return undefined;
}

/** "e <minutos> [minutos]" a partir de `at`; como nos centavos, "um" solto no meio é artigo. */
function minutesAfter(raw: Words, at: number): { minutes: number; end: number } | undefined {
  if (raw[at] !== 'e') return undefined;
  for (let end = Math.min(raw.length, at + 4); end > at + 1; end--) {
    const part = raw.slice(at + 1, end);
    const [first = ''] = part;
    const half = part.length === 1 && first === 'meia';
    const minutes = half ? 30 : (digits(part) ?? ptBelow100(part));
    if (minutes === undefined || minutes < 1 || minutes > 59) continue;
    const next = raw[end] ?? '';
    // "duas horas e três horas" são duas durações.
    if (hourUnits.has(next)) continue;
    if (next === 'minuto' || next === 'minutos') return { minutes, end: end + 1 };
    const closes = end === raw.length || (raw[end] === 'da' && dayParts.has(raw[end + 1]!));
    if ((first !== 'um' && first !== 'uma') || closes) return { minutes, end };
  }
  return undefined;
}

const minuteUnits = new Set(['minuto', 'minutos']);
const articles = new Set(['a', 'as', 'o', 'os']);

/** "quinze [minutos] para [as]": o número que vem depois é o alvo da conta, não uma hora. */
function countsDownTo(before: Words): boolean {
  let at = before.length - 1;
  if (articles.has(before[at]!)) at--;
  if (!beforeHour.has(before[at]!)) return false;
  at--;
  if (minuteUnits.has(before[at]!)) at--;
  return at >= 0 && ptMinutes([before[at]!]) !== undefined;
}

/** O número antes de `at` são os minutos de uma conta: "[às] cinco para as seis". */
function isCountdownMinutes(raw: Words, at: number): boolean {
  let next = minuteUnits.has(raw[at]!) ? at + 1 : at;
  const word = raw[next];
  if (!beforeHour.has(word!)) return false;
  next++;
  // Sem artigo, "para duas pessoas" não é conta.
  if (articles.has(raw[next]!)) next++;
  else if (word !== 'pras' && raw[next] !== 'uma' && raw[next] !== '1') return false;
  return numberAt(raw, next) !== undefined || raw[next] === 'meio' || raw[next] === 'meia';
}

/**
 * Único lugar que decide se um número é hora. É quando vem seguido de "horas", depois de "às" ou
 * "as", de "à" ou "a" sendo "uma", ou de "das" numa faixa ("das nove às seis"). A hora vira um
 * token `@<h>:<mm>`, que nunca é quantia. Hora cheia seguida de "da manhã" e afins vira
 * `<h>:00`, que também casa com o número sozinho. Acima de 23 é duração e fica como está.
 */
function timeTokens(raw: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < raw.length) {
    const found = numberAt(raw, i);
    if (found === undefined) {
      out.push(raw[i]!);
      i += 1;
      continue;
    }
    const { end: after, hour } = found;
    const unit = hourUnits.has(raw[after]!);
    const countdown = countsDownTo(out);
    const next = unit ? after + 1 : after;
    const more = found.minutes === undefined ? minutesAfter(raw, next) : undefined;
    const end = more?.end ?? next;
    const previous = out.at(-1);
    const introduced =
      previous === 'as' ||
      (previous === 'a' && hour === 1 && raw[i] !== 'um') ||
      (previous === 'das' && raw[end] === 'as' && numberAt(raw, end + 1) !== undefined);
    const isHour =
      hour <= 23 && !countdown && (unit || (introduced && !isCountdownMinutes(raw, after)));
    if (!isHour) {
      out.push(...raw.slice(i, after));
      // "quinze para as cinco horas" diz o mesmo que "quinze para as cinco".
      i = unit && countdown && hour <= 23 ? after + 1 : after;
      continue;
    }
    const minutes = found.minutes ?? more?.minutes ?? 0;
    const period = raw[end] === 'da' && dayParts.has(raw[end + 1]!);
    const time = `${hour}:${String(minutes).padStart(2, '0')}`;
    out.push(minutes === 0 && period ? time : `@${time}`);
    i = end;
  }
  return out;
}

/**
 * Quantias que um trecho sem moeda pode dizer: o cardinal ("doze" = R$ 12) ou, quando não é
 * um cardinal, reais e centavos ("doze e cinquenta" = R$ 12,50; "vinte e cinco" é só 25).
 */
function portugueseAmounts(words: Words): string[] {
  const whole = parsePortuguese(words);
  if (whole !== undefined) return [`m:${whole * 100}`];
  if (words.length === 2 && words[1] === 'real' && (words[0] === 'um' || words[0] === '1')) {
    return ['m:100'];
  }
  const keys: string[] = [];
  words.forEach((word, at) => {
    if (word !== 'e') return;
    const before = words.slice(0, at);
    const reais = before.length === 1 && before[0] === '0' ? 0 : reaisOf(before);
    const cents = centsPart(words.slice(at + 1));
    if (reais !== undefined && cents !== undefined && reais % 100 === 0) {
      keys.push(`m:${reais + cents}`);
    }
  });
  return keys;
}

interface Language {
  code: LanguageCode;
  cardinal: Parse;
  times: (words: Words) => string[];
  amounts?: (words: Words) => string[];
  digit: (word: string) => number | undefined;
  minus: string;
  plus: string;
  percent: string;
  and: string;
  currency: [one: string, many: string];
}

type LanguageCode = 'en' | 'es' | 'pt' | 'it';

/** O idioma-alvo do curso decide como ler números e sinais na fala. */
const courseLanguages: Record<CourseId, LanguageCode> = {
  en: 'en',
  'es-CO': 'es',
  'en-es': 'en',
  'pt-BR': 'pt',
  'en-it': 'en',
  'es-it': 'es',
  'pt-it': 'pt',
  'es-en': 'es',
  'pt-en': 'pt',
  it: 'it',
  'it-es': 'it',
  'it-en': 'it',
};

const languages: Record<LanguageCode, Language> = {
  en: {
    code: 'en',
    cardinal: parseEnglish,
    times: englishTimes,
    // "oh" é como se dita o zero num telefone.
    digit: (word) => (word === 'oh' ? 0 : enUnits.get(word)),
    minus: 'minus',
    plus: 'plus',
    percent: 'percent',
    and: 'and',
    currency: ['dollar', 'dollars'],
  },
  es: {
    code: 'es',
    cardinal: parseSpanish,
    times: spanishTimes,
    digit: (word) => esUnits.get(word),
    minus: 'menos',
    plus: 'más',
    percent: 'por ciento',
    and: 'y',
    currency: ['peso', 'pesos'],
  },
  pt: {
    code: 'pt',
    cardinal: parsePortuguese,
    times: portugueseTimes,
    amounts: portugueseAmounts,
    digit: (word) => (word === 'meia' ? 6 : ptDigit.get(word)),
    minus: 'menos',
    plus: 'mais',
    percent: 'por cento',
    and: 'e',
    currency: ['real', 'reais'],
  },
  it: {
    code: 'it',
    cardinal: parseItalian,
    times: italianTimes,
    digit: (word) => itDigit.get(word),
    minus: 'meno',
    plus: 'piu',
    percent: 'per cento',
    and: 'e',
    currency: ['euro', 'euro'],
  },
};

const numeric = /^\d+(?:[.,:]\d+)*$/;

function writtenPortuguese(token: string): string[] {
  const time = /^(\d{1,2}):(\d{2})$/.exec(token);
  if (time) {
    const [, hour, minutes] = time;
    const key = clock(Number(hour), Number(minutes));
    return minutes === '00' ? [key, `c:${Number(hour)}`] : [key];
  }
  const cents = centsOf(token);
  if (cents === undefined) return [];
  // "07" é dígito a dígito, não quantia.
  const keys = /^0\d+$/.test(token) ? [] : [`m:${cents}`];
  if (/^\d+$/.test(token)) {
    keys.push(`s:${token}`);
    if (token === '0' || !token.startsWith('0')) {
      keys.push(`c:${Number(token)}`);
      const minutes = token.slice(-2);
      if ((token.length === 3 || token.length === 4) && minutes !== '00') {
        keys.push(clock(Number(token.slice(0, -2)), Number(minutes)));
      }
    }
  } else if (cents % 100 === 0 && !token.startsWith('0')) keys.push(`c:${cents / 100}`);
  return keys;
}

/** Leituras de um bloco de algarismos; sem leitura, só vale o texto idêntico. */
function written(token: string, language: Language): string[] {
  if (language.code === 'pt') return writtenPortuguese(token);
  if (/^\d+$/.test(token)) {
    const keys = [`s:${token}`];
    if (token === '0' || !token.startsWith('0')) {
      keys.push(`c:${Number(token)}`);
      const minutes = token.slice(-2);
      if ((token.length === 3 || token.length === 4) && minutes !== '00') {
        keys.push(clock(Number(token.slice(0, -2)), Number(minutes)));
      }
    }
    return keys;
  }
  // "2.000" e "2,000" são sempre dois mil.
  if (/^\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(token)) {
    return [`c:${Number(token.replace(/[.,]/g, ''))}`];
  }
  const time = /^(\d{1,2})([:.,])(\d{2})$/.exec(token);
  if (!time) return [];
  const [, hour, separator, minutes] = time;
  const key = clock(Number(hour), Number(minutes));
  return separator === ':' && minutes === '00' ? [key, `c:${Number(hour)}`] : [key];
}

/** Leituras de um trecho dito. */
function spoken(words: Words, language: Language, phone: boolean): string[] {
  if (words.length === 1 && numeric.test(words[0]!)) return written(words[0]!, language);
  if (words.length === 1 && words[0]!.startsWith('@')) return [`t:${words[0]!.slice(1)}`];
  const keys = language.times(words);
  keys.push(...(language.amounts?.(words) ?? []));
  const cardinal = language.cardinal(words);
  if (cardinal !== undefined) keys.push(`c:${cardinal}`);
  if (words.length > 1) {
    const sequence = words.map((w) => (/^\d$/.test(w) ? Number(w) : language.digit(w)));
    if (sequence.every((d) => d !== undefined && d < 10)) keys.push(`s:${sequence.join('')}`);
    else if (phone) {
      // Telefone misto: "9861 meia 234".
      const mixed = words.map((w) => (/^\d+$/.test(w) ? w : language.digit(w))).join('');
      const whole = words.every((w) => /^\d+$/.test(w) || language.digit(w) !== undefined);
      // Só com palavra no meio: dois blocos vizinhos já foram (ou não) juntados antes.
      const spelledOut = words.some((w) => !/^\d+$/.test(w));
      if (whole && spelledOut && mixed.length >= 8) keys.push(`s:${mixed}`);
    }
  }
  return keys;
}

/**
 * Traço (hífen, menos, travessão) é sinal quando o que vem depois é número, com qualquer
 * espaço ou pontuação no meio. Antes de palavra é pontuação; hífen colado entre duas palavras
 * ou dois algarismos ("twenty-one", "555-0123") só separa.
 */
function spellDashes(value: string, { cardinal, minus }: Language): string {
  return value.replace(/[\p{Pd}−]/gu, (dash, at: number) => {
    const before = value.slice(0, at);
    const after = value.slice(at + 1);
    const joins =
      /[-‐‑]/.test(dash) &&
      ((/[\p{L}\p{M}]$/u.test(before) && /^\p{L}/u.test(after)) ||
        (/\p{N}$/u.test(before) && /^\p{N}/u.test(after)));
    if (joins) return dash;
    const [first = '', second = ''] = after.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
    // "a hundred" é número; "a book" não.
    const word = stripAccents(normalize(first === 'a' ? second : first));
    const isNumber =
      /^\p{N}/u.test(word) ||
      ['hundred', 'thousand', 'ciento'].includes(word) ||
      cardinal([word]) !== undefined;
    return isNumber ? ` ${minus} ` : ' ';
  });
}

const ordinals = 'primeir segund terceir quart quint sext setim oitav non decim'.split(' ');

/** Grafias do reconhecedor em português: "5h30", "30 min", "1º" e "R$ 2 mil". */
function spellPortuguese(value: string): string {
  return value
    .replace(
      /(?<![\p{L}\p{N}.,:])(\d{1,3}(?::\d{2})?)\s*(?:hrs|hs|h)(?:\s*(\d{2})(?:\s*(?:minutos|min|m)(?!\p{L}))?)?(?![\p{L}\p{N}])/giu,
      (_match, hour: string, minutes?: string) =>
        minutes && minutes !== '00' ? `${hour} horas e ${minutes} minutos` : `${hour} horas`,
    )
    .replace(/(?<=\d)\s*min(?![\p{L}\p{N}])/giu, ' minutos')
    .replace(
      // "°" é também grau, então só vale como ordinal em "1° de maio".
      /(?<![\p{L}\p{N}.,])(10|[1-9])\s?(?:([ºª])|°(?=\s+de(?!\p{L})))(?![\p{L}\p{N}])/gu,
      (_match, n: string, mark?: string) => `${ordinals[Number(n) - 1]}${mark === 'ª' ? 'a' : 'o'}`,
    )
    .replace(/R\$\s*(\d+)\s+mil(?:\s+reais)?(?!\p{L}|\s+e\s)/giu, '$1 mil reais');
}

const phoneWords = new Set(
  'telefone telefones fone celular numero whatsapp zap contato liga ligue ligar'.split(' '),
);

/** A frase pede um telefone: fala dele ou é só o número. */
function asksPhone(target: string, { digit }: Language): boolean {
  const words = stripAccents(normalize(target)).split(' ');
  return (
    words.some((word) => phoneWords.has(word)) ||
    words.every((word) => /^\d+$/.test(word) || digit(word) !== undefined)
  );
}

/**
 * Junta os grupos de um telefone ("(11) 9861-1234", "9861.1234") num bloco só. Vírgula ou
 * palavra no meio separa números diferentes. Vale de 8 a 13 dígitos.
 */
function joinPhones(value: string): string {
  return value.replace(
    /(?<![\p{L}\p{N}$.,:/])\(?\d+(?:(?:\s*[().\p{Pd}]\s*|\s+)\d+)+\)?(?![\p{L}\p{N}]|[,:/]\d)/gu,
    (run) => {
      const number = run.replace(/\D/g, '');
      return number.length >= 8 && number.length <= 13 ? number : run;
    },
  );
}

function italianMoney(amount: string): string {
  const grouped = /^\d{1,3}(?:\.\d{3})+$/.test(amount);
  const clean = grouped ? amount.replaceAll('.', '') : amount;
  const found = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(clean);
  if (!found) return `${amount} euro`;
  const [, wholeText = '0', fraction = ''] = found;
  const whole = Number(wholeText);
  const cents = fraction === '' ? 0 : Number(fraction.padEnd(2, '0'));
  if (cents === 0) return `${whole} euro`;
  if (whole === 0) return `${cents} centesimi`;
  return `${whole} euro e ${cents} centesimi`;
}

/** Sinais com significado viram palavras; os demais viram um marcador que só iguala a si mesmo. */
function spellSymbols(value: string, language: Language): string {
  const { plus, percent, and, currency } = language;
  // Em português só "R$" é moeda, e vira "reais" para `moneyTokens` não perder que é preço.
  const priced =
    language.code === 'pt'
      ? value.replace(
          /(?<!\p{L})R\$\s*(\d+(?:[.,]\d+)*)(\s*(?:reais|real)(?!\p{L}))?/giu,
          '$1 reais',
        )
      : language.code === 'it'
        ? value
            .replace(
              /€\s*(\d+(?:[.,]\d+)*)/gu,
              (_match, amount: string) => ` ${italianMoney(amount)} `,
            )
            .replace(
              /(\d+(?:[.,]\d+)*)\s*(?:€|(?:euro|eur)(?!\p{L}))/giu,
              (_match, amount: string) => ` ${italianMoney(amount)} `,
            )
        : value.replace(
            /\$\s?(\d+(?:[.,]\d+)*)(\s*(?:dollars?|pesos?)(?!\p{L}))?/giu,
            (_match, amount: string, unit?: string) =>
              `${amount} ${unit ?? currency[amount === '1' ? 0 : 1]}`,
          );
  return spellDashes(priced, language)
    .replace(/%/g, ` ${percent} `)
    .replace(/\+/g, ` ${plus} `)
    .replace(/&/g, ` ${and} `)
    .replace(
      /(?<![\p{L}\p{N}])[.,](?=\d)|(?<=\d)\s*\/\s*(?=\d)|(?![`´])[\p{S}‰#\\/*@]/gu,
      (mark) => ` qx${mark.trim().codePointAt(0)} `,
    );
}

/** Palavras normalizadas; blocos de algarismos ficam como foram escritos. */
function tokens(value: string, language: Language, phone: boolean): string[] {
  const portuguese = language.code === 'pt';
  const spelled = portuguese ? spellPortuguese(value) : value;
  const parts = spellSymbols(phone ? joinPhones(spelled) : spelled, language).split(
    /(?<![\p{L}\p{N}])(\d+(?:[.,:]\d+)*)(?![\p{L}\p{N}])/u,
  );
  const raw = parts.flatMap((part, i) =>
    i % 2 === 1 ? [part] : stripAccents(normalize(part)).split(' ').filter(Boolean),
  );
  return portuguese ? timeTokens(moneyTokens(raw)) : raw;
}

/** Maior trecho que diz um número, em palavras: cabe um telefone dígito a dígito. */
const longest = 16;

export function sameSpeech(target: string, transcript: string, course: CourseId): boolean {
  const language = languages[courseLanguages[course]];
  const phone = language.code === 'pt' && asksPhone(target, language);
  const expected = tokens(target, language, phone);
  const heard = tokens(transcript, language, phone);
  const seen = new Set<string>();

  /** `a[i]` é algarismo ou quantia e um trecho de `b` a partir de `j` diz o mesmo. */
  function number(a: Words, i: number, b: Words, j: number, next: (end: number) => boolean) {
    const token = a[i]!;
    const money = token.startsWith('$');
    const time = token.startsWith('@');
    if (!money && !time && !numeric.test(token)) return false;
    const keys = new Set(money ? [`m:${token.slice(1)}`] : spoken([token], language, phone));
    for (let end = j + 1; end <= Math.min(b.length, j + longest); end++) {
      if (spoken(b.slice(j, end), language, phone).some((key) => keys.has(key)) && next(end))
        return true;
    }
    return false;
  }

  // Só no português: duas formas por extenso da mesma hora ("duas e meia", "2 e trinta").
  const hours = (words: Words) =>
    words.map((_, from) => {
      const found: [end: number, keys: string[]][] = [];
      for (let end = from + 1; end <= Math.min(words.length, from + longest); end++) {
        const keys = language.times(words.slice(from, end));
        if (keys.length > 0) found.push([end, keys]);
      }
      return found;
    });
  const [expectedHours, heardHours] =
    language.code === 'pt' ? [hours(expected), hours(heard)] : [[], []];

  function hour(i: number, j: number) {
    return (expectedHours[i] ?? []).some(([endI, a]) =>
      (heardHours[j] ?? []).some(([endJ, b]) => a.some((k) => b.includes(k)) && match(endI, endJ)),
    );
  }

  /** Num telefone ditado, "meia" é seis; só ao lado de outro dígito ("seis e meia" não é). */
  const dialed = (words: Words, at: number) =>
    (words[at] === 'seis' || words[at] === 'meia') &&
    [words[at - 1], words[at + 1]].some(
      (w) => w !== undefined && (/^\d+$/.test(w) || language.digit(w) !== undefined),
    );

  function match(i: number, j: number): boolean {
    if (i === expected.length || j === heard.length) {
      return i === expected.length && j === heard.length;
    }
    const key = `${i},${j}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return (
      (expected[i] === heard[j] && match(i + 1, j + 1)) ||
      (phone && dialed(expected, i) && dialed(heard, j) && match(i + 1, j + 1)) ||
      number(expected, i, heard, j, (end) => match(i + 1, end)) ||
      number(heard, j, expected, i, (end) => match(end, j + 1)) ||
      hour(i, j)
    );
  }

  return expected.length > 0 && match(0, 0);
}
