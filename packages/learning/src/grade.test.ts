import { sampleSteps } from '@fluengo/contracts/fixtures';
import type { CourseId, Step } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { gradeStep, gradeText } from './index.ts';

describe('gradeText', () => {
  it('preserva o original, prioriza a resposta exata e não expande na revisão', () => {
    expect(gradeText('I am here', ['I’m here!'], 'en')).toEqual({
      result: 'correct',
      matched: 'I’m here!',
    });
    expect(gradeText('I am', ["I'm", 'I am'], 'en').matched).toBe('I am');
    expect(gradeText('I am', ["I'm"]).result).toBe('incorrect');
  });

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

  it.each([
    ['nao', 'não'],
    ['coracao', 'coração'],
    ['informacoes', 'informações'],
    ['voce', 'você'],
    ['esta', 'está'],
    ['a noite', 'à noite'],
  ])('avisa sobre acento em português: %s vira %s', (answer, accepted) => {
    expect(gradeText(answer, [accepted])).toEqual({ result: 'accent', matched: accepted });
  });

  it('aceita português com os acentos certos', () => {
    expect(gradeText('Coração, você está à noite!', ['coração você está à noite'])).toEqual({
      result: 'correct',
      matched: 'coração você está à noite',
    });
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

  it('avisa sobre acento em order e type no português', () => {
    const order = {
      ...sampleSteps.order,
      tokens: ['voce', 'esta', 'aqui'],
      answers: [['você', 'está', 'aqui']],
    } as Step;
    expect(gradeStep(order, { type: 'order', tokens: ['voce', 'esta', 'aqui'] }, 'pt-BR')).toBe(
      'accent',
    );
    const type = { ...sampleSteps.type, accepted: ['coração'] } as Step;
    expect(gradeStep(type, { type: 'type', text: 'coracao' }, 'pt-BR')).toBe('accent');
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
  const say = (course: CourseId, target: string, transcript: string) =>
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

  it.each<[CourseId, string, string]>([
    ['en', 'five thirty', '5 thirty'],
    ['es-CO', 'cinco y media', '5 y media'],
    ['pt-BR', 'cinco e meia', '5 e meia'],
    ['pt-BR', 'quinze para as 6', 'quinze para as seis'],
    ['pt-BR', '5:30', '5 e meia'],
    ['pt-BR', '5:45', 'quinze para as 6'],
  ])('aceita transcrição mista em %s: %s = %s', (course, target, transcript) => {
    expect(say(course, target, transcript)).toBe('correct');
    expect(say(course, transcript, target)).toBe('correct');
  });

  it('segue o idioma-alvo de cada curso: en-es fala inglês e pt-BR fala português', () => {
    expect(say('en-es', 'seven', '7')).toBe('correct');
    expect(say('en-es', 'siete', '7')).toBe('incorrect');
    expect(say('pt-BR', 'sete', '7')).toBe('correct');
    expect(say('pt-BR', 'seven', '7')).toBe('incorrect');
    expect(say('pt-BR', 'não', 'nao')).toBe('correct');
  });

  it.each([
    ['sete', '7'],
    ['dez', '10'],
    ['dezesseis', '16'],
    ['vinte e um', '21'],
    ['trinta e cinco', '35'],
    ['cem', '100'],
    ['cento e um', '101'],
    ['duzentos e cinquenta', '250'],
    ['mil', '1.000'],
    ['dois mil e quinhentos', '2.500'],
    ['2.000', 'dois mil'],
  ])('aceita em português %s = %s', (target, transcript) => {
    expect(say('pt-BR', target, transcript)).toBe('correct');
  });

  it.each([
    ['oito', '7'],
    ['sessenta', '7'],
    ['trinta e cinco', '3005'],
    ['cem', '200'],
    ['dois mil', '2.500'],
  ])('recusa em português: %s não é %s', (target, transcript) => {
    expect(say('pt-BR', target, transcript)).toBe('incorrect');
  });

  it.each([
    ['cinco horas', '5:00'],
    ['cinco e meia', '5:30'],
    ['cinco e quinze', '5:15'],
    ['cinco e quarenta e cinco', '5:45'],
    ['quinze para as seis', '5:45'],
    ['quinze para a uma', '12:45'],
    ['quinze para o meio-dia', '11:45'],
    ['dez para a meia-noite', '23:50'],
    ['meio-dia', '12:00'],
    ['meia-noite', '00:00'],
    ['meio-dia e meia', '12:30'],
    ['uma hora', '1:00'],
    ['duas horas', '2:00'],
    ['treze horas', '13:00'],
    ['quatorze e meia', '14:30'],
    ['quinze para as quatorze', '13:45'],
    ['vinte e três horas', '23:00'],
  ])('aceita hora em português %s = %s', (words, digits) => {
    expect(say('pt-BR', words, digits)).toBe('correct');
    expect(say('pt-BR', digits, words)).toBe('correct');
  });

  it('aceita quinze para a uma também como 0:45', () => {
    expect(say('pt-BR', 'quinze para a uma', '0:45')).toBe('correct');
    expect(say('pt-BR', 'quinze para a uma', '00:45')).toBe('correct');
    expect(say('pt-BR', 'quinze para a uma', '13:45')).toBe('incorrect');
  });

  it.each([
    ['5:05', 'cinco e cinco'],
    ['20:05', 'vinte e cinco'],
    ['25', 'vinte e cinco'],
  ])('aceita minutos de 1 a 9 sem quebrar o cardinal: %s = %s', (digits, words) => {
    expect(say('pt-BR', digits, words)).toBe('correct');
    expect(say('pt-BR', words, digits)).toBe('correct');
  });

  it.each([
    ['5:05', 'cinco e seis'],
    ['20:05', 'vinte e seis'],
    ['20:05', 'cinco e cinco'],
    ['25', 'dois mil e cinco'],
  ])('recusa minuto ou cardinal diferente: %s ≠ %s', (target, transcript) => {
    expect(say('pt-BR', target, transcript)).toBe('incorrect');
    expect(say('pt-BR', transcript, target)).toBe('incorrect');
  });

  it.each([
    ['cinco e meia', '5:15'],
    ['cinco horas', '5:30'],
    ['cinco e quinze', '5:45'],
    ['quinze para as seis', '6:15'],
    ['quinze para a uma', '13:45'],
    ['quinze para o meio-dia', '23:45'],
    ['dez para a meia-noite', '00:50'],
    ['meio-dia e meia', '12:00'],
    ['uma hora', '2:00'],
    ['meia-noite', '12:00'],
    ['treze horas', '1:00'],
    ['cinco e meia', '5 e 6'],
    ['cinco e meia', 'cinco e 6'],
    ['5:30', '5 e 6'],
    ['56', 'cinco e meia'],
    ['56', 'cinco e 6'],
  ])('recusa hora em português %s ≠ %s', (target, transcript) => {
    expect(say('pt-BR', target, transcript)).toBe('incorrect');
  });

  it.each([
    ['65', 'meia cinco'],
    ['605', 'meia zero cinco'],
    ['675', 'meia sete cinco'],
    ['9861', 'nove oito meia um'],
  ])('aceita telefone em português %s = %s', (digits, words) => {
    expect(say('pt-BR', digits, words)).toBe('correct');
    expect(say('pt-BR', words, digits)).toBe('correct');
  });

  it.each([
    ['6', 'meia'],
    ['meia', '6'],
    ['a meia', 'a 6'],
    ['meia hora', '6 hora'],
    ['meia xícara', '6 xícara'],
    ['65', 'cinco meia'],
    ['56', 'meia cinco'],
    ['605', 'meia zero seis'],
  ])('recusa telefone em português %s ≠ %s', (target, transcript) => {
    expect(say('pt-BR', target, transcript)).toBe('incorrect');
  });

  it.each([
    ['doze reais', 'R$ 12'],
    ['doze reais', '12 reais'],
    ['doze e cinquenta', 'R$ 12,50'],
    ['doze reais e cinquenta', 'R$ 12,50'],
  ])('aceita preço em português %s = %s', (words, written) => {
    expect(say('pt-BR', words, written)).toBe('correct');
    expect(say('pt-BR', written, words)).toBe('correct');
  });

  it('ignora reais só como moeda junto de número, não em "real" comum', () => {
    expect(say('pt-BR', 'Custa doze reais', 'custa doze')).toBe('correct');
    expect(say('pt-BR', 'Custa doze reais', 'custa R$ 12')).toBe('correct');
    expect(say('pt-BR', 'Custa doze', 'custa R$ 12')).toBe('correct');
    expect(say('pt-BR', 'vida real', 'vida real')).toBe('correct');
    expect(say('pt-BR', 'O problema é real', 'o problema é')).toBe('incorrect');
    expect(say('pt-BR', 'vida real', 'vida')).toBe('incorrect');
    expect(say('pt-BR', 'uma real ameaça', 'uma ameaça')).toBe('incorrect');
    expect(say('pt-BR', 'uma ameaça', 'uma real ameaça')).toBe('incorrect');
  });

  it.each([
    ['R$ 12,50', 'doze reais e cinquenta'],
    ['R$ 12,50', 'doze reais e cinquenta centavos'],
    ['R$ 12,50', 'doze e cinquenta'],
    ['doze reais e cinquenta', 'doze e cinquenta'],
    ['doze reais e cinquenta centavos', 'doze reais e cinquenta'],
    ['R$ 25,50', 'vinte e cinco reais e cinquenta'],
    ['R$ 12,00', 'doze reais'],
    ['R$ 0,50', 'cinquenta centavos'],
    ['R$ 1.250,00', 'mil duzentos e cinquenta reais'],
    ['R$ 1', 'um real'],
  ])('aceita preço em português %s = %s', (target, transcript) => {
    expect(say('pt-BR', target, transcript)).toBe('correct');
    expect(say('pt-BR', transcript, target)).toBe('correct');
  });

  it.each([
    ['R$ 12,50', 'dez para a uma'],
    ['R$ 12,50', 'meio-dia e cinquenta'],
    ['12:50', 'R$ 12,50'],
    ['12:50', 'doze reais e cinquenta'],
    ['12:50', 'doze reais e cinquenta centavos'],
    ['R$ 25,50', 'vinte e cinco reais'],
    ['R$ 12,50', 'doze reais'],
    ['R$ 0,50', 'cinquenta'],
    ['R$ 1.250,50', 'mil duzentos e cinquenta reais'],
    ['R$ 12,00', 'doze e cinquenta'],
  ])('não mistura preço e hora em português: %s ≠ %s', (target, transcript) => {
    expect(say('pt-BR', target, transcript)).toBe('incorrect');
    expect(say('pt-BR', transcript, target)).toBe('incorrect');
  });

  it.each([
    ['doze reais', 'R$ 12,50'],
    ['doze e cinquenta', 'R$ 12'],
    ['doze e cinquenta', 'R$ 12,60'],
    ['doze reais', 'R$ 13'],
    ['doze reais', 'doze e cinquenta'],
    ['vinte reais', 'R$ 12'],
  ])('recusa preço em português %s ≠ %s', (target, transcript) => {
    expect(say('pt-BR', target, transcript)).toBe('incorrect');
    expect(say('pt-BR', transcript, target)).toBe('incorrect');
  });

  it('não vale em type nem em order: ali se escreve o que foi pedido', () => {
    const type = { ...sampleSteps.type, accepted: ['seven'] } as Step;
    expect(gradeStep(type, { type: 'type', text: '7' }, 'en')).toBe('incorrect');
  });
});

// Alvos de content/005-en-pre-a1-u3-u4 e content/006-es-co-pre-a1-u3-u4.
const spell = 'Five, three, zero.';
const phone = 'My phone number is nine, three, five.';
const bus = 'Ya voy. Llego en diez minutos.';
const clock = 'Son las dos y media.';
const blocks = 'Siga derecho dos cuadras.';

describe('formas faladas de um número', () => {
  const say = (course: CourseId, target: string, transcript: string) =>
    gradeStep({ ...sampleSteps.speak, target } as Step, { type: 'speak', transcript }, course);

  it.each([
    // dígito a dígito
    ['en', spell, '530'],
    ['en', spell, '5 3 0'],
    ['en', spell, '5-3-0'],
    ['en', spell, 'five three zero'],
    ['en', phone, 'My phone number is 935'],
    ['en', phone, 'my phone number is 9-3-5'],
    ['en', 'oh five three', '053'],
    ['en', 'five oh five', '505'],
    ['en', 'two, one', '21'],
    ['es-CO', 'cinco, tres, cero', '530'],
    ['es-CO', 'cero siete', '07'],
    // horas e preços
    ['en', 'five thirty', '5:30'],
    ['en', 'five thirty', '530'],
    ['en', 'five thirty', '5.30'],
    ['en', 'nine thirty-five', '9:35'],
    ['en', 'nine thirty-five', '935'],
    ['en', '9:35', 'nine thirty five'],
    ['en', 'nine oh five', '9:05'],
    ['en', "five o'clock", '5:00'],
    ['en', 'half past two', '2:30'],
    ['en', 'twenty five fifty', '25.50'],
    ['es-CO', clock, 'son las 2:30'],
    ['es-CO', clock, 'son las 2 y media'],
    ['es-CO', 'Son las dos y cuarto.', 'son las 2:15'],
    ['es-CO', 'nueve y treinta y cinco', '9:35'],
    ['es-CO', 'nueve treinta y cinco', '935'],
    ['es-CO', 'Es la una y media.', 'es la 1:30'],
    ['es-CO', 'las cinco en punto', 'las 5:00'],
    ['es-CO', 'Son las cinco.', 'son las 5:00'],
    // alvos com número dos branches
    ['es-CO', bus, 'ya voy llego en 10 minutos'],
    ['es-CO', blocks, 'siga derecho 2 cuadras'],
    // sinal, percentual e moeda que o alvo tem
    ['es-CO', 'menos diez', '-10'],
    ['en', 'minus twenty-one', '-21'],
    ['en', 'twenty-one percent', '21%'],
    ['es-CO', 'diez por ciento', '10 %'],
    ['en', 'twenty dollars', '$20'],
    ['es-CO', 'dos mil pesos', '$2.000'],
    ['es-CO', 'dos mil pesos', '$ 2.000 pesos'],
  ] as const)('aceita em %s: %s = %s', (course, target, transcript) => {
    expect(say(course, target, transcript)).toBe('correct');
  });

  it.each([
    // troca, omissão e sobra de dígitos
    ['en', spell, '503'],
    ['en', spell, '53'],
    ['en', spell, '5300'],
    ['en', phone, 'My phone number is 953'],
    ['en', phone, 'My phone number is 93'],
    ['en', 'oh five three', '53'],
    ['en', 'seven', '07'],
    ['en', 'twenty-one', 'two one'],
    ['en', 'two, one', 'twenty one'],
    ['en', 'twenty-one', '2 1'],
    ['es-CO', 'treinta y cinco', '3005'],
    // horas e preços errados
    ['en', 'five thirty', '5:13'],
    ['en', 'five thirty', '6:30'],
    ['en', 'five thirty', '5:03'],
    ['es-CO', clock, 'son las 2:15'],
    ['es-CO', clock, 'son las 3:30'],
    // sinal, percentual, moeda, fração e unidade que o alvo não tem
    ['es-CO', bus, 'Ya voy. Llego en -10 minutos.'],
    ['es-CO', bus, 'Ya voy. Llego en −10 minutos.'],
    ['en', 'twenty-one', '-21'],
    ['en', 'twenty-one', '+21'],
    ['en', 'twenty-one', '21%'],
    ['en', 'twenty-one', '$21'],
    ['en', 'twenty-one', '€21'],
    ['en', 'twenty-one', '21°'],
    ['en', 'twenty-one', '#21'],
    ['en', 'twenty-one', '21km'],
    ['en', 'twenty-one', '21 km'],
    ['en', 'one two', '1/2'],
    ['en', 'one', '½'],
    ['en', 'five', '.5'],
    ['en', 'five five', '5.5'],
    ['en', 'twenty oh oh', '2,000'],
    ['es-CO', blocks, 'siga derecho -2 cuadras'],
    ['en', phone, 'My phone number is -935'],
  ] as const)('recusa em %s: %s não é %s', (course, target, transcript) => {
    expect(say(course, target, transcript)).toBe('incorrect');
  });
});

describe('sinal antes de número na fala', () => {
  const say = (course: CourseId, target: string, transcript: string) =>
    gradeStep({ ...sampleSteps.speak, target } as Step, { type: 'speak', transcript }, course);

  // hífen, hífen Unicode, hífen inseparável, menos, meia-risca, travessão, barra, hífen largo, mais
  const signs = ['-', '\u2010', '\u2011', '\u2212', '\u2013', '\u2014', '\u2015', '\uff0d', '+'];
  const spaces = ['', ' ', '   ', '\u00a0', '\t', '\n'];
  const sentences = [
    ['es-CO', 'Diez minutos.', '{}10 minutos.'],
    ['es-CO', 'Diez minutos.', '{}diez minutos.'],
    ['es-CO', 'Ya voy. Llego en diez minutos.', 'Ya voy. Llego en {}10 minutos.'],
    ['es-CO', 'Ya voy. Llego en diez minutos.', 'Ya voy. Llego en {}diez minutos.'],
    ['es-CO', 'Siga derecho dos cuadras.', 'Siga derecho {}2 cuadras.'],
    ['es-CO', 'Dos mil pesos.', '{}$2.000.'],
    ['en', 'Ten minutes.', '{}10 minutes.'],
    ['en', 'Ten minutes.', '{}ten minutes.'],
    ['en', 'I have twenty-one books.', 'I have {}21 books.'],
    ['en', 'I have twenty-one books.', 'I have {}twenty-one books.'],
    ['en', 'I need a hundred dollars.', 'I need {}a hundred dollars.'],
  ] as const;

  it.each(sentences)('recusa em %s: %s com sinal em %s', (course, target, template) => {
    expect(say(course, target, template.replace('{}', ''))).toBe('correct');
    const accepted = signs.flatMap((sign) =>
      spaces
        .map((space) => template.replace('{}', () => sign + space))
        .filter((transcript) => say(course, target, transcript) !== 'incorrect'),
    );
    expect(accepted).toEqual([]);
  });

  it.each([
    ['en', 'I have 10.', 'I have - , 10.'],
    ['en', 'ten', '- - 10'],
    ['es-CO', 'en diez minutos', 'en-10 minutos'],
    ['es-CO', 'en diez minutos', 'en - .10 minutos'],
  ] as const)('recusa em %s: %s não é %s', (course, target, transcript) => {
    expect(say(course, target, transcript)).toBe('incorrect');
  });

  it.each([
    ['en', 'twenty-one', 'twenty-one'],
    ['en', 'twenty one', 'twenty\u2010one'],
    ['en', 'twenty-one', '21'],
    ['en', 'five five five, oh one two three', '555-0123'],
    ['en', 'five three zero', '5-3-0'],
    ['en', 'Hello! Good morning!', '- Hello! - Good morning!'],
    ['en', 'I have a book.', 'I have - a book.'],
    ['es-CO', 'Hola, ¿cómo estás?', '—Hola, ¿cómo estás?'],
    ['es-CO', 'Hasta luego.', '— Hasta luego.'],
    ['es-CO', 'Ya voy. Llego en diez minutos.', 'Ya voy — llego en 10 minutos.'],
    ['es-CO', 'menos diez', '- 10'],
    ['es-CO', 'más diez', '+ 10'],
    ['en', 'minus ten', '\u2212 10'],
  ] as const)('aceita em %s: %s = %s', (course, target, transcript) => {
    expect(say(course, target, transcript)).toBe('correct');
  });
});
