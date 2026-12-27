// Os bancos publicados funcionam com as regras de packages/learning.
import { readFileSync } from 'node:fs';
import { placementQuestionSchema } from '@fluengo/contracts';
import {
  isPlacementCorrect,
  placementBankSchema,
  toPlacementQuestion,
} from '@fluengo/contracts/placement-bank';
import { nextPlacement, type PlacementAnswer } from '@fluengo/learning';
import { describe, expect, it } from 'vitest';

describe.each(['en', 'es-CO'])('teste de nível de %s', (course) => {
  const file = new URL(`../../../content/${course}/placement.json`, import.meta.url);
  const { bands } = placementBankSchema.parse(JSON.parse(readFileSync(file, 'utf8')));

  it('quem só responde "não sei" começa na primeira faixa', () => {
    const answers: PlacementAnswer[] = [];
    let step = nextPlacement(bands, answers, () => 0);
    while (!step.done) {
      const correct = isPlacementCorrect(step.question, { dontKnow: true });
      answers.push({ questionId: step.question.questionId, correct });
      step = nextPlacement(bands, answers, () => 0);
    }
    expect(step.suggestedLessonId).toBe(bands[0]!.startLessonId);
  });

  it('leva cada perfil de aluno à primeira faixa que ele não domina', () => {
    for (let knows = 0; knows <= bands.length; knows++) {
      for (const random of [() => 0, () => 0.999999]) {
        const answers: PlacementAnswer[] = [];
        let step = nextPlacement(bands, answers, random);
        while (!step.done) {
          const { questionId } = step.question;
          const band = bands.findIndex((b) => b.questions.some((q) => q.questionId === questionId));
          placementQuestionSchema.parse(toPlacementQuestion(step.question));
          answers.push({ questionId, correct: band < knows });
          step = nextPlacement(bands, answers, random);
        }
        const expected = bands[Math.min(knows, bands.length - 1)]!;
        expect(step.suggestedLessonId).toBe(expected.startLessonId);
        expect(answers.length).toBeLessThanOrEqual(12);
      }
    }
  });
});
