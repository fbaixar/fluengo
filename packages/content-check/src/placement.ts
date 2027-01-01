// Regras contáveis do banco do teste de nível (docs/CONTEUDO.md).
import type { PlacementBank } from '@fluengo/contracts/placement-bank';
import { learningConfig } from '@fluengo/learning';
import { hasRepeated, isCourseId, plain, type CourseInfo, type Fail } from './shared.ts';

const { maxQuestions, decisive } = learningConfig.placement;
/** Perguntas que uma faixa pode gastar até decidir. */
const perDecision = 2 * decisive - 1;
/** O dobro, para um reteste poder ser todo novo. */
export const minPerBand = 2 * perDecision;
/** A busca binária consulta até log2(faixas + 1) faixas e tem de caber em `maxQuestions`. */
export const maxBands = 2 ** Math.floor(maxQuestions / perDecision) - 1;

const repeated = (values: string[]) =>
  new Set(values.filter((value, i) => values.indexOf(value) !== i));

export function checkPlacement(bank: PlacementBank, course: CourseInfo, fail: Fail) {
  if (bank.course !== course.id) fail(`course: deve ser "${course.id}", como a pasta`);
  if (bank.bands.length > maxBands) {
    fail(
      `bands: no máximo ${maxBands} faixas, para caber em ${maxQuestions} perguntas; junte faixas`,
    );
  }
  for (const level of course.levels) {
    if (!bank.bands.some((band) => band.level === level)) {
      fail(`bands: falta faixa do nível "${level}"`);
    }
  }

  const questions = bank.bands.flatMap((band) => band.questions);
  const unitOf = new Map(course.units.map((unit, i) => [unit.id, i]));
  const lessons = course.units.flatMap((unit, i) =>
    unit.lessonIds.map((id) => ({ id, unit: i, level: unit.level })),
  );
  const starts = bank.bands.map((band) => lessons.findIndex((l) => l.id === band.startLessonId));

  bank.bands.forEach((band, i) => {
    const where = `bands.${i}`;
    const start = lessons[starts[i]!];
    if (!start) {
      fail(`${where}.startLessonId: a lição "${band.startLessonId}" não existe`);
    } else {
      if (start.level !== band.level) {
        fail(`${where}.startLessonId: a lição é do nível "${start.level}", a faixa é de outro`);
      }
      if (i === 0 && starts[i] !== 0) {
        fail(`${where}.startLessonId: comece na primeira lição do curso, "${lessons[0]!.id}"`);
      }
      if (i > 0 && starts[i]! <= starts[i - 1]!) {
        fail(`${where}: fora da ordem de estudo; ordene as faixas da mais fácil à mais difícil`);
      }
    }
    if (band.questions.length < minPerBand) {
      fail(
        `${where}: a faixa precisa de ao menos ${minPerBand} perguntas, há ${band.questions.length}`,
      );
    }

    // A faixa vai da unidade da sua lição inicial até antes da unidade da faixa seguinte.
    const next = lessons[starts[i + 1] ?? -1]?.unit ?? course.units.length;
    const positions: number[] = [];
    for (const question of band.questions) {
      const at = (reason: string) => fail(`pergunta "${question.questionId}": ${reason}`);
      const unit = unitOf.get(question.unitId);
      if (unit === undefined) {
        at(`a unidade "${question.unitId}" não existe; use o id de um unit.json`);
      } else if (course.units[unit]!.level !== band.level) {
        at(`unitId é de outro nível; mova para uma faixa "${course.units[unit]!.level}"`);
      } else if (start && (unit < start.unit || unit > Math.max(start.unit, next - 1))) {
        at(`unitId "${question.unitId}" está fora da faixa; mova a pergunta`);
      }
      if (!isCourseId(question.questionId, course.id)) {
        at(`questionId: comece com "${course.id}-"`);
      }
      const ids = question.options.map((o) => o.id);
      if (ids.length < 3 || ids.length > 4) at(`use 3 a 4 opções, há ${ids.length}`);
      // Ids neutros: o id de uma opção vai ao cliente e não pode indicar a certa.
      if (ids.some((id, n) => id !== 'abcd'[n]))
        at('os ids das opções são a, b, c, d, nesta ordem');
      if (hasRepeated(question.options.map((o) => plain(o.text)))) {
        at('options: texto repetido');
      }
      if (
        question.options.some((o) =>
          (course.from === 'pt-BR'
            ? ['não sei', 'nao sei']
            : course.from === 'es-CO'
              ? ['no sé', 'no se']
              : ['i don t know', 'i dont know', 'i do not know']
          ).includes(plain(o.text)),
        )
      ) {
        at('options: tire o "não sei", a tela já mostra essa escolha separada');
      }
      const answer = ids.indexOf(question.answerId);
      if (answer < 0) at(`answerId: "${question.answerId}" não é uma das opções`);
      else positions.push(answer);
    }
    if (positions.length >= 3 && new Set(positions).size === 1) {
      fail(`${where}: varie a posição da resposta correta`);
    }
  });

  for (const id of repeated(questions.map((q) => q.questionId))) {
    fail(`questionId "${id}" repetido; cada pergunta tem o seu`);
  }
  for (const prompt of repeated(questions.map((q) => plain(q.prompt)))) {
    fail(`prompt repetido ("${prompt}"); escreva uma variante diferente`);
  }
  for (const unit of course.units) {
    if (!questions.some((q) => q.unitId === unit.id)) {
      fail(`a unidade "${unit.id}" não tem pergunta; inclua uma na faixa dela`);
    }
  }
}
