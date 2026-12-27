import { describe, expect, it } from 'vitest';
import { dailyQueue, newCard, reviewCard, spreadOverflow, type ReviewCard } from './review.ts';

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

  it('distribui o excedente nos próximos dias sem passar de 20', () => {
    const cards = [...due(50, '2026-01-10'), ...due(15, '2026-01-11').map(rename)];
    const spread = spreadOverflow(cards, '2026-01-10');
    const perDay = Object.groupBy(spread, (card) => card.dueOn);
    expect(Object.fromEntries(Object.entries(perDay).map(([d, c]) => [d, c!.length]))).toEqual({
      '2026-01-10': 20,
      '2026-01-11': 20,
      '2026-01-12': 20,
      '2026-01-13': 5,
    });
    expect(spread.map((c) => c.box)).toEqual(cards.map((c) => c.box));
    expect(spreadOverflow(spread, '2026-01-10')).toEqual(spread);
  });
});

function rename(card: ReviewCard): ReviewCard {
  return { ...card, itemId: `x${card.itemId}` };
}
