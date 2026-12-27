// Revisão espaçada: uma agenda por item. Atrasar não custa nada.
import { addDays } from './calendar.ts';
import { compareText } from './compare.ts';
import { learningConfig } from './config.ts';

export interface ReviewCard {
  itemId: string;
  box: number;
  dueOn: string;
  lastReviewedOn: string | null;
}

const { intervals, perDay } = learningConfig.review;

export function newCard(itemId: string, today: string): ReviewCard {
  return { itemId, box: 0, dueOn: addDays(today, intervals[0]), lastReviewedOn: null };
}

/** Uma resposta por dia vale; repetidas ou de um dia anterior ao último não mudam a agenda. */
export function reviewCard(card: ReviewCard, correct: boolean, today: string): ReviewCard {
  if (card.lastReviewedOn !== null && today <= card.lastReviewedOn) return card;
  const box = correct ? Math.min(card.box + 1, intervals.length - 1) : 0;
  return { ...card, box, dueOn: addDays(today, intervals[box]!), lastReviewedOn: today };
}

const oldestFirst = (a: ReviewCard, b: ReviewCard) =>
  compareText(a.dueOn, b.dueOn) || compareText(a.itemId, b.itemId);

/**
 * Única fila: o vencido há mais tempo primeiro. O que não couber fica como está, sem mudar
 * `dueOn`, e por isso passa à frente do que vencer depois.
 */
export function dailyQueue(
  cards: readonly ReviewCard[],
  today: string,
  doneToday = 0,
): ReviewCard[] {
  return cards
    .filter((card) => card.dueOn <= today)
    .sort(oldestFirst)
    .slice(0, Math.max(0, perDay - doneToday));
}
