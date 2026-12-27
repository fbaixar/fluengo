import { describe, expect, it } from 'vitest';
import {
  buildRounds,
  ROUND_SIZE,
  shuffle,
  seededRandom,
  translationKey,
  type GameWord,
} from './rounds.ts';

const word = (id: string, target: string, pt: string): GameWord => ({ id, target, pt });

const TEN_WORDS: GameWord[] = [
  word('w1', 'hello', 'olá'),
  word('w2', 'bye', 'tchau'),
  word('w3', 'thanks', 'obrigado'),
  word('w4', 'water', 'água'),
  word('w5', 'coffee', 'café'),
  word('w6', 'bread', 'pão'),
  word('w7', 'house', 'casa'),
  word('w8', 'book', 'livro'),
  word('w9', 'cat', 'gato'),
  word('w10', 'dog', 'cachorro'),
];

describe('embaralhamento do jogo', () => {
  it('é determinístico com a mesma semente e não altera a entrada', () => {
    const original = [...TEN_WORDS];
    const first = buildRounds(TEN_WORDS, 42);
    const second = buildRounds(TEN_WORDS, 42);
    const other = buildRounds(TEN_WORDS, 43);

    expect(first).toEqual(second);
    expect(first).not.toEqual(other);
    expect(TEN_WORDS).toEqual(original);
    expect(first.status).toBe('ready');
  });

  it('shuffle usa o gerador injetado sem repetir itens', () => {
    const random = seededRandom(7);
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const result = shuffle(values, random);

    expect([...result].sort((a, b) => a - b)).toEqual(values);
    expect(values).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('monta rodadas de 5 pares com as duas colunas embaralhadas', () => {
    const result = buildRounds(TEN_WORDS, 11);

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.rounds).toHaveLength(2);
    for (const round of result.rounds) {
      expect(round.pairs).toHaveLength(ROUND_SIZE);
      const ids = round.pairs.map((pair) => pair.id).sort();
      expect([...round.left].sort()).toEqual(ids);
      expect([...round.right].sort()).toEqual(ids);
      expect(new Set(round.pairs.map((pair) => translationKey(pair.pt))).size).toBe(ROUND_SIZE);
    }
  });

  it('separa palavras com a mesma tradução em rodadas diferentes', () => {
    const words = [
      word('hello', 'hello', 'olá'),
      word('hi', 'hi', 'olá'),
      word('bye', 'bye', 'tchau'),
      word('see-ya', 'see ya', 'tchau'),
      word('thanks', 'thanks', 'obrigado'),
      word('water', 'water', 'água'),
      word('coffee', 'coffee', 'café'),
      word('bread', 'bread', 'pão'),
      word('house', 'house', 'casa'),
      word('book', 'book', 'livro'),
    ];
    const result = buildRounds(words, 5);

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.rounds).toHaveLength(2);
    for (const round of result.rounds) {
      expect(round.pairs).toHaveLength(ROUND_SIZE);
      const translations = round.pairs.map((pair) => translationKey(pair.pt));
      expect(new Set(translations).size).toBe(translations.length);
    }
    const used = result.rounds.flatMap((round) => round.pairs.map((pair) => pair.id));
    expect(new Set(used).size).toBe(10);
    const helloRound = result.rounds.findIndex((round) =>
      round.pairs.some((pair) => pair.id === 'hello'),
    );
    const hiRound = result.rounds.findIndex((round) =>
      round.pairs.some((pair) => pair.id === 'hi'),
    );
    expect(helloRound).not.toBe(hiRound);
  });

  it('explica quando há poucas palavras para uma rodada', () => {
    const result = buildRounds(TEN_WORDS.slice(0, 4), 1);
    expect(result).toEqual({ status: 'too-few', have: 4, need: ROUND_SIZE });
  });

  it('conta traduções diferentes, não só palavras', () => {
    const words = [
      word('hello', 'hello', 'olá'),
      word('hi', 'hi', 'olá'),
      word('bye', 'bye', 'tchau'),
      word('thanks', 'thanks', 'obrigado'),
      word('water', 'water', 'água'),
    ];
    const result = buildRounds(words, 1);
    expect(result).toEqual({ status: 'too-few', have: 4, need: ROUND_SIZE });
  });

  it('mantém as regras em muitas sementes e traduções repetidas', () => {
    const words: GameWord[] = [];
    const translations = ['olá', 'tchau', 'obrigado', 'água', 'café', 'pão', 'casa'];
    translations.forEach((pt, translationIndex) => {
      const copies = translationIndex === 0 ? 4 : translationIndex === 1 ? 3 : 1;
      for (let copy = 0; copy < copies; copy++) {
        words.push(word(`w-${translationIndex}-${copy}`, `target-${translationIndex}-${copy}`, pt));
      }
    });
    for (let seed = 0; seed < 40; seed++) {
      const result = buildRounds(words, seed);
      expect(result.status).toBe('ready');
      if (result.status !== 'ready') continue;
      const allIds = result.rounds.flatMap((round) => round.pairs.map((pair) => pair.id));
      expect(new Set(allIds).size).toBe(allIds.length);
      for (const round of result.rounds) {
        expect(round.pairs).toHaveLength(ROUND_SIZE);
        const keys = round.pairs.map((pair) => translationKey(pair.pt));
        expect(new Set(keys).size).toBe(keys.length);
      }
    }
  });
});
