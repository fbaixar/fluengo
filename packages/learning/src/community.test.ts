import type { LedgerEntry } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import {
  communityWeek,
  coursesOf,
  fluiState,
  helpXp,
  languageOf,
  postProblem,
  rankedXp,
  recordHelp,
  standings,
  studyDays,
  weekNumber,
} from './index.ts';

describe('semana da comunidade', () => {
  it('vira na segunda-feira à meia-noite de Brasília', () => {
    expect(communityWeek(new Date('2026-12-28T02:59:59Z')).week).toBe('2026-12-21');
    const week = communityWeek(new Date('2026-12-28T03:00:00Z'));
    expect(week.week).toBe('2026-12-28');
    expect(week.startsAt.toISOString()).toBe('2026-12-28T03:00:00.000Z');
    expect(week.endsAt.toISOString()).toBe('2027-01-04T03:00:00.000Z');
  });

  it('numera pela semana ISO, também na virada do ano', () => {
    expect(weekNumber('2025-12-29')).toBe(1);
    expect(weekNumber('2026-12-28')).toBe(53);
    expect(weekNumber('2027-01-04')).toBe(1);
  });
});

it('junta os cursos do mesmo idioma', () => {
  expect(languageOf('en-es')).toBe('en');
  expect(coursesOf('en')).toEqual(['en', 'en-es', 'en-it']);
  expect(coursesOf('pt')).toEqual(['pt-BR', 'pt-en', 'pt-it']);
  expect(coursesOf('es')).toEqual(['es-CO', 'es-en', 'es-it']);
});

describe('classificação', () => {
  it('limita o XP de cada dia', () => {
    expect(rankedXp([5000, 30])).toBe(430);
  });

  it('desempata por quem chegou antes e deixa de fora quem não pontuou', () => {
    const rows = [
      { userId: 'c', score: 0, reachedAt: 1 },
      { userId: 'b', score: 20, reachedAt: 5 },
      { userId: 'a', score: 20, reachedAt: 9 },
      { userId: 'd', score: 50, reachedAt: 9 },
    ];
    const order = ['d', 'b', 'a'];
    expect(standings(rows).map((row) => row.userId)).toEqual(order);
    expect(standings([...rows].reverse()).map((row) => row.userId)).toEqual(order);
  });
});

describe('XP de quem ajuda', () => {
  const at = (minute: number, day = '29') =>
    `2026-12-${day}T12:${String(minute).padStart(2, '0')}:00.000Z`;
  const give = (ledger: LedgerEntry[], id: number, day?: string, samePersonThisWeek = 0) =>
    recordHelp(ledger, {
      eventId: `ajuda-${id}`,
      occurredAt: at(id % 60, day),
      course: 'en',
      samePersonThisWeek,
    });

  it('cresce com as ajudas', () => {
    expect([0, 4, 5, 14, 15, 40, 900].map(helpXp)).toEqual([5, 5, 8, 8, 12, 15, 15]);
  });

  it('para de render no limite do dia e volta no dia seguinte', () => {
    const ledger: LedgerEntry[] = [];
    for (let id = 0; id < 7; id += 1) ledger.push(give(ledger, id).entry);
    expect(ledger.map((entry) => 'xp' in entry && entry.xp)).toEqual([5, 5, 5, 5, 5, 0, 0]);
    expect(give(ledger, 8, '30').entry.xp).toBe(8);
  });

  it('não paga a mesma dupla para sempre nem a mesma resposta duas vezes', () => {
    expect(give([], 1, '29', 2).entry.xp).toBe(0);
    const { entry } = give([], 1);
    expect(give([entry], 1)).toEqual({ entry, duplicate: true });
  });

  it('soma XP e sementes sem contar dia de estudo nem fazer o ovo nascer', () => {
    const { entry } = give([], 1);
    expect(fluiState([entry])).toMatchObject({ xp: 5, seeds: 2, stage: 'ovo' });
    expect(studyDays([entry])).toEqual([]);
  });
});

describe('texto de uma dúvida', () => {
  it.each([
    'Por que é "an hour" e não "a hour"?',
    'O que rola se eu disser "I am agree"?',
    'Em 2026, 10/12 é 12 de outubro ou 10 de dezembro?',
    'No entendí bien.Es ser o estar?',
    'O dia 10/12/2026 se lê como?',
    'Como se lê 2026-12-29 em inglês?',
    'Y 29.12.2026, ¿cómo se dice?',
    'Como se lê 12-29-2026 em inglês?',
    'De 2026-12-01 a 2026-12-29 são quantos dias?',
    'Conta: 1, 2, 3, 4, 5, 6, 7, 8, 9',
    'Falta algo.Como digo isso?',
    'La diferencia entre ser y estar... ¿cuál es?',
    'Qual é a diferença entre 1.000 e 1,000?',
  ])('aceita: %s', (text) => expect(postProblem(text)).toBeNull());

  it.each([
    'me chama no (11) 98765-4321',
    'escreve para ana@example.com',
    'entra em www.exemplo.org',
    'meu canal é exemplo.com/abc',
    'segue lá @ana_ingles',
    'sou o (@a)',
    'olha exemplo.dev',
    'olha exemplo.info',
    'olha exemplo.museum/abc',
    'fala no wa.me/abc',
    'entra em exemplo.me/',
    'me liga no 11 98765–4321',
    'me liga no 11 98765−4321',
    'me liga no 11 98765*4321',
    'entra em café.com/',
    'entra em café.com',
    'liga +57 300 123 4567',
    'me liga no +55-11-3456-7890',
    'mi número es +56-9-1234-5678',
    'liga 11-98-2026-1234',
    'liga 300.12.12.2026',
  ])('recusa contato: %s', (text) => expect(postProblem(text)).toBe('contact'));

  it('recusa palavrão inteiro, não trecho', () => {
    expect(postProblem('que MERDA de lição')).toBe('offensive');
    expect(postProblem('O senhor Cunha foi ao circuito')).toBeNull();
  });
});
