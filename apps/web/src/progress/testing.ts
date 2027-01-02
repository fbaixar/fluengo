import type {
  CourseDetail,
  CourseId,
  Level,
  ProgressResponse,
  ProgressSummary,
} from '@fluengo/contracts';

type LessonSeed = { level: Level; unit: number; count: number };

/** Curso de teste com unidades nos dois níveis, Pré-A1 antes do A1. */
export function makeDetail(course: CourseId = 'en'): CourseDetail {
  const title: Record<CourseId, string> = {
    en: 'Inglês',
    'es-CO': 'Espanhol colombiano',
    'en-es': 'Inglês para quem fala espanhol',
    'pt-BR': 'Português para quem fala espanhol',
    'es-en': 'Spanish',
    'pt-en': 'Portuguese',
    it: 'Italiano',
    'it-es': 'Italiano',
    'en-it': 'Inglese',
    'es-it': 'Spagnolo',
    'pt-it': 'Portoghese',
    'it-en': 'Italian',
  };
  const from: Record<CourseId, 'pt-BR' | 'es-CO' | 'en-US' | 'it-IT'> = {
    en: 'pt-BR',
    'es-CO': 'pt-BR',
    'en-es': 'es-CO',
    'pt-BR': 'es-CO',
    'es-en': 'en-US',
    'pt-en': 'en-US',
    it: 'pt-BR',
    'it-es': 'es-CO',
    'en-it': 'it-IT',
    'es-it': 'it-IT',
    'pt-it': 'it-IT',
    'it-en': 'en-US',
  };
  const locale: Record<CourseId, 'en-US' | 'es-CO' | 'pt-BR' | 'it-IT'> = {
    en: 'en-US',
    'es-CO': 'es-CO',
    'en-es': 'en-US',
    'pt-BR': 'pt-BR',
    'es-en': 'es-CO',
    'pt-en': 'pt-BR',
    it: 'it-IT',
    'it-es': 'it-IT',
    'en-it': 'en-US',
    'es-it': 'es-CO',
    'pt-it': 'pt-BR',
    'it-en': 'it-IT',
  };
  const seeds: LessonSeed[] = [
    { level: 'pre-a1', unit: 1, count: 2 },
    { level: 'pre-a1', unit: 2, count: 2 },
    { level: 'a1', unit: 1, count: 2 },
  ];
  return {
    course: {
      id: course,
      title: title[course],
      from: from[course],
      locale: locale[course],
      levels: ['pre-a1', 'a1'],
    },
    units: seeds.map(({ level, unit, count }, index) => ({
      id: `${course}-${level}-u0${unit}`,
      course,
      level,
      order: index + 1,
      title: `Unidade ${unit} de ${level}`,
      goal: 'Praticar.',
      lessons: Array.from({ length: count }, (_, lesson) => ({
        id: `${course}-${level}-u0${unit}-l0${lesson + 1}`,
        order: lesson + 1,
        title: `Lição ${unit}.${lesson + 1}`,
        goal: 'Praticar.',
        minutes: 4,
        review: 'draft' as const,
      })),
    })),
  };
}

export const enDetail = makeDetail('en');
export const esDetail = makeDetail('es-CO');

const lessonsOf = (detail: CourseDetail, level?: Level) =>
  detail.units
    .filter((unit) => !level || unit.level === level)
    .flatMap((unit) => unit.lessons.map((lesson) => lesson.id));

export const NEW_ACHIEVEMENTS: ProgressResponse['nextAchievements'] = [
  { id: 'primeira-licao', title: 'Primeira lição', current: 0, target: 1 },
  { id: 'cinco-licoes', title: '5 lições', current: 0, target: 5 },
  { id: 'vinte-licoes', title: '20 lições', current: 0, target: 20 },
];

export const MID_ACHIEVEMENTS: ProgressResponse['nextAchievements'] = [
  { id: 'cinco-licoes', title: '5 lições', current: 3, target: 5 },
  { id: 'tres-dias', title: '3 dias de estudo', current: 2, target: 3 },
  { id: 'primeira-unidade', title: 'Primeira unidade', current: 0, target: 1 },
];

export function makeProgress(overrides: Partial<ProgressResponse> = {}): ProgressResponse {
  return {
    course: 'en',
    level: 'pre-a1',
    xp: 0,
    studyDays: 0,
    weeklyGoal: 3,
    daysThisWeek: 0,
    completedLessonIds: [],
    nextAchievements: NEW_ACHIEVEMENTS,
    ...overrides,
  };
}

export function makeSummary(
  courses: readonly ProgressResponse[] = [makeProgress()],
  overrides: Partial<ProgressSummary> = {},
): ProgressSummary {
  return {
    xp: 0,
    seeds: 0,
    studyDays: 0,
    daysThisWeek: 0,
    stage: 'ovo',
    ...overrides,
    courses: [...courses],
  };
}

/** Alguém que começou agora, ainda sem lição concluída. */
export const newSummary = makeSummary([makeProgress()], {
  xp: 0,
  seeds: 0,
  studyDays: 0,
  daysThisWeek: 0,
  stage: 'ovo',
});

/** Meio do curso: 3 de 4 lições do Pré-A1 feitas, A1 ainda por começar. */
export const midProgress = makeProgress({
  level: 'pre-a1',
  xp: 70,
  studyDays: 12,
  weeklyGoal: 4,
  daysThisWeek: 2,
  completedLessonIds: lessonsOf(enDetail, 'pre-a1').slice(0, 3),
  nextAchievements: MID_ACHIEVEMENTS,
});

export const midSummary = makeSummary([midProgress], {
  xp: 95,
  seeds: 35,
  studyDays: 12,
  daysThisWeek: 2,
  stage: 'filhote',
});

/** Tudo concluído no curso de inglês e todas as conquistas feitas. */
export const doneProgress = makeProgress({
  level: 'a1',
  xp: 520,
  studyDays: 30,
  weeklyGoal: 5,
  daysThisWeek: 5,
  completedLessonIds: lessonsOf(enDetail),
  nextAchievements: [],
});

export const doneSummary = makeSummary([doneProgress], {
  xp: 640,
  seeds: 260,
  studyDays: 30,
  daysThisWeek: 5,
  stage: 'adulto',
});

/** O outro curso, com números próprios, mas os mesmos dias da pessoa. */
export const otherProgress = makeProgress({
  course: 'es-CO',
  level: 'pre-a1',
  xp: 15,
  studyDays: 12,
  weeklyGoal: 5,
  daysThisWeek: 2,
  completedLessonIds: lessonsOf(esDetail, 'pre-a1').slice(0, 1),
  nextAchievements: [
    { id: 'cinco-licoes', title: '5 lições', current: 1, target: 5 },
    { id: 'primeira-unidade', title: 'Primeira unidade', current: 0, target: 1 },
    { id: 'tres-dias', title: '3 dias de estudo', current: 2, target: 3 },
  ],
});

export const twoCoursesSummary = makeSummary([midProgress, otherProgress], {
  xp: 95,
  seeds: 35,
  studyDays: 12,
  daysThisWeek: 2,
  stage: 'filhote',
});
