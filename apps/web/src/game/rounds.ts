// Rodadas do jogo de ligar pares. Tudo puro para testar com semente fixa.
import type { Vocabulary } from '@fluengo/contracts';
import { courseTargetLocale, type CourseLike } from '../language/course.ts';
import { SYNONYM_GROUPS } from './synonyms.ts';

export type GameWord = Pick<Vocabulary, 'id' | 'target' | 'pt'>;

export const ROUND_SIZE = 5;
/** Palavras sorteadas por partida: dá umas 60 rodadas sem travar o celular de quem já viu milhares. */
export const MAX_WORDS = 400;

/** Compara traduções ignorando caixa, espaços e pontuação. */
export function translationKey(value: string): string {
  return value
    .normalize('NFC')
    .toLocaleLowerCase('pt-BR')
    .replace(/['’‘`´]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

export interface GamePair {
  id: string;
  target: string;
  pt: string;
}

export interface GameRound {
  pairs: readonly GamePair[];
  /** Ordem dos ids na coluna da palavra estudada. */
  left: readonly string[];
  /** Ordem dos ids na coluna da tradução. */
  right: readonly string[];
}

export interface ReadyRounds {
  status: 'ready';
  rounds: GameRound[];
}

export interface TooFewWords {
  status: 'too-few';
  have: number;
  need: number;
}

export type RoundsResult = ReadyRounds | TooFewWords;

/** Mulberry32: pequeno, rápido e determinístico para a mesma semente. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function randomSeed(): number {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    const values = new Uint32Array(1);
    cryptoApi.getRandomValues(values);
    return values[0]!;
  }
  return Math.floor(Math.random() * 4_294_967_296);
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const pick = Math.min(index, Math.floor(random() * (index + 1)));
    const current = result[index]!;
    result[index] = result[pick]!;
    result[pick] = current;
  }
  return result;
}

/** Alternativas de uma tradução (ex.: "obrigado, obrigada" → obrigado / obrigada). */
export function translationAlternatives(value: string): string[] {
  const cleaned = value.replace(/\([^)]*\)/g, ' ');
  const parts = cleaned
    .split(/[,/;|]+|\s+(?:ou|or)\s+/i)
    .map(translationKey)
    .filter(Boolean);
  const full = translationKey(value);
  return [...new Set([...parts, full].filter(Boolean))];
}

const intersects = (left: ReadonlySet<string>, right: readonly string[]): boolean => {
  for (const value of right) if (left.has(value)) return true;
  return false;
};

function acceptedTranslations(words: readonly GameWord[]): Map<string, Set<string>> {
  const acceptedByTarget = new Map<string, Set<string>>();
  for (const word of words) {
    const key = translationKey(word.target);
    let accepted = acceptedByTarget.get(key);
    if (!accepted) {
      accepted = new Set<string>();
      acceptedByTarget.set(key, accepted);
    }
    for (const alternative of translationAlternatives(word.pt)) accepted.add(alternative);
  }
  return acceptedByTarget;
}

const targetLanguageKey = (course: CourseLike): 'en' | 'es' | 'pt' | 'it' => {
  const locale = courseTargetLocale(course);
  return locale === 'en-US' ? 'en' : locale === 'es-CO' ? 'es' : locale === 'it-IT' ? 'it' : 'pt';
};

/** Para cada palavra-alvo, os sinônimos dela na língua estudada pelo curso. */
function synonymsByTarget(course: CourseLike): Map<string, Set<string>> {
  const synonyms = new Map<string, Set<string>>();
  for (const group of SYNONYM_GROUPS[targetLanguageKey(course)]) {
    const keys = group.map(translationKey);
    for (const key of keys) synonyms.set(key, new Set([...(synonyms.get(key) ?? []), ...keys]));
  }
  return synonyms;
}

/**
 * Duas palavras são compatíveis quando não repetem o target, não são sinônimas e nenhuma
 * tradução aceita de uma (pelo vocabulário recebido) coincide com uma alternativa da opção
 * da outra — assim nenhuma ligação cruzada válida é tratada como erro.
 */
function compatibilityGraph(
  words: readonly GameWord[],
  acceptedByTarget: ReadonlyMap<string, ReadonlySet<string>>,
  course: CourseLike,
): {
  compatible: ReadonlyArray<ReadonlySet<number>>;
  order: number[];
} {
  const count = words.length;
  const targetKeys = words.map((word) => translationKey(word.target));
  const optionAlts = words.map((word) => translationAlternatives(word.pt));
  const synonyms = synonymsByTarget(course);
  const compatible = Array.from({ length: count }, () => new Set<number>());
  for (let left = 0; left < count; left++) {
    const acceptedLeft = acceptedByTarget.get(targetKeys[left]!)!;
    for (let right = left + 1; right < count; right++) {
      if (targetKeys[left] === targetKeys[right]) continue;
      if (synonyms.get(targetKeys[left]!)?.has(targetKeys[right]!)) continue;
      if (intersects(acceptedLeft, optionAlts[right]!)) continue;
      const acceptedRight = acceptedByTarget.get(targetKeys[right]!)!;
      if (intersects(acceptedRight, optionAlts[left]!)) continue;
      compatible[left]!.add(right);
      compatible[right]!.add(left);
    }
  }
  // Palavras mais restritas primeiro, para espalhar conflitos entre as rodadas.
  const order = Array.from({ length: count }, (_, index) => index).sort(
    (a, b) => compatible[a]!.size - compatible[b]!.size || a - b,
  );
  return { compatible, order };
}

/**
 * Teto do grupo que cabe em cada final da lista: palavras incompatíveis entre si dividem a
 * mesma "cor" e só uma delas pode entrar. Para de contar quando já dá uma rodada.
 */
function colorBounds(
  candidates: readonly number[],
  compatible: ReadonlyArray<ReadonlySet<number>>,
): number[] {
  const bounds = new Array<number>(candidates.length).fill(ROUND_SIZE);
  const colors: number[][] = [];
  for (let index = candidates.length - 1; index >= 0; index--) {
    const vertex = candidates[index]!;
    const color = colors.find((members) =>
      members.every((other) => !compatible[vertex]!.has(other)),
    );
    if (color) color.push(vertex);
    else colors.push([vertex]);
    if (colors.length >= ROUND_SIZE) break;
    bounds[index] = colors.length;
  }
  return bounds;
}

/** Primeiro grupo de 5 compatíveis; sem ele, o maior que existir (o `have` de `too-few`). */
function bestGroup(
  active: readonly number[],
  compatible: ReadonlyArray<ReadonlySet<number>>,
): number[] {
  let best: number[] = [];
  const search = (chosen: number[], candidates: readonly number[]) => {
    if (best.length === ROUND_SIZE) return;
    const bounds = colorBounds(candidates, compatible);
    for (let index = 0; index < candidates.length; index++) {
      if (best.length === ROUND_SIZE) return;
      if (chosen.length + Math.min(candidates.length - index, bounds[index]!) <= best.length)
        return;
      const vertex = candidates[index]!;
      const next: number[] = [];
      for (let nextIndex = index + 1; nextIndex < candidates.length; nextIndex++) {
        const other = candidates[nextIndex]!;
        if (compatible[vertex]!.has(other)) next.push(other);
      }
      const nextChosen = [...chosen, vertex];
      if (nextChosen.length > best.length) best = nextChosen;
      if (nextChosen.length === ROUND_SIZE) return;
      if (next.length > 0) search(nextChosen, next);
    }
  };
  search([], active);
  return best;
}

/**
 * Monta rodadas completas de 5 pares sem repetir target nem tradução, sem sinônimos e sem
 * ligação cruzada que o vocabulário recebido considere certa. Antes de devolver `too-few`, procura o maior
 * grupo compatível. O resultado é estável para a mesma semente.
 */
export function buildRounds(
  words: readonly GameWord[],
  seed: number,
  course: CourseLike = 'en',
): RoundsResult {
  const seen = new Set<string>();
  const unique: GameWord[] = [];
  for (const word of words) {
    if (seen.has(word.id)) continue;
    seen.add(word.id);
    unique.push(word);
  }

  const random = seededRandom(seed);
  const shuffled = shuffle(unique, random).slice(0, MAX_WORDS);
  // As traduções aceitas vêm de todo o vocabulário: a alternativa pode ter ficado fora do sorteio.
  const accepted = acceptedTranslations(unique);
  const { compatible, order } = compatibilityGraph(shuffled, accepted, course);
  let active = [...order];
  const rounds: GameRound[] = [];
  let tooFewHave = 0;

  while (active.length >= ROUND_SIZE) {
    const chosenIndices = bestGroup(active, compatible);
    if (chosenIndices.length < ROUND_SIZE) {
      tooFewHave = chosenIndices.length;
      break;
    }
    const chosenSet = new Set(chosenIndices);
    active = active.filter((index) => !chosenSet.has(index));
    const chosen = chosenIndices.map((index) => shuffled[index]!);
    const pairs: GamePair[] = shuffle(
      chosen.map((word) => ({ id: word.id, target: word.target, pt: word.pt })),
      random,
    );
    const ids = pairs.map((pair) => pair.id);
    rounds.push({ pairs, left: shuffle(ids, random), right: shuffle(ids, random) });
  }

  if (rounds.length === 0) {
    if (tooFewHave === 0) tooFewHave = bestGroup(active, compatible).length;
    return { status: 'too-few', have: tooFewHave, need: ROUND_SIZE };
  }
  return { status: 'ready', rounds };
}
