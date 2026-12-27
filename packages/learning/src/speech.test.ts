import type { CourseId } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { sameSpeech } from './speech.ts';

/** Compara nos dois sentidos. */
const both = (a: string, b: string, course: CourseId) => [
  sameSpeech(a, b, course),
  sameSpeech(b, a, course),
];

describe('exemplos dos pareceres do PR 33', () => {
  it.each<[CourseId, string, string]>([
    ['en', 'five thirty', '5 thirty'],
    ['es-CO', 'cinco y media', '5 y media'],
    ['en', 'R$ 12', 'R$ 12'],
    ['pt-BR', 'cinco e meia', '5 e meia'],
    ['pt-BR', 'quinze para as 6', 'quinze para as seis'],
    ['pt-BR', '5:05', 'cinco e cinco'],
    ['pt-BR', 'R$ 25,50', 'vinte e cinco reais e cinquenta'],
    ['pt-BR', 'R$ 12,00', 'doze reais'],
    ['pt-BR', 'R$ 12,50', '12 e cinquenta'],
    ['pt-BR', 'R$ 12,50', '12 e 50'],
    ['pt-BR', 'R$ 12,50', 'doze e cinquenta'],
    ['pt-BR', 'R$ 12,50', '12 reais e 50'],
    ['pt-BR', 'R$ 12,50', '12,50 reais'],
    ['pt-BR', 'R$ 12,50', '12,50'],
    ['pt-BR', 'R$ 1,01', 'um real e um centavo'],
    ['pt-BR', 'custa R$ 1 por pessoa', 'custa um real por pessoa'],
    ['pt-BR', 'custa R$ 1 hoje', 'custa 1 real hoje'],
    ['pt-BR', 'R$ 0,50', 'cinquenta centavos'],
    ['pt-BR', 'R$ 1.250,00', 'mil duzentos e cinquenta reais'],
    ['pt-BR', 'R$ 2.000', 'dois mil reais'],
    ['pt-BR', 'custa doze', 'custa R$ 12'],
    ['pt-BR', 'R$ 10 e R$ 2', 'dez reais e dois reais'],
    ['pt-BR', 'R$ 10 e R$ 2', '10 reais e 2 reais'],
    ['pt-BR', 'R$ 10 e R$ 2', 'dez e dois reais'],
    // Inglês e espanhol como na main: só o "$" é moeda e o "R" fica.
    ['en', 'R$ 12', 'R12 dollars'],
    ['es-CO', 'R$ 12', 'R12 pesos'],
    ['es-CO', '$ 2.000', 'dos mil pesos'],
  ])('aceita em %s: %s = %s', (course, a, b) => {
    expect(both(a, b, course)).toEqual([true, true]);
  });

  it.each<[CourseId, string, string]>([
    ['en', 'R$ 12', 'twelve dollars'],
    ['es-CO', 'R$ 12', 'doce pesos'],
    ['en-es', 'R$ 12', 'twelve dollars'],
    ['pt-BR', 'R$ 12,50', 'dez para a uma'],
    ['pt-BR', 'uma real ameaça', 'uma ameaça'],
    ['pt-BR', 'um real problema', 'um problema'],
    ['pt-BR', 'R$ 530', 'cinco e meia'],
    ['pt-BR', 'R$ 7', '07'],
    ['pt-BR', 'R$ 10 e R$ 2', 'R$ 10,02'],
    ['pt-BR', '12:00', 'doze reais'],
    ['pt-BR', '12:00', 'R$ 12'],
    ['pt-BR', '12:50', '12,50 reais'],
    ['pt-BR', 'R$ 20,05', 'vinte e cinco'],
    ['pt-BR', 'mil e cinquenta', 'R$ 1.000,50'],
    ['pt-BR', 'doze reais e uma taxa', 'R$ 12,01 taxa'],
  ])('recusa em %s: %s ≠ %s', (course, a, b) => {
    expect(both(a, b, course)).toEqual([false, false]);
  });
});

const units = [
  'zero um dois três quatro cinco seis sete oito nove dez onze doze treze catorze',
  'quinze dezesseis dezessete dezoito dezenove',
]
  .join(' ')
  .split(' ');
const tens = 'vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.split(' ');
const hundreds = [
  'cento duzentos trezentos quatrocentos quinhentos',
  'seiscentos setecentos oitocentos novecentos',
]
  .join(' ')
  .split(' ');

function words(n: number): string {
  if (n < 20) return units[n]!;
  if (n < 100) return tens[Math.floor(n / 10) - 2]! + (n % 10 ? ` e ${units[n % 10]}` : '');
  if (n === 100) return 'cem';
  if (n < 1000) {
    const rest = n % 100;
    return hundreds[Math.floor(n / 100) - 1]! + (rest ? ` e ${words(rest)}` : '');
  }
  const rest = n % 1000;
  return rest ? `mil ${rest < 100 || rest % 100 === 0 ? 'e ' : ''}${words(rest)}` : 'mil';
}

/** Formas de uma quantia: as que dizem a moeda e as que não dizem. */
function moneyForms(total: number) {
  const reais = Math.floor(total / 100);
  const cents = total % 100;
  const pad = String(cents).padStart(2, '0');
  const grouped = reais >= 1000 ? `1.${String(reais % 1000).padStart(3, '0')}` : String(reais);
  const unit = reais === 1 ? 'real' : 'reais';
  const centavos = cents === 1 ? 'centavo' : 'centavos';
  const currency = [`R$ ${grouped},${pad}`, `${reais},${pad} reais`];
  const bare: string[] = [];
  if (reais === 0) {
    currency.push(`${words(cents)} ${centavos}`, `${cents} ${centavos}`);
    bare.push(`${reais},${pad}`);
  } else if (cents === 0) {
    currency.push(`R$ ${grouped}`, `${words(reais)} ${unit}`, `${reais} ${unit}`);
    bare.push(words(reais), String(reais), grouped);
  } else {
    currency.push(
      `${words(reais)} ${unit} e ${words(cents)} ${centavos}`,
      `${reais} ${unit} e ${cents} ${centavos}`,
      `${reais} ${unit} e ${cents}`,
    );
    // Sozinho, "um" depois de "e" é artigo: pede a palavra "centavo".
    if (cents !== 1) currency.push(`${words(reais)} ${unit} e ${words(cents)}`);
    bare.push(`${reais},${pad}`, `${reais} e ${cents}`);
    // "mil e cinquenta" é o número 1050, não mil reais e cinquenta centavos.
    const round = reais % (reais < 100 ? 10 : 100) === 0;
    const cardinal = round && (reais >= 100 ? cents < 100 : reais >= 20 && cents < 10);
    if (!cardinal) bare.push(`${words(reais)} e ${words(cents)}`, `${reais} e ${words(cents)}`);
  }
  return { currency, bare };
}

/** A hora é feminina: "uma", "duas", "vinte e duas". */
const hourWords = (hour: number) => words(hour).replace(/um$/, 'uma').replace(/dois$/, 'duas');

/**
 * Formas de uma hora do dia. `clear` só podem ser hora; `open` ("doze e cinquenta") é também
 * a forma sem unidade de um preço.
 */
function timeForms(hour: number, minutes: number) {
  const pad = String(minutes).padStart(2, '0');
  const clear = [`${hour}:${pad}`];
  const open: string[] = [];
  const named = hour === 0 ? 'meia-noite' : hour === 12 ? 'meio-dia' : undefined;
  if (named) {
    clear.push(minutes ? `${named} e ${words(minutes)}` : named);
    if (minutes === 30) clear.push(`${named} e meia`);
  }
  if (hour > 0) {
    const said = [hourWords(hour), String(hour)];
    if (minutes === 0) clear.push(...said.map((h) => `${h} horas`));
    else open.push(...said.map((h) => `${h} e ${words(minutes)}`));
    if (minutes === 30) clear.push(...said.map((h) => `${h} e meia`));
  }
  // "quinze para a uma" vale para 0:45 e 12:45, então fica de fora daqui.
  if (minutes === 45 && hour >= 1 && hour < 23) {
    clear.push(`quinze para as ${hourWords(hour + 1)}`, `quinze para as ${hour + 1}`);
  }
  // Grafias do reconhecedor com "h" e "horas".
  clear.push(`${hour}h${minutes ? pad : ''}`, `${hour} h${minutes ? ` ${pad}` : ''}`);
  if (minutes) clear.push(`${hour}h ${pad}min`, `${hour}:${pad}h`, `${hour}:${pad} horas`);
  const unit = hour <= 1 ? 'hora' : 'horas';
  for (const h of hour ? [hourWords(hour), String(hour)] : ['zero', '0']) {
    if (!minutes) clear.push(`${h} ${unit}`);
    else {
      clear.push(`${h} ${unit} e ${words(minutes)}`, `${h} ${unit} e ${minutes}`);
      clear.push(`${h} ${unit} e ${words(minutes)} minutos`, `${h} ${unit} e ${minutes} minutos`);
    }
    if (minutes === 30) clear.push(`${h} ${unit} e meia`);
  }
  return { clear, all: [...clear, ...open] };
}
// 0,01 a 1.300,00: as bordas e uma amostra de passo primo.
const amounts = [
  ...new Set([
    1,
    5,
    50,
    99,
    100,
    101,
    105,
    150,
    200,
    1200,
    1201,
    1205,
    1250,
    2000,
    2005,
    2500,
    2550,
    10000,
    10050,
    100000,
    100050,
    105000,
    125000,
    130000,
    ...Array.from({ length: 60 }, (_, i) => 1 + i * 2203),
  ]),
];
const times = Array.from({ length: 24 * 60 }, (_, i) => i)
  .filter((i) => i % 37 === 0 || [0, 30, 45].includes(i % 60))
  .map((i) => [Math.floor(i / 60), i % 60] as const);

const same = (a: string, b: string) => sameSpeech(a, b, 'pt-BR');

describe('quantias geradas', () => {
  it('todas as formas do mesmo valor são iguais', () => {
    const failures: string[] = [];
    for (const total of amounts) {
      const { currency, bare } = moneyForms(total);
      for (const a of [...currency, ...bare]) {
        for (const b of currency) {
          if (!same(a, b)) failures.push(`${a} ≠ ${b}`);
          if (!same(b, a)) failures.push(`${b} ≠ ${a}`);
        }
      }
    }
    expect(failures.slice(0, 20)).toEqual([]);
  });

  it('valores diferentes nunca são iguais', () => {
    const failures: string[] = [];
    for (const [index, total] of amounts.entries()) {
      const others = [total + 1, total + 100, total * 10, amounts[(index + 1) % amounts.length]!];
      const left = moneyForms(total);
      for (const other of others.filter((o) => o !== total && o <= 130000)) {
        const right = moneyForms(other);
        for (const a of [...left.currency, ...left.bare]) {
          for (const b of right.currency) {
            if (same(a, b) || same(b, a)) failures.push(`${a} = ${b}`);
          }
        }
      }
    }
    expect(failures.slice(0, 20)).toEqual([]);
  });

  it('nenhuma forma com moeda é uma hora', () => {
    const failures: string[] = [];
    for (const [hour, minutes] of times) {
      // Os valores que mais se parecem com a hora: 5:30 como R$ 5,30, R$ 530 e R$ 5.
      const likely = [hour * 100 + minutes, (hour * 100 + minutes) * 100, hour * 100];
      for (const total of likely.filter((t) => t > 0 && t <= 130000)) {
        for (const a of moneyForms(total).currency) {
          for (const b of timeForms(hour, minutes).clear) {
            if (same(a, b) || same(b, a)) failures.push(`${a} = ${b}`);
          }
        }
      }
    }
    expect(failures.slice(0, 20)).toEqual([]);
  });
});

describe('horas geradas', () => {
  it('todas as formas da mesma hora são iguais', () => {
    const failures: string[] = [];
    for (const [hour, minutes] of times) {
      const forms = timeForms(hour, minutes).all;
      for (const a of forms) {
        for (const b of forms) if (!same(a, b)) failures.push(`${a} ≠ ${b}`);
      }
    }
    expect(failures.slice(0, 20)).toEqual([]);
  });

  it('horas diferentes nunca são iguais', () => {
    const failures: string[] = [];
    for (const [index, [hour, minutes]] of times.entries()) {
      const others = [
        times[(index + 1) % times.length]!,
        [(hour + 1) % 24, minutes] as const,
        [(hour + 12) % 24, minutes] as const,
      ];
      for (const [otherHour, otherMinutes] of others) {
        for (const a of timeForms(hour, minutes).all) {
          for (const b of timeForms(otherHour, otherMinutes).all) {
            if (same(a, b) || same(b, a)) failures.push(`${a} = ${b}`);
          }
        }
      }
    }
    expect(failures.slice(0, 20)).toEqual([]);
  });
});

describe('horas como o reconhecedor escreve', () => {
  it.each([
    ['São cinco e meia', 'São 5h30'],
    ['São duas horas', 'São 2h'],
    ['São cinco horas e meia', 'São 5:30'],
    ['São cinco e cinco', 'São 5h05'],
    ['São dezessete horas', 'São 17h'],
    ['São cinco e meia', 'São 5 h 30'],
    ['São cinco e meia', 'São 5H30min'],
    ['Acordo às cinco da manhã', 'Acordo às 5h da manhã'],
    ['Saio às cinco horas da tarde', 'Saio às 5h da tarde'],
    ['Chego à uma da tarde', 'Chego à 1h da tarde'],
    ['Janto às cinco e meia da noite', 'Janto às 5h30 da noite'],
    ['É meio-dia e meia', 'É 12h30'],
    ['É meia-noite', 'É 0h'],
    ['São quinze para as seis', 'São quinze pras seis'],
    ['São quinze pras seis', 'São 5h45'],
    ['São quinze para as seis horas', 'São quinze para as seis'],
    ['A loja abre 24 horas', 'A loja abre vinte e quatro horas'],
    ['A loja abre 24h', 'A loja abre 24 horas'],
    ['Espero 30 min', 'Espero trinta minutos'],
  ])('aceita %s = %s', (a, b) => {
    expect(both(a, b, 'pt-BR')).toEqual([true, true]);
  });

  it.each([
    ['São cinco e meia', 'São 5h06'],
    ['São cinco horas e meia', 'São 5:06'],
    ['São duas horas', 'São 3h'],
    ['São 5h30', 'São 17h30'],
    ['São 5h30 da manhã', 'São 5h30 da noite'],
    ['São 5h30', 'São 5h30 da tarde'],
    ['São 5h', 'São 5'],
    ['São cinco horas', 'São cinco reais'],
    ['São 12h50', 'São R$ 12,50'],
    ['São 2 horas e 3 horas', 'São 2h03'],
    ['cinco horas e dois reais', '5h02'],
    ['A loja abre 24 horas', 'A loja abre 23 horas'],
    ['cento e duas horas', '102h30'],
  ])('recusa %s ≠ %s', (a, b) => {
    expect(both(a, b, 'pt-BR')).toEqual([false, false]);
  });

  it('com período igual dos dois lados continua valendo; diferente nunca', () => {
    const failures: string[] = [];
    for (const [hour, minutes] of times.filter(([h]) => h >= 1 && h <= 12)) {
      const forms = timeForms(hour, minutes).all;
      for (const a of forms) {
        for (const b of forms) {
          if (!same(`${a} da manhã`, `${b} da manhã`)) failures.push(`${a} ≠ ${b}`);
          if (same(`${a} da manhã`, `${b} da noite`)) failures.push(`${a} manhã = ${b} noite`);
        }
      }
    }
    expect(failures.slice(0, 20)).toEqual([]);
  });
});

/** Grafias de um telefone de 8 ou mais dígitos: agrupamentos, por extenso e misto. */
function phoneForms(number: string) {
  const local = number.slice(-8);
  const prefix = number.slice(0, -8);
  const head = prefix ? [prefix] : [];
  const [a, b] = [local.slice(0, 4), local.slice(4)];
  const said = [...number].map((d) => units[Number(d)]!);
  return [
    number,
    [...head, a, b].join(' '),
    [...head, `${a}-${b}`].join(' '),
    [...head, `${a}.${b}`].join(' '),
    [...number].join(' '),
    [...number].join('-'),
    number.match(/.{1,2}/g)!.join(' '),
    number.match(/.{1,3}/g)!.join(' '),
    said.join(' '),
    said.join(' ').replace(/seis/g, 'meia'),
    `${number.slice(0, 4)} ${said.slice(4).join(' ')}`,
  ];
}

const phones = [
  '98611234',
  '98611235',
  '89611234',
  '00612060',
  '06120600',
  '998611234',
  '11998611234',
  '21998611234',
];

describe('telefones', () => {
  const sentence = (n: string) => `O telefone é ${n}`;

  it('o mesmo número com qualquer agrupamento é igual', () => {
    const failures: string[] = [];
    for (const phone of phones) {
      const forms = phoneForms(phone);
      for (const a of forms) {
        for (const b of forms) {
          if (!same(sentence(a), sentence(b))) failures.push(`${a} ≠ ${b}`);
          if (!same(a, b)) failures.push(`só o número: ${a} ≠ ${b}`);
        }
      }
    }
    expect(failures.slice(0, 20)).toEqual([]);
  });

  it('números diferentes nunca são iguais', () => {
    const failures: string[] = [];
    for (const phone of phones) {
      for (const other of phones.filter((p) => p !== phone)) {
        for (const a of phoneForms(phone)) {
          for (const b of phoneForms(other)) {
            if (same(sentence(a), sentence(b))) failures.push(`${a} = ${b}`);
          }
        }
      }
    }
    expect(failures.slice(0, 20)).toEqual([]);
  });

  it.each([
    ['O telefone é (11) 99861-1234', 'O telefone é 11998611234'],
    ['Meu celular é +55 (11) 99861-1234', 'Meu celular é +5511998611234'],
  ])('aceita %s = %s', (a, b) => {
    expect(both(a, b, 'pt-BR')).toEqual([true, true]);
  });

  it.each([
    ['Ligue às seis e meia', 'Ligue às seis e seis'],
    ['O telefone é 9861-1234', 'O telefone é 9861-12340'],
    ['O telefone é 0061-2060', 'O telefone é 612060'],
    ['O telefone é 9861, 1234', 'O telefone é 98611234'],
    ['O telefone é 9861 e 1234', 'O telefone é 98611234'],
    ['Tenho 1500 2000 reais', 'Tenho 15002000 reais'],
    ['De 1990 2000', 'De 19902000'],
    ['O número é 12 34', 'O número é 1234'],
  ])('não junta: %s ≠ %s', (a, b) => {
    expect(both(a, b, 'pt-BR')).toEqual([false, false]);
  });
});

describe('outras formas do reconhecedor em português', () => {
  it.each([
    ['Tenho vinte e cinco anos', 'Tenho 25 anos'],
    ['Hoje é primeiro de maio', 'Hoje é 1º de maio'],
    ['Hoje é primeiro de maio', 'Hoje é 1° de maio'],
    ['Moro no segundo andar', 'Moro no 2º andar'],
    ['É a primeira vez', 'É a 1ª vez'],
    ['Nasci em dois mil e quatro', 'Nasci em 2004'],
    ['Nasci em doze de maio de mil novecentos e noventa', 'Nasci em 12 de maio de 1990'],
    ['Quero dez por cento', 'Quero 10%'],
    ['Custa dois mil reais', 'Custa R$ 2 mil'],
    ['São três quilos', 'São 3 quilos'],
  ])('aceita %s = %s', (a, b) => {
    expect(both(a, b, 'pt-BR')).toEqual([true, true]);
  });

  it.each([
    ['Hoje é segundo de maio', 'Hoje é 1º de maio'],
    ['São 5°C', 'São quinto C'],
    ['Custa três mil reais', 'Custa R$ 2 mil'],
  ])('recusa %s ≠ %s', (a, b) => {
    expect(both(a, b, 'pt-BR')).toEqual([false, false]);
  });
});
