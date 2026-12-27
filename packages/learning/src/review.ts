// Revisão espaçada: uma agenda por item. Atrasar não custa nada.
import { addDays } from './calendar.ts';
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
  a.dueOn.localeCompare(b.dueOn) || a.itemId.localeCompare(b.itemId);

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

/** Empurra o que passa do limite para os próximos dias com vaga. A caixa não muda. */
export function spreadOverflow(
  cards: readonly ReviewCard[],
  today: string,
  doneToday = 0,
): ReviewCard[] {
  const overflow = cards
    .filter((card) => card.dueOn <= today)
    .sort(oldestFirst)
    .slice(Math.max(0, perDay - doneToday));
  const load = new Map<string, number>();
  for (const { dueOn } of cards) load.set(dueOn, (load.get(dueOn) ?? 0) + 1);
  const moved = new Map<string, string>();
  let day = addDays(today, 1);
  for (const card of overflow) {
    while ((load.get(day) ?? 0) >= perDay) day = addDays(day, 1);
    load.set(day, (load.get(day) ?? 0) + 1);
    moved.set(card.itemId, day);
  }
  return cards.map((card) => ({ ...card, dueOn: moved.get(card.itemId) ?? card.dueOn }));
}
