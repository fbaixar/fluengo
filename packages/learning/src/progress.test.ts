import type { LedgerEntry } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { achievementList, nextAchievements } from './achievements.ts';
import { localDay } from './calendar.ts';
import {
  recordStudy,
  studyDays,
  totals,
  weekProgress,
  type StudyContext,
  type StudyEvent,
} from './progress.ts';
import { shopCatalog } from './shop.ts';

const units = [
  { id: 'en-pre-a1-u01', course: 'en' as const, lessons: ['a', 'b'] },
  { id: 'es-co-pre-a1-u01', course: 'es-CO' as const, lessons: ['z'] },
];
const context: StudyContext = { timeZone: 'America/Sao_Paulo', units, items: shopCatalog };

function record(ledger: readonly LedgerEntry[], event: StudyEvent, ctx = context) {
  const result = recordStudy(ledger, event, ctx);
  if (!result.ok) throw new Error(result.reason);
  return result;
}

let id = 0;
const lesson = (lessonId: string, occurredAt: string): StudyEvent => ({
  eventId: `e${++id}`,
  kind: 'lesson',
  course: 'en',
  lessonId,
  occurredAt,
});
const review = (occurredAt: string): StudyEvent => ({
  eventId: `e${++id}`,
  kind: 'review',
  course: 'en',
  itemId: 'i',
  occurredAt,
});
const story = (storyId: string, occurredAt: string): StudyEvent => ({
  eventId: `e${++id}`,
  kind: 'story',
  course: 'en',
  storyId,
  occurredAt,
});
const run = (events: StudyEvent[], ctx = context) =>
  events.reduce<LedgerEntry[]>((ledger, event) => record(ledger, event, ctx).ledger, []);
const noon = (day: number) => `2026-03-${String(day).padStart(2, '0')}T15:00:00Z`;

describe('dia local', () => {
  it('muda no fuso da pessoa, não em UTC', () => {
    expect(localDay('2026-03-02T02:59:59Z', 'America/Sao_Paulo')).toBe('2026-03-01');
    expect(localDay('2026-03-02T03:00:00Z', 'America/Sao_Paulo')).toBe('2026-03-02');
    expect(localDay('2026-03-02T02:59:59Z', 'Asia/Tokyo')).toBe('2026-03-02');
    expect(localDay('2026-03-01T23:30:00-05:00', 'UTC')).toBe('2026-03-02');
  });

  it('recusa fuso ou data inválidos', () => {
    expect(() => localDay(noon(1), 'Marte/Base')).toThrow();
    expect(() => localDay('ontem', 'UTC')).toThrow();
  });
});

describe('XP e sementes', () => {
  it('20 na primeira conclusão, 5 na repetição até 3 por dia', () => {
    const ledger = run(Array.from({ length: 6 }, () => lesson('a', noon(1))));
    expect(ledger.map((e) => ('xp' in e ? e.xp : 0))).toEqual([20, 5, 5, 5, 0, 0]);
    expect(
      totals(run([...Array.from({ length: 5 }, () => lesson('a', noon(1))), lesson('a', noon(2))]))
        .xp,
    ).toBe(40);
  });

  it('1 por revisão até 20 por dia; o dia vira à meia-noite local', () => {
    const late = Array.from({ length: 25 }, () => review('2026-03-02T02:00:00Z'));
    expect(totals(run(late)).xp).toBe(20);
    expect(totals(run([...late, review('2026-03-02T03:00:00Z')])).xp).toBe(21);
  });

  it('10 por história, uma vez cada', () => {
    expect(totals(run([story('s', noon(1)), story('s', noon(2)), story('t', noon(2))])).xp).toBe(
      20,
    );
  });

  it('evento repetido não soma duas vezes', () => {
    const event = lesson('a', noon(1));
    const first = record([], event);
    const second = record(first.ledger, event);
    expect(second).toEqual({
      ok: true,
      ledger: first.ledger,
      entry: first.ledger[0],
      duplicate: true,
    });
  });

  it('evento fora de ordem dá o mesmo total e nunca tira XP', () => {
    const events = [
      lesson('a', noon(3)),
      lesson('a', noon(1)),
      lesson('b', noon(2)),
      ...Array.from({ length: 4 }, () => lesson('a', noon(3))),
    ];
    let previous = 0;
    let ledger: LedgerEntry[] = [];
    for (const event of events) {
      ledger = record(ledger, event).ledger;
      expect(totals(ledger).xp).toBeGreaterThanOrEqual(previous);
      previous = totals(ledger).xp;
    }
    expect(totals(run([...events].reverse()))).toEqual(totals(ledger));
  });

  it('1 semente a cada 2 XP, sem perder o resto entre eventos', () => {
    expect(totals(run([review(noon(1))])).seeds).toBe(0);
    expect(totals(run([review(noon(1)), review(noon(1)), review(noon(1))])).seeds).toBe(1);
    expect(totals(run([lesson('solta', noon(1))]))).toMatchObject({ xp: 20, seeds: 10 });
  });

  it('bônus e item da unidade saem uma vez, quando a última lição dela é concluída', () => {
    const ledger = run([lesson('a', noon(1)), lesson('b', noon(1)), lesson('b', noon(2))]);
    const [, second, third] = ledger;
    expect(second).toMatchObject({ completedUnitId: 'en-pre-a1-u01', seeds: 35 });
    expect(second).toHaveProperty('grants', ['oculos-leitura']);
    expect(third).not.toHaveProperty('completedUnitId');
    expect(third).toHaveProperty('grants', []);
  });

  it('marco de dias dá bônus e item no sétimo dia, sem exigir sequência', () => {
    const days = [1, 3, 5, 7, 9, 11, 13];
    const ledger = run(days.map((day) => review(noon(day))));
    expect(ledger.at(-1)).toMatchObject({ milestones: ['dias-7'], grants: ['lenco-viagem'] });
    expect(totals(ledger).seeds).toBe(3 + 20);
    const again = record(ledger, review(noon(13))).ledger.at(-1);
    expect(again).toMatchObject({ milestones: [] });
  });
});

describe('item de cultura', () => {
  it('sai na oitava lição diferente do curso, uma vez', () => {
    const ledger = run(Array.from({ length: 9 }, (_, i) => lesson(`c${i}`, noon(1))));
    expect(ledger.map((e) => ('grants' in e ? e.grants.join() : ''))).toEqual([
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'penas-outono',
      '',
    ]);
  });
});

describe('unidade com as lições publicadas', () => {
  const published = (lessons: string[]): StudyContext => ({
    ...context,
    units: [{ id: 'en-pre-a1-u01', course: 'en', lessons }],
  });

  it.each([
    ['repetindo uma lição', 'a'],
    ['fazendo outra lição', 'fora'],
  ])('lição retirada não impede o bônus, que sai %s uma única vez', (_label, next) => {
    let ledger = run([lesson('a', noon(1)), lesson('b', noon(1))], published(['a', 'b', 'c']));
    ledger = record(ledger, lesson(next, noon(2)), published(['a', 'b'])).ledger;
    expect(ledger.at(-1)).toMatchObject({
      completedUnitId: 'en-pre-a1-u01',
      grants: ['oculos-leitura'],
    });
    ledger = record(ledger, lesson('a', noon(3)), published(['a', 'b'])).ledger;
    ledger = record(ledger, lesson('d', noon(3)), published(['a', 'b', 'd'])).ledger;
    expect(ledger.filter((e) => e.kind === 'lesson' && e.completedUnitId)).toHaveLength(1);
  });

  it('unidade sem lição publicada não se completa', () => {
    const ledger = run([lesson('a', noon(1))], published([]));
    expect(ledger[0]).not.toHaveProperty('completedUnitId');
  });
});

describe('id já usado por outro tipo', () => {
  it('é conflito e não grava', () => {
    const event = lesson('a', noon(1));
    const ledger = run([event]);
    const other = { ...review(noon(1)), eventId: event.eventId };
    expect(recordStudy(ledger, other, context)).toEqual({ ok: false, reason: 'conflict' });
  });
});

describe('dias de estudo e meta semanal', () => {
  it('contam uma vez por dia local e não somem com a troca de fuso', () => {
    const ledger = run([review('2026-03-02T02:00:00Z'), review('2026-03-02T04:00:00Z')]);
    expect(studyDays(ledger)).toEqual(['2026-03-01', '2026-03-02']);
    const moved = record(ledger, review(noon(5)), { ...context, timeZone: 'Asia/Tokyo' });
    expect(studyDays(moved.ledger)).toEqual(['2026-03-01', '2026-03-02', '2026-03-06']);
  });

  it('a semana vai de segunda a domingo', () => {
    const days = ['2026-03-01', '2026-03-02', '2026-03-08', '2026-03-09'];
    expect(weekProgress(days, '2026-03-08', 2)).toEqual({ days: 2, goal: 2, reached: true });
    expect(weekProgress(days, '2026-03-09', 3)).toEqual({ days: 1, goal: 3, reached: false });
  });
});

describe('conquistas', () => {
  it('mostra as três mais próximas ainda não alcançadas', () => {
    expect(nextAchievements([])).toHaveLength(3);
    const ledger = run([lesson('a', noon(1))]);
    const next = nextAchievements(ledger);
    expect(next).toHaveLength(3);
    expect(next.map((a) => a.id)).not.toContain('primeira-licao');
    expect(next.every((a) => a.current < a.target)).toBe(true);
    const ratios = next.map((a) => a.current / a.target);
    expect(ratios).toEqual([...ratios].sort((a, b) => b - a));
  });

  it('usa só o que está no livro', () => {
    const list = achievementList(run([lesson('a', noon(1)), lesson('b', noon(2))]));
    const get = (key: string) => list.find((a) => a.id === key);
    expect(get('primeira-unidade')).toMatchObject({ current: 1, target: 1, unlocked: true });
    expect(get('cinco-licoes')).toMatchObject({ current: 2, unlocked: false });
    expect(get('sete-dias')).toMatchObject({ current: 2, unlocked: false });
  });
});
