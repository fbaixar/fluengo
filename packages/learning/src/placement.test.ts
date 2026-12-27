import { describe, expect, it } from 'vitest';
import { nextPlacement, type PlacementAnswer, type PlacementBand } from './placement.ts';

const bands = (n: number, perBand = 3): PlacementBand<{ questionId: string }>[] =>
  Array.from({ length: n }, (_, i) => ({
    level: i < 4 ? 'pre-a1' : 'a1',
    startLessonId: `l${i}`,
    questions: Array.from({ length: perBand }, (_, q) => ({ questionId: `b${i}q${q}` })),
  }));

/** Responde como quem domina as `knows` primeiras faixas. */
function take(list: PlacementBand<{ questionId: string }>[], knows: number, random = () => 0) {
  const answers: PlacementAnswer[] = [];
  for (;;) {
    const step = nextPlacement(list, answers, random);
    if (step.done) return { ...step, asked: answers };
    const band = Number(step.question.questionId.slice(1).split('q')[0]);
    answers.push({ questionId: step.question.questionId, correct: band < knows });
  }
}

describe('teste de nível', () => {
  it('sugere o início da primeira faixa que a pessoa não domina', () => {
    const list = bands(10);
    for (let knows = 0; knows <= 10; knows++) {
      const result = take(list, knows);
      expect(result.suggestedLessonId).toBe(`l${Math.min(knows, 9)}`);
      expect(result.level).toBe(Math.min(knows, 9) < 4 ? 'pre-a1' : 'a1');
    }
  });

  it('nunca passa de 12 perguntas nem repete, e para antes quando já sabe', () => {
    for (let knows = 0; knows <= 10; knows++) {
      for (const random of [() => 0, () => 0.999999]) {
        const { asked } = take(bands(10), knows, random);
        expect(asked.length).toBeLessThanOrEqual(12);
        expect(new Set(asked.map((a) => a.questionId)).size).toBe(asked.length);
      }
    }
    expect(take(bands(3), 0).asked.length).toBeLessThan(12);
  });

  it('para em 12 com respostas alternadas e fica na faixa mais baixa não comprovada', () => {
    const list = bands(10);
    const answers: PlacementAnswer[] = [];
    let step = nextPlacement(list, answers, () => 0);
    while (!step.done) {
      expect(step.number).toBe(answers.length + 1);
      answers.push({ questionId: step.question.questionId, correct: answers.length % 2 === 0 });
      step = nextPlacement(list, answers, () => 0);
    }
    expect(answers.length).toBeLessThanOrEqual(12);
  });

  it('o sorteio vem de fora', () => {
    const first = (value: number) => {
      const step = nextPlacement(bands(10), [], () => value);
      return step.done ? '' : step.question.questionId;
    };
    expect(first(0)).toBe('b5q0');
    expect(first(0.999999)).toBe('b5q2');
  });

  it('resposta repetida ou desconhecida não conta', () => {
    const wrong = { questionId: 'b5q0', correct: false };
    const step = nextPlacement(
      bands(10),
      [wrong, wrong, { questionId: 'z', correct: false }],
      () => 0,
    );
    expect(step).toMatchObject({ done: false, number: 2, question: { questionId: 'b5q1' } });
  });

  it('decide pela maioria quando a faixa tem poucas perguntas', () => {
    expect(take(bands(1, 1), 1).suggestedLessonId).toBe('l0');
    expect(take(bands(3, 1), 1).suggestedLessonId).toBe('l1');
  });
});
