import { courseIdSchema } from '@fluengo/contracts';
import type { Course, Level, Step } from '@fluengo/contracts';

export interface Problem {
  file: string;
  step?: string;
  reason: string;
}
export type Fail = (reason: string, step?: string) => void;

/** O que as lições de um curso oferecem às histórias e ao teste de nível. */
export interface UnitInfo {
  id: string;
  level: Level;
  lessonIds: string[];
  /** Palavras e expressões ensinadas até o fim desta unidade, já normalizadas. */
  taught: ReadonlySet<string>;
}
export interface CourseInfo {
  id: string;
  /** Idioma do aluno (`from` do course.json). */
  from: Course['from'];
  /** Idioma-alvo e voz do curso (`locale` do course.json). */
  locale: Course['locale'];
  /** `levels` do course.json. */
  levels: Level[];
  /** Em ordem de estudo. */
  units: UnitInfo[];
}

/** Estrutura prevista em docs/ATE-A2.md e docs/ATE-C1.md: 4 unidades em Pré-A1, 10 em A1 e 15 nos demais. */
export const maxUnitsPerLevel: Record<Level, number> = {
  'pre-a1': 4,
  a1: 10,
  a2: 15,
  b1: 15,
  b2: 15,
  c1: 15,
};
/** Somente quatro lições por unidade. */
export const maxLessonsPerUnit = 4;

export const two = (n: number) => String(n).padStart(2, '0');
/** Compara texto sem maiúsculas nem pontuação. */
export const plain = (value: string) =>
  value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
export const hasRepeated = (values: string[]) => new Set(values).size !== values.length;

/** `valor` começa com o prefixo do curso sem se confundir com um curso maior (en x en-es). */
export function isCourseId(value: string, courseId: string) {
  if (!value.startsWith(`${courseId}-`)) return false;
  return !courseIdSchema.options.some(
    (other) =>
      other !== courseId && other.startsWith(`${courseId}-`) && value.startsWith(`${other}-`),
  );
}

export function checkStep(step: Step, fail: (reason: string) => void) {
  if ((step.type === 'speak' || step.type === 'listen') && /…|\.{3}/.test(step.target)) {
    fail('target: não use reticências, o áudio e a fala precisam da frase completa');
  }
  switch (step.type) {
    case 'choose':
    case 'listen':
      if (hasRepeated(step.options.map((o) => o.id))) fail('options: id repetido');
      if (hasRepeated(step.options.map((o) => plain(o.text)))) fail('options: texto repetido');
      if (!step.options.some((o) => o.id === step.answerId)) {
        fail(`answerId: "${step.answerId}" não é uma das opções`);
      }
      return;
    case 'order':
      for (const answer of step.answers) {
        const left = [...step.tokens];
        for (const token of answer) {
          const at = left.indexOf(token);
          if (at < 0) {
            fail(`answers: falta o token "${token}" em tokens`);
            break;
          }
          left.splice(at, 1);
        }
        if (answer.join('\n') === step.tokens.join('\n')) {
          fail('tokens: devem vir embaralhados, não na ordem de uma resposta');
        }
      }
      return;
    case 'match':
      for (const side of ['target', 'pt'] as const) {
        if (hasRepeated(step.pairs.map((p) => plain(p[side])))) fail(`pairs: ${side} repetido`);
      }
  }
}
