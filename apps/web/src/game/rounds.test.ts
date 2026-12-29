import { describe, expect, it } from 'vitest';
import {
  buildRounds,
  MAX_WORDS,
  ROUND_SIZE,
  shuffle,
  seededRandom,
  translationKey,
  type GameRound,
  type GameWord,
} from './rounds.ts';
import { SYNONYM_GROUPS } from './synonyms.ts';

const word = (id: string, target: string, pt: string): GameWord => ({ id, target, pt });

const alternatives = (value: string): string[] => {
  const cleaned = value.replace(/\([^)]*\)/g, ' ');
  const parts = cleaned
    .split(/[,/;|]+|\s+ou\s+/i)
    .map(translationKey)
    .filter(Boolean);
  return [...new Set([...parts, translationKey(value)].filter(Boolean))];
};

const expectUnambiguous = (round: GameRound, vocabulary: readonly GameWord[]) => {
  expect(round.pairs).toHaveLength(ROUND_SIZE);
  const targets = round.pairs.map((pair) => translationKey(pair.target));
  const translations = round.pairs.map((pair) => translationKey(pair.pt));
  expect(new Set(targets).size).toBe(ROUND_SIZE);
  expect(new Set(translations).size).toBe(ROUND_SIZE);

  const accepted = new Map<string, Set<string>>();
  for (const item of vocabulary) {
    const key = translationKey(item.target);
    const set = accepted.get(key) ?? new Set<string>();
    for (const alternative of alternatives(item.pt)) set.add(alternative);
    accepted.set(key, set);
  }
  const options = round.pairs.map((pair) => alternatives(pair.pt));
  for (let left = 0; left < round.pairs.length; left++) {
    const allowed = accepted.get(targets[left]!)!;
    expect(options[left]!.some((alternative) => allowed.has(alternative))).toBe(true);
    for (let right = 0; right < round.pairs.length; right++) {
      if (left === right) continue;
      expect(options[right]!.some((alternative) => allowed.has(alternative))).toBe(false);
    }
  }
};

const lessonFiles = import.meta.glob('../../../../content/*/**/lesson-*.json', {
  eager: true,
  import: 'default',
}) as Record<string, { vocabulary?: GameWord[] }>;

const realVocabulary = (course: 'en' | 'es-CO'): GameWord[] =>
  Object.entries(lessonFiles)
    .filter(([path]) => path.includes(`/content/${course}/`))
    .flatMap(([, lesson]) => lesson.vocabulary ?? [])
    .map(({ id, target, pt }) => ({ id, target, pt }));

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
        const targets = round.pairs.map((pair) => translationKey(pair.target));
        expect(new Set(keys).size).toBe(keys.length);
        expect(new Set(targets).size).toBe(targets.length);
      }
    }
  });

  it('separa palavras com o mesmo target e traduções diferentes', () => {
    const words = [
      word('read-verb', 'read', 'ler'),
      word('read-past', 'read', 'lido'),
      word('hello', 'hello', 'olá'),
      word('hi', 'hi', 'olá'),
      word('bye', 'bye', 'tchau'),
      word('thanks', 'thanks', 'obrigado'),
      word('water', 'water', 'água'),
      word('coffee', 'coffee', 'café'),
      word('bread', 'bread', 'pão'),
      word('house', 'house', 'casa'),
    ];
    for (let seed = 0; seed < 20; seed++) {
      const result = buildRounds(words, seed);
      expect(result.status).toBe('ready');
      if (result.status !== 'ready') continue;
      expect(result.rounds).toHaveLength(2);
      for (const round of result.rounds) {
        expect(round.pairs).toHaveLength(ROUND_SIZE);
        const targets = round.pairs.map((pair) => translationKey(pair.target));
        const translations = round.pairs.map((pair) => translationKey(pair.pt));
        expect(new Set(targets).size).toBe(targets.length);
        expect(new Set(translations).size).toBe(translations.length);
      }
      const used = result.rounds.flatMap((round) => round.pairs.map((pair) => pair.id));
      expect(new Set(used).size).toBe(10);
      const firstRead = result.rounds.findIndex((round) =>
        round.pairs.some((pair) => pair.id === 'read-verb'),
      );
      const secondRead = result.rounds.findIndex((round) =>
        round.pairs.some((pair) => pair.id === 'read-past'),
      );
      expect(firstRead).not.toBe(secondRead);
    }
  });

  it('não cai em few por causa de target repetido', () => {
    const words = [
      word('read-verb', 'read', 'ler'),
      word('read-past', 'read', 'lido'),
      word('bye', 'bye', 'tchau'),
      word('thanks', 'thanks', 'obrigado'),
      word('water', 'water', 'água'),
    ];
    expect(buildRounds(words, 1)).toEqual({ status: 'too-few', have: 4, need: ROUND_SIZE });
  });

  describe.each(['en', 'es-CO'] as const)('vocabulário real de %s', (course) => {
    it('monta rodadas sem repetir target nem tradução', () => {
      const words = realVocabulary(course);
      expect(words.length).toBeGreaterThanOrEqual(ROUND_SIZE);
      for (const seed of [1, 7, 42]) {
        const result = buildRounds(words, seed);
        expect(result.status).toBe('ready');
        if (result.status !== 'ready') continue;
        expect(result.rounds.length).toBeGreaterThan(0);
        for (const round of result.rounds) expectUnambiguous(round, words);
      }
    });
  });

  it('encontra a combinação máxima quando a escolha gulosa falharia', () => {
    const words = [
      word('a-x', 'A', 'X'),
      word('b-y', 'B', 'Y'),
      word('a-y', 'A', 'Y'),
      word('c-z', 'C', 'Z'),
      word('d-w', 'D', 'W'),
      word('e-v', 'E', 'V'),
      word('f-u', 'F', 'U'),
    ];
    const result = buildRounds(words, 1);

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.rounds).toHaveLength(1);
    const round = result.rounds[0]!;
    expectUnambiguous(round, words);
    const ids = round.pairs.map((pair) => pair.id);
    expect(ids).toEqual(expect.arrayContaining(['c-z', 'd-w', 'e-v', 'f-u']));
    expect(ids.filter((id) => ['a-x', 'b-y', 'a-y'].includes(id))).toHaveLength(1);
    expect(buildRounds(words, 1)).toEqual(result);
  });

  it('não junta thanks e thank you com ligação cruzada na lição 3', () => {
    const entry = Object.entries(lessonFiles).find(([path]) =>
      path.endsWith('/content/en/pre-a1/unit-01/lesson-03.json'),
    );
    expect(entry).toBeTruthy();
    const words = (entry![1].vocabulary ?? []).map(({ id, target, pt }) => ({
      id,
      target,
      pt,
    }));
    const result = buildRounds(words, 1);
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.rounds.length).toBeGreaterThan(0);
    for (const round of result.rounds) {
      expectUnambiguous(round, words);
      const targets = round.pairs.map((pair) => pair.target);
      expect(targets.includes('thank you') && targets.includes('thanks')).toBe(false);
    }
  });

  it('recusa quando o emparelhamento máximo tem menos de 5 pares', () => {
    const words = [
      word('a', 'A', 'X'),
      word('b', 'B', 'Y'),
      word('c', 'C', 'Z'),
      word('d', 'D', 'W'),
      word('e', 'E', 'X'),
      word('f', 'A', 'Y'),
    ];
    expect(buildRounds(words, 1)).toEqual({ status: 'too-few', have: 4, need: ROUND_SIZE });
  });

  // Escrito aqui, e não importado da produção, para o teste não repetir um erro da lista.
  const INTERCHANGEABLE: Record<'en' | 'es-CO', string[][]> = {
    en: [
      ['hi', 'hello'],
      ['bye', 'goodbye'],
      ['goodbye', 'see you'],
      ['thanks', 'thank you'],
      ['big', 'large'],
      ['sorry', 'excuse me'],
      ['I’d like', 'wanted'],
    ],
    'es-CO': [
      ['Hasta luego', 'nos vemos'],
      ['¿Cómo estás?', '¿cómo vas?'],
      ['¿Y tú?', '¿y vos?'],
      ['libra', 'medio kilo'],
      ['falta', 'me falta'],
      ['Hola', '¿Qué más?'],
    ],
  };

  const expectNoSynonyms = (round: GameRound, course: 'en' | 'es-CO', label: string) => {
    const targets = new Set(round.pairs.map((pair) => translationKey(pair.target)));
    for (const group of INTERCHANGEABLE[course]) {
      const found = group.filter((target) => targets.has(translationKey(target)));
      expect(found.length, `${label}: ${found.join(' + ')}`).toBeLessThanOrEqual(1);
    }
  };

  it('não junta hi e hello na lição 1', () => {
    const entry = Object.entries(lessonFiles).find(([path]) =>
      path.endsWith('/content/en/pre-a1/unit-01/lesson-01.json'),
    );
    const result = buildRounds(entry![1].vocabulary!, 5);
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    for (const round of result.rounds) expectNoSynonyms(round, 'en', 'lição 1');
  });

  it.each(['en', 'es-CO'] as const)(
    'não repete grupo de palavras intercambiáveis em nenhuma rodada de %s',
    (course) => {
      const lists = Object.entries(lessonFiles)
        .filter(([path]) => path.includes(`/content/${course}/`))
        .map(([path, lesson]) => [path, lesson.vocabulary ?? []] as const);
      lists.push([`curso ${course}`, realVocabulary(course)]);
      for (const [path, words] of lists) {
        for (let seed = 0; seed < 12; seed++) {
          const result = buildRounds(words, seed, course);
          expect(result.status, `${path} semente ${seed}`).toBe('ready');
          if (result.status !== 'ready') continue;
          for (const round of result.rounds) expectNoSynonyms(round, course, `${path} ${seed}`);
        }
      }
    },
  );

  // A meta é 100 ms; a folga do limite é para máquinas de CI lentas.
  it.each([
    ['quatro traduções', (i: number) => [`t${i}`, `pt${i % 4}`]],
    ['quatro targets', (i: number) => [`t${i % 4}`, `pt${i}`]],
    [
      'no máximo quatro pares apesar de muitos targets e traduções',
      (i: number) => (i % 2 ? [`t${i % 3}`, `pt${i}`] : [`u${i}`, 'pt-comum']),
    ],
  ] as const)('termina depressa sem grupo de cinco: %s', (name, make) => {
    const words = Array.from({ length: 400 }, (_, i) => {
      const [target, pt] = make(i);
      return word(`w${i}`, target!, pt!);
    });
    const started = performance.now();
    const result = buildRounds(words, 1);
    const elapsed = performance.now() - started;
    console.log(`${name}: ${elapsed.toFixed(1)} ms`);
    expect(result).toEqual({ status: 'too-few', have: 4, need: ROUND_SIZE });
    expect(elapsed).toBeLessThan(400);
  });

  it('separa libra e medio kilo na lição da feira em todas as sementes', () => {
    const entry = Object.entries(lessonFiles).find(([path]) =>
      path.endsWith('/content/es-CO/a1/unit-04/lesson-01.json'),
    );
    expect(entry).toBeTruthy();
    const words = (entry![1].vocabulary ?? []).map(({ id, target, pt }) => ({
      id,
      target,
      pt,
    }));
    for (const seed of [4, ...Array.from({ length: 201 }, (_, index) => index)]) {
      const result = buildRounds(words, seed, 'es-CO');
      expect(result.status, `semente ${seed}`).toBe('ready');
      if (result.status !== 'ready') continue;
      expect(result.rounds.length).toBeGreaterThan(0);
      for (const round of result.rounds) {
        expect(round.pairs).toHaveLength(ROUND_SIZE);
        const targets = round.pairs.map((pair) => pair.target);
        expect(targets.includes('libra') && targets.includes('medio kilo')).toBe(false);
      }
    }
  });

  it('todo termo citado em SYNONYM_GROUPS existe no vocabulário real do curso', () => {
    for (const [groupKey, course] of [
      ['en', 'en'],
      ['es', 'es-CO'],
    ] as const) {
      const targets = new Set(realVocabulary(course).map((item) => item.target));
      for (const group of SYNONYM_GROUPS[groupKey]) {
        for (const term of group) {
          expect(targets.has(term), `${course}: ${term}`).toBe(true);
        }
      }
    }
  });

  it('cada lição real com cinco ou mais palavras ainda gera rodada', () => {
    for (const [path, lesson] of Object.entries(lessonFiles)) {
      const words = (lesson.vocabulary ?? []).map(({ id, target, pt }) => ({
        id,
        target,
        pt,
      }));
      if (words.length < ROUND_SIZE) continue;
      const course = path.includes('/content/es-CO/') ? 'es-CO' : 'en';
      for (const seed of [0, 4, 7]) {
        const result = buildRounds(words, seed, course);
        expect(result.status, `${path} semente ${seed}`).toBe('ready');
        if (result.status !== 'ready') continue;
        expect(result.rounds.length).toBeGreaterThan(0);
        for (const round of result.rounds) {
          expect(round.pairs).toHaveLength(ROUND_SIZE);
        }
      }
    }
  });

  it('é rápido com algumas centenas de palavras e mantém as rodadas sem ambiguidade', () => {
    const words = Array.from({ length: 400 }, (_, index) =>
      word(`w${index}`, `target-${index % 240}`, `pt-${index % 230}`),
    );
    const started = performance.now();
    const result = buildRounds(words, 42);
    const elapsed = performance.now() - started;

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.rounds.length).toBeGreaterThan(10);
    for (const round of result.rounds) expectUnambiguous(round, words);
    expect(elapsed).toBeLessThan(1500);
  });

  it('com milhares de palavras, sorteia até o limite e muda a escolha com a semente', () => {
    const words = Array.from({ length: 2500 }, (_, index) =>
      word(`w${index}`, `target-${index}`, `pt-${index}`),
    );
    const idsOf = (seed: number) => {
      const result = buildRounds(words, seed);
      if (result.status !== 'ready') throw new Error('sem rodadas');
      return result.rounds.flatMap((round) => round.pairs.map((pair) => pair.id));
    };
    const first = idsOf(1);
    expect(first).toHaveLength(MAX_WORDS);
    expect(new Set(first).size).toBe(MAX_WORDS);
    expect(idsOf(1)).toEqual(first);
    expect(new Set([...first, ...idsOf(2)]).size).toBeGreaterThan(MAX_WORDS);
  });

  it('respeita a tradução alternativa que ficou fora do sorteio', () => {
    const words = Array.from({ length: 600 }, (_, index) => [
      word(`a${index}`, `target-${index}`, `pt-${index}`),
      word(`b${index}`, `target-${index}`, `pt-${(index + 1) % 600}`),
    ]).flat();
    for (const seed of [1, 7, 42]) {
      const result = buildRounds(words, seed);
      expect(result.status).toBe('ready');
      if (result.status !== 'ready') continue;
      for (const round of result.rounds) expectUnambiguous(round, words);
    }
  });

  it.each(['en', 'es-CO'] as const)('vocabulário inteiro de %s sem ligação cruzada', (course) => {
    const words = realVocabulary(course);
    expect(words.length).toBeGreaterThan(MAX_WORDS);
    for (const seed of [1, 7, 42]) {
      const result = buildRounds(words, seed, course);
      expect(result.status).toBe('ready');
      if (result.status !== 'ready') continue;
      for (const round of result.rounds) expectUnambiguous(round, words);
    }
  });
  it('todas as lições reais ficam sem ligação cruzada em várias sementes', () => {
    const started = performance.now();
    let checked = 0;
    for (const [path, lesson] of Object.entries(lessonFiles)) {
      const words = (lesson.vocabulary ?? []).map(({ id, target, pt }) => ({
        id,
        target,
        pt,
      }));
      expect(words.length, path).toBeGreaterThanOrEqual(ROUND_SIZE);
      for (const seed of [1, 7, 42]) {
        const result = buildRounds(words, seed);
        expect(result.status, `${path} semente ${seed}`).toBe('ready');
        if (result.status !== 'ready') continue;
        for (const round of result.rounds) expectUnambiguous(round, words);
        checked++;
      }
    }
    expect(checked).toBe(Object.keys(lessonFiles).length * 3);
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
