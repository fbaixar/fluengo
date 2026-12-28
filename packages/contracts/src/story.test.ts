import { describe, expect, it } from 'vitest';
import {
  apiRoutes,
  placementAnswerRequestSchema,
  placementQuestionSchema,
  storiesResponseSchema,
  storyResponseSchema,
  storySchema,
} from './index.ts';
import { isPlacementCorrect, placementBankSchema, toPlacementQuestion } from './placement-bank.ts';

const question = {
  id: 's01',
  type: 'choose',
  prompt: 'Onde está a chave?',
  options: [
    { id: 'a', text: 'Na bolsa' },
    { id: 'b', text: 'Na mesa' },
  ],
  answerId: 'b',
  hint: 'Releia a fala.',
  explain: 'On the table é na mesa.',
};

const story = {
  id: 'en-story-key',
  course: 'en',
  level: 'pre-a1',
  fromUnitId: 'en-pre-a1-u04',
  title: { target: 'The key', pt: 'A chave' },
  summary: 'Nina procura a chave.',
  minutes: 3,
  review: 'draft',
  characters: [{ id: 'nina', name: 'Nina', role: 'Dona da chave' }],
  glossary: [{ target: 'door', pt: 'porta' }],
  scenes: [
    {
      id: 'c01',
      lines: [
        { speaker: 'narration', target: 'Nina is at the door.', pt: 'Nina está na porta.' },
        { speaker: 'nina', target: "Where's my key?", say: 'Where is my key?', pt: 'Cadê?' },
      ],
      question,
    },
  ],
};

describe('história', () => {
  it('aceita o formato completo', () => {
    expect(storySchema.parse(story)).toEqual(story);
  });

  it('aceita história de A2 e recusa B1', () => {
    const a2 = { ...story, id: 'en-story-key-a2', level: 'a2', fromUnitId: 'en-a2-u01' };
    expect(storySchema.parse(a2)).toEqual(a2);
    expect(storySchema.safeParse({ ...a2, level: 'b1' }).success).toBe(false);
  });

  it('recusa campo visual, texto vazio e pergunta que não é de escolha', () => {
    expect(storySchema.safeParse({ ...story, html: '<b>' }).success).toBe(false);
    expect(storySchema.safeParse({ ...story, summary: '  ' }).success).toBe(false);
    const scene = { ...story.scenes[0], question: { ...question, type: 'speak' } };
    expect(storySchema.safeParse({ ...story, scenes: [scene] }).success).toBe(false);
  });

  it('a lista leva só o resumo, sem cenas', () => {
    const { id, level, fromUnitId, title, summary, minutes, review } = story;
    const item = { id, level, fromUnitId, title, summary, minutes, review };
    expect(storiesResponseSchema.parse({ stories: [item] }).stories).toEqual([item]);
    expect(storiesResponseSchema.safeParse({ stories: [story] }).success).toBe(false);
  });

  it('a história servida leva a versão, como a lição', () => {
    const version = 'a'.repeat(64);
    expect(storyResponseSchema.parse({ story, version }).version).toBe(version);
    expect(storyResponseSchema.safeParse({ story }).success).toBe(false);
    expect(storyResponseSchema.safeParse({ story, version: 'v1' }).success).toBe(false);
  });

  it('tem rotas de listar e ler', () => {
    expect(apiRoutes.stories).toMatchObject({
      method: 'GET',
      path: '/courses/:courseId/stories',
      request: null,
      response: storiesResponseSchema,
      issuesSession: false,
    });
    expect(apiRoutes.story).toMatchObject({
      method: 'GET',
      path: '/stories/:storyId',
      request: null,
      response: storyResponseSchema,
      issuesSession: false,
    });
  });
});

const bankQuestion = {
  questionId: 'en-q001',
  unitId: 'en-pre-a1-u01',
  prompt: 'Como se diz "oi"?',
  options: [
    { id: 'a', text: 'bye' },
    { id: 'b', text: 'hi' },
    { id: 'c', text: 'no' },
  ],
  answerId: 'b',
};
const bank = {
  course: 'en',
  review: 'draft',
  bands: [
    {
      level: 'pre-a1',
      startLessonId: 'en-pre-a1-u01-l01',
      questions: [bankQuestion],
    },
  ],
};

describe('banco do teste de nível', () => {
  it('aceita o arquivo, só no servidor', () => {
    expect(placementBankSchema.parse(bank)).toEqual(bank);
    expect(placementQuestionSchema.safeParse(bankQuestion).success).toBe(false);
  });

  it('aceita faixa de A2 e recusa B1', () => {
    const a2Band = { ...bank.bands[0], level: 'a2', startLessonId: 'en-a2-u01-l01' };
    const a2Bank = { ...bank, bands: [a2Band] };
    expect(placementBankSchema.parse(a2Bank)).toEqual(a2Bank);
    expect(
      placementBankSchema.safeParse({ ...a2Bank, bands: [{ ...a2Band, level: 'b1' }] }).success,
    ).toBe(false);
  });

  it('a conversão para o cliente não vaza resposta nem unidade', () => {
    const extra = {
      ...bankQuestion,
      explain: 'segredo',
      options: bankQuestion.options.map((o) => ({ ...o, correct: o.id === 'b' })),
    };
    const sent = toPlacementQuestion(extra);
    expect(sent).toStrictEqual({
      questionId: 'en-q001',
      prompt: bankQuestion.prompt,
      options: bankQuestion.options,
    });
    expect(placementQuestionSchema.parse(sent)).toEqual(sent);
    expect(JSON.stringify(sent)).not.toMatch(/answerId|unitId|correct|segredo/);
  });

  it('aceita "não sei" como escolha explícita, sem opção junto', () => {
    const ids = { attemptId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', questionId: 'en-q001' };
    for (const answer of [{ optionId: 'a' }, { dontKnow: true }]) {
      expect(placementAnswerRequestSchema.parse({ ...ids, ...answer })).toEqual({
        ...ids,
        ...answer,
      });
    }
    for (const answer of [{}, { dontKnow: false }, { dontKnow: true, optionId: 'a' }]) {
      expect(placementAnswerRequestSchema.safeParse({ ...ids, ...answer }).success).toBe(false);
    }
  });

  it('"não sei" conta como erro', () => {
    expect(isPlacementCorrect(bankQuestion, { optionId: 'b' })).toBe(true);
    expect(isPlacementCorrect(bankQuestion, { optionId: 'a' })).toBe(false);
    expect(isPlacementCorrect(bankQuestion, { dontKnow: true })).toBe(false);
  });

  it('o índice do pacote não exporta o banco', async () => {
    const index = await import('./index.ts');
    expect(index).not.toHaveProperty('placementBankSchema');
    expect(index).not.toHaveProperty('toPlacementQuestion');
  });
});
