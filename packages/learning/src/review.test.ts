import { describe, expect, it } from 'vitest';
import { dailyQueue, newCard, reviewCard, type ReviewCard } from './review.ts';
import { addDays } from './calendar.ts';

const due = (n: number, dueOn: string): ReviewCard[] =>
  Array.from({ length: n }, (_, i) => ({
    itemId: `i${String(i).padStart(3, '0')}`,
    box: 2,
    dueOn,
    lastReviewedOn: null,
  }));

describe('revisão espaçada', () => {
  it('item novo vence no dia seguinte, virando o ano', () => {
    expect(newCard('a', '2026-12-31')).toEqual({
      itemId: 'a',
      box: 0,
      dueOn: '2027-01-01',
      lastReviewedOn: null,
    });
  });

  it('acertos espaçam cada vez mais até o teto', () => {
    let card = newCard('a', '2026-01-01');
    const intervals: number[] = [];
    for (let i = 0; i < 8; i++) {
      const today = card.dueOn;
      card = reviewCard(card, true, today);
      intervals.push((Date.parse(card.dueOn) - Date.parse(today)) / 86_400_000);
    }
    expect(intervals).toEqual([2, 4, 7, 15, 30, 60, 60, 60]);
  });

  it('erro volta ao começo', () => {
    const card = reviewCard(due(1, '2026-01-10')[0]!, false, '2026-01-10');
    expect(card).toMatchObject({ box: 0, dueOn: '2026-01-11' });
  });

  it('atraso não é punido', () => {
    const late = reviewCard(due(1, '2026-01-10')[0]!, true, '2026-03-01');
    expect(late).toMatchObject({ box: 3, dueOn: '2026-03-08' });
  });

  it('resposta repetida no mesmo dia ou atrasada na fila não muda a agenda', () => {
    const once = reviewCard(due(1, '2026-01-10')[0]!, true, '2026-01-10');
    expect(reviewCard(once, true, '2026-01-10')).toEqual(once);
    expect(reviewCard(once, false, '2026-01-09')).toEqual(once);
  });

  it('fila do dia tem no máximo 20, os mais antigos primeiro', () => {
    const cards = [...due(25, '2026-01-10'), { ...due(1, '2026-01-01')[0]!, itemId: 'velho' }];
    const queue = dailyQueue(cards, '2026-01-10');
    expect(queue).toHaveLength(20);
    expect(queue[0]!.itemId).toBe('velho');
    expect(dailyQueue(cards, '2026-01-10', 15)).toHaveLength(5);
    expect(dailyQueue(cards, '2026-01-10', 30)).toHaveLength(0);
    expect(dailyQueue(cards, '2025-12-31')).toHaveLength(0);
  });

  it('empate não depende do idioma do aparelho', () => {
    const cards = ['a', 'B'].map((itemId) => ({ ...due(1, '2026-01-10')[0]!, itemId }));
    expect(dailyQueue(cards, '2026-01-10').map((c) => c.itemId)).toEqual(['B', 'a']);
  });
});

/**
 * 180 dias. A espera é contada do vencimento original, guardado aqui fora, para que nada que
 * reescreva `dueOn` esconda um item deixado para trás.
 */
function simulate(
  initial: number,
  newPerDay: number,
  correct: (day: number, i: number) => boolean,
) {
  let cards = due(initial, '2026-01-01');
  let today = '2026-01-01';
  let longestWait = 0;
  let overtaken = 0;
  const since = new Map<string, string>();
  const waited = (from: string) => (Date.parse(today) - Date.parse(from)) / 86_400_000;
  for (let day = 0; day < 180; day++) {
    for (let n = 0; n < newPerDay; n++) cards.push(newCard(`n${day}-${n}`, today));
    for (const c of cards)
      if (c.dueOn <= today && !since.has(c.itemId)) since.set(c.itemId, c.dueOn);
    const chosen = new Set(dailyQueue(cards, today).map((c) => c.itemId));
    const newest =
      [...chosen]
        .map((id) => since.get(id)!)
        .sort()
        .at(-1) ?? '';
    // Ninguém que ficou de fora venceu antes de alguém que entrou.
    for (const [id, from] of since) if (!chosen.has(id) && from < newest) overtaken += 1;
    for (const id of chosen) {
      longestWait = Math.max(longestWait, waited(since.get(id)!));
      since.delete(id);
    }
    cards = cards.map((c, i) => (chosen.has(c.itemId) ? reviewCard(c, correct(day, i), today) : c));
    today = addDays(today, 1);
  }
  const stuck = [...since.values()].filter((from) => waited(from) > 30).length;
  return { total: cards.length, longestWait, overtaken, stuck };
}
describe('180 dias de revisão', () => {
  const alwaysWrong = () => false;
  const mostlyRight = (day: number, i: number) => (day * 7 + i * 13) % 100 >= 15;

  it('com carga dentro do limite, nada vencido espera', () => {
    expect(simulate(20, 0, alwaysWrong)).toMatchObject({ longestWait: 0, stuck: 0 });
  });

  it('errando sempre acima do limite, todos voltam logo', () => {
    const result = simulate(30, 0, alwaysWrong);
    expect(result).toMatchObject({ overtaken: 0, stuck: 0 });
    expect(result.longestWait).toBeLessThanOrEqual(1);
  });

  it.each([
    ['errando sempre', alwaysWrong],
    ['com 85% de acerto', mostlyRight],
  ])('com 3 palavras novas por dia, %s, ninguém é passado para trás', (_label, correct) => {
    const result = simulate(0, 3, correct);
    expect(result.total).toBe(540);
    expect(result).toMatchObject({ overtaken: 0, stuck: 0 });
    // No pior caso, a fila inteira passa em 540 / 20 = 27 dias.
    expect(result.longestWait).toBeLessThanOrEqual(27);
  });
});
