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

interface WordEdge {
  word: GameWord;
  targetKey: string;
  ptKey: string;
  order: number;
}

/**
 * Maior emparelhamento entre targets e traduções, limitado a 5 pares. Cada palavra é uma
 * aresta target→tradução; um emparelhamento garante que nenhum target ou tradução se repete
 * na rodada (sem dois pares igualmente certos). Se não chegar a 5, o resultado é máximo.
 */
function bestMatching(words: readonly GameWord[]): GameWord[] {
  const edges: WordEdge[] = words.map((word, order) => ({
    word,
    targetKey: translationKey(word.target),
    ptKey: translationKey(word.pt),
    order,
  }));
  if (edges.length === 0) return [];

  const targetCounts = new Map<string, number>();
  const ptCounts = new Map<string, number>();
  for (const edge of edges) {
    targetCounts.set(edge.targetKey, (targetCounts.get(edge.targetKey) ?? 0) + 1);
    ptCounts.set(edge.ptKey, (ptCounts.get(edge.ptKey) ?? 0) + 1);
  }

  const byTarget = new Map<string, WordEdge[]>();
  for (const edge of edges) {
    const list = byTarget.get(edge.targetKey);
    if (list) list.push(edge);
    else byTarget.set(edge.targetKey, [edge]);
  }
  for (const list of byTarget.values()) {
    list.sort(
      (a, b) =>
        ptCounts.get(b.ptKey)! - ptCounts.get(a.ptKey)! ||
        targetCounts.get(b.targetKey)! - targetCounts.get(a.targetKey)! ||
        a.order - b.order,
    );
  }

  const priority = (targetKey: string) =>
    targetCounts.get(targetKey)! + ptCounts.get(byTarget.get(targetKey)![0]!.ptKey)!;
  const targets = [...byTarget.keys()].sort(
    (a, b) => priority(b) - priority(a) || byTarget.get(a)![0]!.order - byTarget.get(b)![0]!.order,
  );

  const matchedPt = new Map<string, WordEdge>();
  const tryMatch = (targetKey: string, visited: Set<string>): boolean => {
    for (const edge of byTarget.get(targetKey)!) {
      if (visited.has(edge.ptKey)) continue;
      visited.add(edge.ptKey);
      const current = matchedPt.get(edge.ptKey);
      if (!current || tryMatch(current.targetKey, visited)) {
        matchedPt.set(edge.ptKey, edge);
        return true;
      }
    }
    return false;
  };

  let matched = 0;
  for (const targetKey of targets) {
    if (!tryMatch(targetKey, new Set())) continue;
    matched++;
    if (matched === ROUND_SIZE) break;
  }
  return [...matchedPt.values()].map((edge) => edge.word);
}

/**
 * Monta rodadas completas de 5 pares. Numa mesma rodada não repetem nem o target nem a
 * tradução normalizados: cada rodada é um emparelhamento de tamanho 5. Antes de devolver
 * `too-few`, verifica o emparelhamento máximo. O resultado é estável para a mesma semente.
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
  const remaining = shuffle(unique, random);
  const rounds: GameRound[] = [];

  while (remaining.length >= ROUND_SIZE) {
    const chosen = bestMatching(remaining);
    if (chosen.length < ROUND_SIZE) break;
    const chosenIds = new Set(chosen.map((word) => word.id));
    for (let index = remaining.length - 1; index >= 0; index--) {
      if (chosenIds.has(remaining[index]!.id)) remaining.splice(index, 1);
    }
    const pairs: GamePair[] = shuffle(
      chosen.map((word) => ({ id: word.id, target: word.target, pt: word.pt })),
      random,
    );
    const ids = pairs.map((pair) => pair.id);
    rounds.push({ pairs, left: shuffle(ids, random), right: shuffle(ids, random) });
  }

  if (rounds.length === 0) {
    return { status: 'too-few', have: bestMatching(unique).length, need: ROUND_SIZE };
  }
  return { status: 'ready', rounds };
}
