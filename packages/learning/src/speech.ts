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

function portugueseTimes(words: Words): string[] {
  if (words.some((word) => ['real', 'reais', 'centavos'].includes(word))) return [];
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
  if (words.at(-1) === 'hora' || words.at(-1) === 'horas') {
    add(ptHour(words.slice(0, -1)), 0);
  }
  for (let at = 1; at < words.length - 1; at++) {
    if (words[at] !== 'e') continue;
    const hour = ptHour(words.slice(0, at));
    if (hour === undefined) continue;
    add(hour, ptMinutes(words.slice(at + 1)));
  }
  const para = words.indexOf('para');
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

function portuguesePrices(words: Words): string[] {
  const keys: string[] = [];
  const centsOnly = words.at(-1) === 'centavos';
  const body = centsOnly ? words.slice(0, -1) : words;
  if (body.length === 0) return keys;
  const whole = parsePortuguese(body);
  if (centsOnly) {
    if (whole !== undefined && whole > 0) keys.push(`p:${whole}`);
    else {
      for (let at = 1; at < body.length - 1; at++) {
        if (body[at] !== 'e') continue;
        const reais = parsePortuguese(body.slice(0, at));
        const cents = parsePortuguese(body.slice(at + 1));
        if (
          reais !== undefined &&
          reais >= 1 &&
          cents !== undefined &&
          cents > 0 &&
          cents < 100
        ) {
          keys.push(`p:${reais * 100 + cents}`);
        }
      }
    }
    return keys;
  }
  if (whole !== undefined) {
    keys.push(`p:${whole * 100}`);
    return keys;
  }
  for (let at = 1; at < body.length - 1; at++) {
    if (body[at] !== 'e') continue;
    const reais = parsePortuguese(body.slice(0, at));
    const cents = parsePortuguese(body.slice(at + 1));
    if (reais !== undefined && reais >= 1 && cents !== undefined && cents > 0 && cents < 100) {
      keys.push(`p:${reais * 100 + cents}`);
    }
  }
  return keys;
}

function parsePortugueseAmount(words: Words): number | undefined {
  if (words.length === 1 && /^\d+$/.test(words[0]!)) return Number(words[0]);
  return parsePortuguese(words);
}

function moneyToken(reais: number, cents: number) {
  return cents > 0 ? `${reais},${String(cents).padStart(2, '0')}` : String(reais);
}

function takeCents(raw: string[], start: number): { cents: number; end: number } | undefined {
  let found: { cents: number; end: number } | undefined;
  const limit = Math.min(raw.length, start + 5);
  for (let end = start + 1; end <= limit; end++) {
    const value = parsePortugueseAmount(raw.slice(start, end));
    if (value !== undefined && value > 0 && value < 100) {
      let after = end;
      if (raw[after] === 'centavos') after += 1;
      found = { cents: value, end: after };
    }
  }
  return found;
}

/** Frases com real/reais/centavos viram uma quantia fechada; "real" adjetivo fica. */
function normalizePortuguesePrices(raw: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < raw.length) {
    const word = raw[i]!;
    if (word === 'reais' || word === 'real') {
      const next = raw[i + 1];
      const centsInfo = next === 'e' ? takeCents(raw, i + 2) : undefined;
      const closes = word === 'reais' || next === undefined || centsInfo !== undefined;
      if (closes) {
        let start = -1;
        let amount: number | undefined;
        for (let s = 0; s < out.length; s++) {
          const value = parsePortugueseAmount(out.slice(s));
          if (value !== undefined) {
            start = s;
            amount = value;
            break;
          }
        }
        if (start >= 0 && amount !== undefined) {
          out.splice(start);
          out.push(moneyToken(amount, centsInfo?.cents ?? 0));
          i = centsInfo ? centsInfo.end : i + 1;
          continue;
        }
      }
    } else if (word === 'centavos') {
      let start = -1;
      let cents: number | undefined;
      for (let s = 0; s < out.length; s++) {
        const value = parsePortugueseAmount(out.slice(s));
        if (value !== undefined && value > 0) {
          start = s;
          cents = value;
          break;
        }
      }
      if (start >= 0 && cents !== undefined) {
        out.splice(start);
        out.push(moneyToken(Math.floor(cents / 100), cents % 100));
        i += 1;
        continue;
      }
    }
    out.push(word);
    i += 1;
  }
  return out;
}

interface Language {
  code: LanguageCode;
  cardinal: Parse;
  times: (words: Words) => string[];
  prices?: (words: Words) => string[];
  digit: (word: string) => number | undefined;
  minus: string;
  plus: string;
  percent: string;
  and: string;
  currency: [one: string, many: string];
}

type LanguageCode = 'en' | 'es' | 'pt';

/** O idioma-alvo do curso decide como ler números e sinais na fala. */
const courseLanguages: Record<CourseId, LanguageCode> = {
  en: 'en',
  'es-CO': 'es',
  'en-es': 'en',
  'pt-BR': 'pt',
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
    prices: portuguesePrices,
    digit: (word) => (word === 'meia' ? 6 : ptDigit.get(word)),
    minus: 'menos',
    plus: 'mais',
    percent: 'por cento',
    and: 'e',
    currency: ['real', 'reais'],
  },
};

const numeric = /^\d+(?:[.,:]\d+)*$/;

function writtenPortuguese(token: string): string[] {
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(token)) {
    const [whole = '0', fraction = ''] = token.split(',');
    const reais = Number(whole.replaceAll('.', ''));
    const cents = Number((fraction + '00').slice(0, 2));
    const keys = [`p:${reais * 100 + cents}`];
    if (cents === 0) keys.push(`c:${reais}`);
    return keys;
  }
  if (/^\d+[.,]\d{1,2}$/.test(token)) {
    const [whole = '0', fraction = ''] = token.split(/[.,]/);
    const reais = Number(whole);
    const cents = Number((fraction + '00').slice(0, 2));
    const keys = [`p:${reais * 100 + cents}`];
    if (cents === 0 && !whole.startsWith('0')) keys.push(`c:${reais}`);
    return keys;
  }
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
  if (/^\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(token)) {
    return [`c:${Number(token.replace(/[.,]/g, ''))}`];
  }
  const time = /^(\d{1,2}):(\d{2})$/.exec(token);
  if (!time) return [];
  const [, hour, minutes] = time;
  const key = clock(Number(hour), Number(minutes));
  return minutes === '00' ? [key, `c:${Number(hour)}`] : [key];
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
function spoken(words: Words, language: Language): string[] {
  if (words.length === 1 && numeric.test(words[0]!)) return written(words[0]!, language);
  const keys = language.times(words);
  keys.push(...(language.prices?.(words) ?? []));
  const cardinal = language.cardinal(words);
  if (cardinal !== undefined) keys.push(`c:${cardinal}`);
  if (words.length > 1) {
    const sequence = words.map((w) => (/^\d$/.test(w) ? Number(w) : language.digit(w)));
    if (sequence.every((d) => d !== undefined && d < 10)) keys.push(`s:${sequence.join('')}`);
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

/** Sinais com significado viram palavras; os demais viram um marcador que só iguala a si mesmo. */
function spellSymbols(value: string, language: Language): string {
  const { plus, percent, and, currency } = language;
  const priced = value.replace(
    /(?:R\$\s*|\$\s?)(\d+(?:[.,]\d+)*)(\s*(?:dollars?|pesos?|reais?)(?!\p{L}))?/giu,
    (_match, amount: string, unit?: string) =>
      language.code === 'pt'
        ? amount
        : `${amount} ${unit ?? currency[amount === '1' ? 0 : 1]}`,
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
function tokens(value: string, language: Language): string[] {
  const parts = spellSymbols(value, language).split(
    /(?<![\p{L}\p{N}])(\d+(?:[.,:]\d+)*)(?![\p{L}\p{N}])/u,
  );
  const raw = parts.flatMap((part, i) =>
    i % 2 === 1 ? [part] : stripAccents(normalize(part)).split(' ').filter(Boolean),
  );
  return language.code === 'pt' ? normalizePortuguesePrices(raw) : raw;
}

/** Maior trecho que diz um número, em palavras: cabe um telefone dígito a dígito. */
const longest = 16;

export function sameSpeech(target: string, transcript: string, course: CourseId): boolean {
  const language = languages[courseLanguages[course]];
  const expected = tokens(target, language);
  const heard = tokens(transcript, language);
  const seen = new Set<string>();

  /** `a[i]` é algarismo e um trecho de `b` a partir de `j` diz o mesmo. */
  function number(a: Words, i: number, b: Words, j: number, next: (end: number) => boolean) {
    if (!numeric.test(a[i]!)) return false;
    const keys = new Set(written(a[i]!, language));
    for (let end = j + 1; end <= Math.min(b.length, j + longest); end++) {
      if (spoken(b.slice(j, end), language).some((key) => keys.has(key)) && next(end)) return true;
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

  if (expected.length > 0 && match(0, 0)) return true;
  if (
    language.prices &&
    expected.length > 0 &&
    heard.length > 0 &&
    expected.every((token) => !numeric.test(token)) &&
    heard.every((token) => !numeric.test(token))
  ) {
    const left = new Set(language.prices(expected));
    return language.prices(heard).some((key) => left.has(key));
  }
  return false;
}
