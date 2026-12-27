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

function compatibleCount(words: readonly GameWord[]): number {
  const targets = new Set<string>();
  const translations = new Set<string>();
  let count = 0;
  for (const word of words) {
    const targetKey = translationKey(word.target);
    const ptKey = translationKey(word.pt);
    if (targets.has(targetKey) || translations.has(ptKey)) continue;
    targets.add(targetKey);
    translations.add(ptKey);
    count++;
  }
  return count;
}

function attemptRounds(words: readonly GameWord[], roundCount: number): GameWord[][] | null {
  const rounds: GameWord[][] = Array.from({ length: roundCount }, () => []);
  const targets = Array.from({ length: roundCount }, () => new Set<string>());
  const translations = Array.from({ length: roundCount }, () => new Set<string>());

  for (const word of words) {
    const targetKey = translationKey(word.target);
    const ptKey = translationKey(word.pt);
    let best = -1;
    for (let index = 0; index < roundCount; index++) {
      if (rounds[index]!.length >= ROUND_SIZE) continue;
      if (targets[index]!.has(targetKey) || translations[index]!.has(ptKey)) continue;
      if (best === -1 || rounds[index]!.length < rounds[best]!.length) best = index;
    }
    if (best === -1) continue;
    rounds[best]!.push(word);
    targets[best]!.add(targetKey);
    translations[best]!.add(ptKey);
  }

  return rounds.every((round) => round.length === ROUND_SIZE) ? rounds : null;
}

/**
 * Monta rodadas completas de 5 pares. Numa mesma rodada não repetem nem o target nem a
 * tradução normalizados. Tenta o maior número de rodadas possível, distribuindo as
 * palavras de forma equilibrada entre elas. Se não houver 5 palavras compatíveis,
 * devolve `too-few`.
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
  const targetFrequency = new Map<string, number>();
  const ptFrequency = new Map<string, number>();
  for (const word of shuffled) {
    const targetKey = translationKey(word.target);
    const ptKey = translationKey(word.pt);
    targetFrequency.set(targetKey, (targetFrequency.get(targetKey) ?? 0) + 1);
    ptFrequency.set(ptKey, (ptFrequency.get(ptKey) ?? 0) + 1);
  }
  // Palavras com chaves repetidas vêm primeiro para não sobrarem no fim sem rodada compatível.
  const degree = (word: GameWord) =>
    targetFrequency.get(translationKey(word.target))! + ptFrequency.get(translationKey(word.pt))!;
  const ordered = [...shuffled].sort((a, b) => degree(b) - degree(a));

  let layout: GameWord[][] | null = null;
  for (let count = Math.floor(ordered.length / ROUND_SIZE); count >= 1; count--) {
    layout = attemptRounds(ordered, count);
    if (layout) break;
  }
  if (!layout) {
    return { status: 'too-few', have: compatibleCount(unique), need: ROUND_SIZE };
  }

  const rounds: GameRound[] = layout.map((chosen) => {
    const pairs: GamePair[] = shuffle(
      chosen.map((word) => ({ id: word.id, target: word.target, pt: word.pt })),
      random,
    );
    const ids = pairs.map((pair) => pair.id);
    return { pairs, left: shuffle(ids, random), right: shuffle(ids, random) };
  });
  return { status: 'ready', rounds };
}
