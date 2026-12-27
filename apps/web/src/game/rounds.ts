// Rodadas do jogo de ligar pares. Tudo puro para testar com semente fixa.
import type { Vocabulary } from '@fluengo/contracts';

export type GameWord = Pick<Vocabulary, 'id' | 'target' | 'pt'>;

export const ROUND_SIZE = 5;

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

/**
 * Monta rodadas completas de 5 pares. Palavras com a mesma tradução normalizada nunca
 * ficam na mesma rodada. Se não houver 5 traduções diferentes, devolve `too-few`.
 */
export function buildRounds(words: readonly GameWord[], seed: number): RoundsResult {
  const seen = new Set<string>();
  const unique: GameWord[] = [];
  for (const word of words) {
    if (seen.has(word.id)) continue;
    seen.add(word.id);
    unique.push(word);
  }

  const random = seededRandom(seed);
  const shuffled = shuffle(unique, random);

  const groups = new Map<string, GameWord[]>();
  for (const word of shuffled) {
    const key = translationKey(word.pt);
    const list = groups.get(key);
    if (list) list.push(word);
    else groups.set(key, [word]);
  }
  const keys = shuffle([...groups.keys()], random);
  const groupList = keys.map((key) => groups.get(key)!);

  const maxRounds = Math.floor(shuffled.length / ROUND_SIZE);
  let roundCount = 0;
  for (let candidate = maxRounds; candidate >= 1; candidate--) {
    let capacity = 0;
    for (const list of groupList) capacity += Math.min(list.length, candidate);
    if (capacity >= candidate * ROUND_SIZE) {
      roundCount = candidate;
      break;
    }
  }

  if (roundCount === 0) {
    return { status: 'too-few', have: groupList.length, need: ROUND_SIZE };
  }

  // Cada grupo pode contribuir no máximo uma vez por rodada. Sobra além de 5 por rodada sai.
  const take = groupList.map((list) => Math.min(list.length, roundCount));
  let excess = take.reduce((sum, count) => sum + count, 0) - roundCount * ROUND_SIZE;
  while (excess > 0) {
    let largest = -1;
    for (let index = 0; index < take.length; index++) {
      const count = take[index]!;
      if (count > 0 && (largest === -1 || count > take[largest]!)) largest = index;
    }
    if (largest === -1) break;
    take[largest] = take[largest]! - 1;
    excess -= 1;
  }

  const used = groupList.map(() => 0);
  const rounds: GameRound[] = [];
  for (let round = 0; round < roundCount; round++) {
    const chosen = groupList
      .map((_, index) => index)
      .filter((index) => take[index]! > 0)
      .sort((a, b) => take[b]! - take[a]! || a - b)
      .slice(0, ROUND_SIZE);

    const pairs: GamePair[] = chosen.map((index) => {
      const word = groupList[index]![used[index]!]!;
      used[index] = used[index]! + 1;
      take[index] = take[index]! - 1;
      return { id: word.id, target: word.target, pt: word.pt };
    });

    const ordered = shuffle(pairs, random);
    const ids = ordered.map((pair) => pair.id);
    rounds.push({ pairs: ordered, left: shuffle(ids, random), right: shuffle(ids, random) });
  }

  return { status: 'ready', rounds };
}
