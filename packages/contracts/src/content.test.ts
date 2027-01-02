import { describe, expect, it } from 'vitest';
import { sampleSteps } from './fixtures.ts';
import {
  courseIdSchema,
  courseSchema,
  learnerLocaleSchema,
  lessonSchema,
  levelSchema,
  stepSchema,
  unitSchema,
} from './index.ts';

const lesson = {
  id: 'en-pre-a1-u01-l01',
  unitId: 'en-pre-a1-u01',
  order: 1,
  title: 'Oi e tchau',
  goal: 'Cumprimentar e se despedir.',
  minutes: 4,
  review: 'draft',
  vocabulary: [
    { id: 'en-hello', target: 'hello', pt: 'olá', example: 'Hello!', examplePt: 'Olá!' },
  ],
  steps: [],
};

describe('contratos de conteúdo', () => {
  it('aceita os exemplos do documento', () => {
    const course = {
      id: 'en',
      title: 'Inglês',
      from: 'pt-BR',
      locale: 'en-US',
      levels: ['pre-a1', 'a1'],
    };
    const unit = {
      id: 'en-pre-a1-u01',
      course: 'en',
      level: 'pre-a1',
      order: 1,
      title: 'Primeiras conversas',
      goal: 'Cumprimentar e se apresentar.',
      lessons: ['en-pre-a1-u01-l01'],
    };
    expect(courseSchema.parse(course)).toEqual(course);
    expect(unitSchema.parse(unit)).toEqual(unit);
    expect(lessonSchema.parse(lesson)).toEqual(lesson);
  });

  it.each(Object.entries(sampleSteps))('aceita o passo %s', (_name, step) => {
    expect(stepSchema.parse(step)).toEqual(step);
  });

  it.each(Object.entries(sampleSteps))('rejeita campo extra no passo %s', (_name, step) => {
    expect(stepSchema.safeParse({ ...step, extra: 1 }).success).toBe(false);
  });

  it('rejeita campo extra aninhado', () => {
    const vocabulary = [{ ...lesson.vocabulary[0], extra: 1 }];
    expect(lessonSchema.safeParse({ ...lesson, vocabulary }).success).toBe(false);
  });

  it('rejeita dica em passo que não é exercício', () => {
    expect(stepSchema.safeParse({ ...sampleSteps.teach, hint: 'x' }).success).toBe(false);
  });

  const course = {
    id: 'en',
    title: 'Curso',
    from: 'pt-BR',
    locale: 'en-US',
    levels: ['pre-a1', 'a1'],
  };
  const courses = [
    ['en', 'pt-BR', 'en-US'],
    ['es-CO', 'pt-BR', 'es-CO'],
    ['en-es', 'es-CO', 'en-US'],
    ['pt-BR', 'es-CO', 'pt-BR'],
    ['es-en', 'en-US', 'es-CO'],
    ['pt-en', 'en-US', 'pt-BR'],
    ['it', 'pt-BR', 'it-IT'],
    ['it-es', 'es-CO', 'it-IT'],
    ['en-it', 'it-IT', 'en-US'],
    ['es-it', 'it-IT', 'es-CO'],
    ['pt-it', 'it-IT', 'pt-BR'],
    ['it-en', 'en-US', 'it-IT'],
  ] as const;
  it('define os doze ids e os quatro idiomas do aluno', () => {
    expect(courseIdSchema.options).toEqual([
      'en',
      'es-CO',
      'en-es',
      'pt-BR',
      'es-en',
      'pt-en',
      'it',
      'it-es',
      'it-en',
      'en-it',
      'es-it',
      'pt-it',
    ]);
    expect(learnerLocaleSchema.options).toEqual(['pt-BR', 'es-CO', 'en-US', 'it-IT']);
  });

  it('define os níveis até C1 sem avançar para C2', () => {
    expect(levelSchema.options).toEqual(['pre-a1', 'a1', 'a2', 'b1', 'b2', 'c1']);
    expect(levelSchema.safeParse('c1').success).toBe(true);
    expect(levelSchema.safeParse('c2').success).toBe(false);
  });

  it('aceita curso, unidade e lição de A2 sem mudar os atuais', () => {
    const full = { ...course, levels: ['pre-a1', 'a1', 'a2'] };
    expect(courseSchema.parse(full)).toEqual(full);
    const unit = {
      id: 'en-a2-u15',
      course: 'en',
      level: 'a2',
      order: 15,
      title: 'Missão final',
      goal: 'Reorganizar uma viagem.',
      lessons: ['en-a2-u15-l04'],
    };
    expect(unitSchema.parse(unit)).toEqual(unit);
    const a2Lesson = { ...lesson, id: 'en-a2-u15-l04', unitId: 'en-a2-u15', order: 4 };
    expect(lessonSchema.parse(a2Lesson)).toEqual(a2Lesson);
    expect(unitSchema.safeParse({ ...unit, level: 'c2' }).success).toBe(false);
  });

  it.each(courses)('aceita o curso %s: de %s, voz %s', (id, from, locale) => {
    const value = { ...course, id, from, locale, levels: ['a1'] as const };
    expect(courseSchema.parse(value)).toEqual(value);
  });

  it.each([
    ['inglês com voz colombiana', { locale: 'es-CO' }],
    ['espanhol com voz americana', { id: 'es-CO' }],
    ['espanhol para quem fala espanhol', { id: 'es-CO', from: 'es-CO' }],
    ['inglês para espanhol com from errado', { id: 'en-es', from: 'pt-BR' }],
    ['inglês para espanhol com voz portuguesa', { id: 'en-es', locale: 'pt-BR' }],
    ['português com voz espanhola', { id: 'pt-BR', locale: 'es-CO' }],
    ['português para quem fala português', { id: 'pt-BR', from: 'pt-BR' }],
    ['inglês sem from', { from: undefined }],
    ['from desconhecido', { from: 'en-US' }],
    ['nível repetido', { levels: ['a1', 'pre-a1', 'a1'] }],
    ['níveis invertidos', { levels: ['a1', 'pre-a1'] }],
    ['A2 antes de A1', { levels: ['pre-a1', 'a2', 'a1'] }],
    ['A2 repetido', { levels: ['a1', 'a2', 'a2'] }],
    ['C2 no curso', { levels: ['pre-a1', 'a1', 'a2', 'c2'] }],
  ])('rejeita curso com %s', (_name, change) => {
    expect(courseSchema.safeParse({ ...course, ...change }).success).toBe(false);
  });

  it('aceita o curso de espanhol e um único nível', () => {
    const spanish = { ...course, id: 'es-CO', locale: 'es-CO', levels: ['a1'] };
    expect(courseSchema.parse(spanish)).toEqual(spanish);
  });

  it('limita o texto de tip e a quantidade de pares', () => {
    expect(stepSchema.safeParse({ ...sampleSteps.tip, body: 'x'.repeat(281) }).success).toBe(false);
    const pairs = sampleSteps.match.pairs.slice(0, 2);
    expect(stepSchema.safeParse({ ...sampleSteps.match, pairs }).success).toBe(false);
  });
});
