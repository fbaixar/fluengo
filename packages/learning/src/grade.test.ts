import { sampleSteps } from '@fluengo/contracts/fixtures';
import type { Step } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { gradeStep, gradeText } from './index.ts';

describe('gradeText', () => {
  it.each([
    ['maiúsculas', 'HELLO ana', 'Hello Ana'],
    ['pontuação', 'hello, ana', 'Hello Ana!'],
    ['espaços', '  hello    ana ', 'hello ana'],
    ['apóstrofo tipográfico', 'I’m Ana', "I'm Ana"],
    ['apóstrofo omitido', 'Im Ana', "I'm Ana"],
    ['sinais invertidos', 'como estas', '¿Cómo estas?'.replace('ó', 'o')],
    ['hífen', 'twenty one', 'twenty-one'],
    ['acento composto ou decomposto', 'si\u0301', 's\u00ed'],
  ])('ignora %s', (_name, answer, accepted) => {
    expect(gradeText(answer, [accepted]).result).toBe('correct');
  });

  it.each([
    ['como estas', '¿Cómo estás?'],
    ['ano', 'año'],
    ['tú', 'tu'],
  ])('avisa sobre acento em %s', (answer, accepted) => {
    expect(gradeText(answer, [accepted])).toEqual({ result: 'accent', matched: accepted });
  });

  it('prefere a resposta aceita exata à que difere só no acento', () => {
    expect(gradeText('si', ['sí', 'si'])).toEqual({ result: 'correct', matched: 'si' });
  });

  it('aceita qualquer uma das respostas', () => {
    expect(gradeText('hi', ['hello', 'hi'])).toEqual({ result: 'correct', matched: 'hi' });
  });

  it.each(['', '  ', '?!', 'bye', 'helloana'])('recusa %j', (answer) => {
    expect(gradeText(answer, ['hello ana'])).toEqual({ result: 'incorrect' });
  });
});

const step = (name: keyof typeof sampleSteps) => sampleSteps[name] as Step;

describe('gradeStep', () => {
  it.each(['choose', 'listen'] as const)('corrige %s pela opção', (type) => {
    const { answerId } = sampleSteps[type];
    expect(gradeStep(step(type), { type, optionId: answerId })).toBe('correct');
    expect(gradeStep(step(type), { type, optionId: 'z' })).toBe('incorrect');
  });

  it('corrige order por qualquer sequência aceita', () => {
    const order = step('order');
    expect(gradeStep(order, { type: 'order', tokens: ["I'm", 'Ana'] })).toBe('correct');
    expect(gradeStep(order, { type: 'order', tokens: ['Ana', 'am', 'I'] })).toBe('incorrect');
  });

  it.each([
    ['fundidos em um', ["I'm Ana"]],
    ['fundidos em parte', ['I am', 'Ana']],
    ['repetidos', ['I', 'am', 'Ana', 'Ana']],
    ['que não existem', ['I', 'am', 'Bia']],
  ])('recusa em order tokens %s', (_name, tokens) => {
    expect(gradeStep(step('order'), { type: 'order', tokens })).toBe('incorrect');
  });

  it('respeita a quantidade de cada token', () => {
    const twice = {
      ...sampleSteps.order,
      tokens: ['bye', 'bye', 'you'],
      answers: [['bye', 'you', 'bye']],
    } as Step;
    expect(gradeStep(twice, { type: 'order', tokens: ['bye', 'you', 'bye'] })).toBe('correct');
    const once = { ...twice, tokens: ['bye', 'you'] } as Step;
    expect(gradeStep(once, { type: 'order', tokens: ['bye', 'you', 'bye'] })).toBe('incorrect');
  });

  it('avisa sobre acento em order quando há as duas peças', () => {
    const accents = {
      ...sampleSteps.order,
      tokens: ['si', 'claro', 'sí'],
      answers: [['sí', 'claro']],
    } as Step;
    expect(gradeStep(accents, { type: 'order', tokens: ['si', 'claro'] })).toBe('accent');
  });

  it('corrige type', () => {
    expect(gradeStep(step('type'), { type: 'type', text: 'Hi!' })).toBe('correct');
  });

  it('corrige match em qualquer ordem, exigindo todos os pares', () => {
    const { pairs } = sampleSteps.match;
    const match = step('match');
    expect(gradeStep(match, { type: 'match', pairs: [...pairs].reverse() })).toBe('correct');
    expect(gradeStep(match, { type: 'match', pairs: pairs.slice(1) })).toBe('incorrect');
    const repeated = [pairs[0]!, pairs[0]!, pairs[1]!];
    expect(gradeStep(match, { type: 'match', pairs: repeated })).toBe('incorrect');
    const swapped = pairs.map((p, i) => ({ target: p.target, pt: pairs[(i + 1) % 3]!.pt }));
    expect(gradeStep(match, { type: 'match', pairs: swapped })).toBe('incorrect');
  });

  it('compara palavras na fala, sem cobrar acento', () => {
    const speak = step('speak');
    expect(gradeStep(speak, { type: 'speak', transcript: 'nice to meet you' })).toBe('correct');
    expect(gradeStep(speak, { type: 'speak', transcript: 'nice to you' })).toBe('incorrect');
    const spanish = { ...sampleSteps.speak, target: '¿Qué más?' } as Step;
    expect(gradeStep(spanish, { type: 'speak', transcript: 'que mas' })).toBe('correct');
  });

  it('permite pular a fala', () => {
    expect(gradeStep(step('speak'), { type: 'speak', skipped: true })).toBe('skipped');
  });

  it('recusa resposta de outro tipo e passo sem exercício', () => {
    expect(() => gradeStep(step('type'), { type: 'choose', optionId: 'a' })).toThrow();
    expect(() => gradeStep(step('teach'), { type: 'type', text: 'x' })).toThrow();
  });
});
