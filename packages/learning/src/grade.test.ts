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
    expect(gradeStep(step(type), { type, optionId: answerId }, 'en')).toBe('correct');
    expect(gradeStep(step(type), { type, optionId: 'z' }, 'en')).toBe('incorrect');
  });

  it('corrige order por qualquer sequência aceita', () => {
    const order = step('order');
    expect(gradeStep(order, { type: 'order', tokens: ["I'm", 'Ana'] }, 'en')).toBe('correct');
    expect(gradeStep(order, { type: 'order', tokens: ['Ana', 'am', 'I'] }, 'en')).toBe('incorrect');
  });

  it.each([
    ['fundidos em um', ["I'm Ana"]],
    ['fundidos em parte', ['I am', 'Ana']],
    ['repetidos', ['I', 'am', 'Ana', 'Ana']],
    ['que não existem', ['I', 'am', 'Bia']],
  ])('recusa em order tokens %s', (_name, tokens) => {
    expect(gradeStep(step('order'), { type: 'order', tokens }, 'en')).toBe('incorrect');
  });

  it('respeita a quantidade de cada token', () => {
    const twice = {
      ...sampleSteps.order,
      tokens: ['bye', 'bye', 'you'],
      answers: [['bye', 'you', 'bye']],
    } as Step;
    expect(gradeStep(twice, { type: 'order', tokens: ['bye', 'you', 'bye'] }, 'en')).toBe(
      'correct',
    );
    const once = { ...twice, tokens: ['bye', 'you'] } as Step;
    expect(gradeStep(once, { type: 'order', tokens: ['bye', 'you', 'bye'] }, 'en')).toBe(
      'incorrect',
    );
  });

  it('avisa sobre acento em order quando há as duas peças', () => {
    const accents = {
      ...sampleSteps.order,
      tokens: ['si', 'claro', 'sí'],
      answers: [['sí', 'claro']],
    } as Step;
    expect(gradeStep(accents, { type: 'order', tokens: ['si', 'claro'] }, 'en')).toBe('accent');
  });

  it('corrige type', () => {
    expect(gradeStep(step('type'), { type: 'type', text: 'Hi!' }, 'en')).toBe('correct');
  });

  it('corrige match em qualquer ordem, exigindo todos os pares', () => {
    const { pairs } = sampleSteps.match;
    const match = step('match');
    expect(gradeStep(match, { type: 'match', pairs: [...pairs].reverse() }, 'en')).toBe('correct');
    expect(gradeStep(match, { type: 'match', pairs: pairs.slice(1) }, 'en')).toBe('incorrect');
    const repeated = [pairs[0]!, pairs[0]!, pairs[1]!];
    expect(gradeStep(match, { type: 'match', pairs: repeated }, 'en')).toBe('incorrect');
    const swapped = pairs.map((p, i) => ({ target: p.target, pt: pairs[(i + 1) % 3]!.pt }));
    expect(gradeStep(match, { type: 'match', pairs: swapped }, 'en')).toBe('incorrect');
  });

  it('compara palavras na fala, sem cobrar acento', () => {
    const speak = step('speak');
    expect(gradeStep(speak, { type: 'speak', transcript: 'nice to meet you' }, 'en')).toBe(
      'correct',
    );
    expect(gradeStep(speak, { type: 'speak', transcript: 'nice to you' }, 'en')).toBe('incorrect');
    const spanish = { ...sampleSteps.speak, target: '¿Qué más?' } as Step;
    expect(gradeStep(spanish, { type: 'speak', transcript: 'que mas' }, 'en')).toBe('correct');
  });

  it('permite pular a fala', () => {
    expect(gradeStep(step('speak'), { type: 'speak', skipped: true }, 'en')).toBe('skipped');
  });

  it('recusa resposta de outro tipo e passo sem exercício', () => {
    expect(() => gradeStep(step('type'), { type: 'choose', optionId: 'a' }, 'en')).toThrow();
    expect(() => gradeStep(step('teach'), { type: 'type', text: 'x' }, 'en')).toThrow();
  });
});

describe('números na fala', () => {
  const say = (course: 'en' | 'es-CO', target: string, transcript: string) =>
    gradeStep({ ...sampleSteps.speak, target } as Step, { type: 'speak', transcript }, course);

  it.each([
    ['I have seven books', 'I have 7 books'],
    ['I have 7 books', 'I have seven books'],
    ['zero', '0'],
    ['one', '1'],
    ['thirteen', '13'],
    ['twenty-one years', '21 years'],
    ['ninety nine', '99'],
    ['one hundred', '100'],
    ['a hundred dollars', '100 dollars'],
    ['two hundred and fifty', '250'],
    ['fifteen hundred', '1,500'],
    ['two thousand pesos', '2,000 pesos'],
    ['two thousand pesos', '2000 pesos'],
    ['a thousand and five', '1005'],
    ['twenty five thousand', '25,000'],
    ['It is two thousand', 'it is 2 thousand'],
  ])('aceita em inglês %s = %s', (target, transcript) => {
    expect(say('en', target, transcript)).toBe('correct');
  });

  it.each([
    ['Tengo siete libros', 'tengo 7 libros'],
    ['cero', '0'],
    ['uno', '1'],
    ['dieciséis', '16'],
    ['veintiún años', '21 años'],
    ['treinta y cinco', '35'],
    ['cien pesos', '100 pesos'],
    ['ciento un pesos', '101 pesos'],
    ['quinientas', '500'],
    ['mil', '1.000'],
    ['dos mil pesos', '2.000 pesos'],
    ['Son dos mil', 'son 2000'],
    ['veinticinco mil quinientos', '25.500'],
    ['Son dos mil', 'son 2 mil'],
    ['2.000', 'dos mil'],
  ])('aceita em espanhol %s = %s', (target, transcript) => {
    expect(say('es-CO', target, transcript)).toBe('correct');
  });

  it.each([
    ['en', 'eight', '7'],
    ['en', 'seventy', '7'],
    ['en', 'seven', '70'],
    ['en', 'twenty five', '20'],
    ['en', 'twenty', '25'],
    ['en', 'two thousand', '200'],
    ['en', 'I have seven books', 'I have 7'],
    ['en', 'I have a book', 'I have 1 book'],
    ['en', 'I have a book', 'I have one book'],
    ['en', 'Which one?', 'which 2'],
    ['en', 'hundred', '100'],
    ['es-CO', 'siete', '6'],
    ['es-CO', 'un libro', '1 libro'],
    ['es-CO', 'una casa', '1 casa'],
    ['es-CO', 'un libro', 'uno libro'],
    ['es-CO', 'una', 'uno'],
    ['es-CO', 'dos mil', '200'],
    ['es-CO', 'ciento', '100'],
  ] as const)('recusa em %s: %s não é %s', (course, target, transcript) => {
    expect(say(course, target, transcript)).toBe('incorrect');
  });

  it('só lê números do idioma do curso', () => {
    expect(say('en', 'siete', '7')).toBe('incorrect');
    expect(say('es-CO', 'seven', '7')).toBe('incorrect');
  });

  it('não vale em type nem em order: ali se escreve o que foi pedido', () => {
    const type = { ...sampleSteps.type, accepted: ['seven'] } as Step;
    expect(gradeStep(type, { type: 'type', text: '7' }, 'en')).toBe('incorrect');
  });
});
