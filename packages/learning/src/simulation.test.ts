// 100 dias simulados. `SIMULACAO=1 npx vitest run simulation` imprime a tabela para o dono.
import {
  fluiStageSchema,
  type CourseId,
  type FluiStage,
  type LedgerEntry,
} from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { addDays } from './calendar.ts';
import { buy, feed, fluiState } from './flui.ts';
import { recordStudy, studyDays, totals, type StudyContext, type StudyEvent } from './progress.ts';
import { shopCatalog } from './shop.ts';
import { stageRank } from './stage.ts';

interface Profile {
  /** Currículo previsto em docs/curriculo: 10 unidades de 4 lições por curso. */
  courses: CourseId[];
  studies: (day: number) => boolean;
  newLessons: number;
  repeats: number;
  reviews: number;
  story: (day: number) => boolean;
}

const light: Profile = {
  courses: ['en'],
  studies: (day) => [0, 1, 3, 4].includes(day % 7),
  newLessons: 1,
  repeats: 0,
  reviews: 5,
  story: (day) => day % 14 === 0,
};
const intense: Profile = {
  courses: ['en', 'es-CO'],
  studies: () => true,
  newLessons: 2,
  repeats: 3,
  reviews: 20,
  story: () => true,
};

const slug: Record<CourseId, string> = {
  en: 'en',
  'es-CO': 'es-co',
  'en-es': 'en-es',
  'pt-BR': 'pt-br',
  'en-it': 'en-it',
  'es-it': 'es-it',
  'pt-it': 'pt-it',
  'es-en': 'es-en',
  'pt-en': 'pt-en',
  it: 'it',
  'it-es': 'it-es',
  'it-en': 'it-en',
};
const planned = (course: CourseId) =>
  ['pre-a1-u01', 'pre-a1-u02', 'pre-a1-u03', 'pre-a1-u04']
    .concat(['a1-u01', 'a1-u02', 'a1-u03', 'a1-u04', 'a1-u05', 'a1-u06'])
    .map((unit) => {
      const id = `${slug[course]}-${unit}`;
      return { id, course, lessons: [1, 2, 3, 4].map((n) => `${id}-l0${n}`) };
    });

/** A cada dia: estuda, compra um lanche por semana e depois o que couber, do mais barato. */
function simulate(profile: Profile) {
  const units = profile.courses.flatMap(planned);
  const context: StudyContext = { timeZone: 'America/Sao_Paulo', units, items: shopCatalog };
  // Com dois cursos, as lições se alternam.
  const lessons = profile.courses
    .flatMap((course) =>
      planned(course)
        .flatMap((u) => u.lessons)
        .map((id, order) => ({ id, course, order })),
    )
    .sort((a, b) => a.order - b.order);
  let ledger: LedgerEntry[] = [];
  let next = 0;
  let stories = 0;
  let event = 0;
  let previousXp = 0;
  const stageDay: Partial<Record<FluiStage, number>> = {};
  const checkpoints: Record<number, { xp: number; bought: number; earned: number }> = {};
  let bought = 0;
  let meals = 0;

  for (let day = 0; day < 100; day++) {
    const occurredAt = `${addDays('2026-03-02', day)}T15:00:00Z`;
    const add = (data: Record<string, string>) => {
      const study = { eventId: `e${event++}`, occurredAt, ...data } as StudyEvent;
      const result = recordStudy(ledger, study, context);
      if (result.ok) ledger = result.ledger;
    };
    if (profile.studies(day)) {
      for (let i = 0; i < profile.newLessons && next < lessons.length; i++) {
        const lesson = lessons[next++]!;
        add({ kind: 'lesson', course: lesson.course, lessonId: lesson.id });
      }
      for (let i = 0; i < profile.repeats && next > 0; i++) {
        add({ kind: 'lesson', course: lessons[0]!.course, lessonId: lessons[0]!.id });
      }
      for (let i = 0; i < profile.reviews; i++) {
        add({ kind: 'review', course: profile.courses[0]!, itemId: `i${i}` });
      }
      // 10 histórias previstas por curso.
      if (profile.story(day) && stories < 10 * profile.courses.length) {
        add({ kind: 'story', course: profile.courses[0]!, storyId: `h${stories++}` });
      }
    }

    const request = (itemId: string) => ({ eventId: `p${event++}`, itemId, occurredAt });
    if (day % 7 === 6) {
      const meal = buy(ledger, request('mirtilos'));
      if (meal.ok) {
        const fed = feed(meal.ledger, request('mirtilos'));
        if (fed.ok) [ledger, meals] = [fed.ledger, meals + 1];
      }
    }
    const price = { lanche: 0, refeicao: 1, comum: 2, especial: 3, raro: 4 };
    const wanted = shopCatalog
      .filter((item) => item.category !== 'comida' && item.price)
      .sort((a, b) => price[a.price!] - price[b.price!]);
    for (const item of wanted) {
      const result = buy(ledger, request(item.id));
      if (result.ok) [ledger, bought] = [result.ledger, bought + 1];
    }

    const state = fluiState(ledger);
    expect(state.seeds).toBeGreaterThanOrEqual(0);
    expect(state.xp).toBeGreaterThanOrEqual(previousXp);
    previousXp = state.xp;
    for (const stage of fluiStageSchema.options.slice(1, stageRank(state.stage) + 1)) {
      stageDay[stage] ??= day + 1;
    }
    if ([6, 29, 59, 99].includes(day)) {
      const earned = ledger.flatMap((e) => ('grants' in e ? e.grants : [])).length;
      checkpoints[day + 1] = { xp: state.xp, bought, earned };
    }
  }
  return {
    stageDay,
    checkpoints,
    meals,
    days: studyDays(ledger).length,
    seeds: totals(ledger).seeds,
  };
}

describe('100 dias simulados', () => {
  it.each([
    ['leve', light],
    ['intenso', intense],
  ])('uso %s', (label, profile) => {
    const result = simulate(profile);
    if (process.env.SIMULACAO) process.stdout.write(`${label} ${JSON.stringify(result)}\n`);
    expect(result.stageDay.filhote).toBe(1);
    expect(result.checkpoints[100]!.bought).toBeGreaterThan(0);
    expect(result.days).toBe(label === 'leve' ? 58 : 100);
    expect(result).toEqual(simulate(profile));
  });
});
