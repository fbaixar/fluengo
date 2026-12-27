// Teste de nível adaptativo: busca binária sobre faixas em ordem de dificuldade.
import type { Level } from '@fluengo/contracts';
import { learningConfig } from './config.ts';

export interface PlacementBand<Q extends { questionId: string }> {
  level: Level;
  /** Onde começar se esta for a primeira faixa não dominada. */
  startLessonId: string;
  questions: readonly Q[];
}
export interface PlacementAnswer {
  questionId: string;
  correct: boolean;
}

/**
 * Recalcula a partir das respostas; `random` (de 0 a 1) escolhe a próxima pergunta, então quem
 * chama guarda a pergunta enviada. `bands` em ordem, da mais fácil à mais difícil.
 */
export function nextPlacement<Q extends { questionId: string }>(
  bands: readonly PlacementBand<Q>[],
  answers: readonly PlacementAnswer[],
  random: () => number,
):
  | { done: false; number: number; question: Q }
  | { done: true; level: Level; suggestedLessonId: string } {
  const { maxQuestions, decisive } = learningConfig.placement;
  const known = new Set(bands.flatMap((band) => band.questions.map((q) => q.questionId)));
  const given = new Map<string, boolean>();
  for (const { questionId, correct } of answers) {
    if (known.has(questionId) && !given.has(questionId)) given.set(questionId, correct);
  }

  let low = 0;
  let high = bands.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const { questions } = bands[middle]!;
    const results = questions.flatMap((q) => given.get(q.questionId) ?? []);
    const right = results.filter(Boolean).length;
    const wrong = results.length - right;
    if (right < decisive && wrong < decisive && given.size < maxQuestions) {
      const open = questions.filter((q) => !given.has(q.questionId));
      const question = open[Math.floor(random() * open.length)];
      if (question) return { done: false, number: given.size + 1, question };
    }
    // Sem decisão: vale a maioria; empate conta como não sabido.
    if (right > wrong) low = middle + 1;
    else high = middle;
  }

  const band = bands[Math.min(low, bands.length - 1)];
  if (!band) throw new Error('O teste de nível precisa de ao menos uma faixa.');
  return { done: true, level: band.level, suggestedLessonId: band.startLessonId };
}
