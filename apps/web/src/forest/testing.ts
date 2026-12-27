import type { CourseDetail } from '@fluengo/contracts';

/** Curso inventado para testes, com a quantidade de unidades que o caso pedir. */
export function courseDetail(unitCount: number, lessonCount = 4): CourseDetail {
  return {
    course: {
      id: 'en',
      title: 'Curso de teste',
      from: 'pt-BR',
      locale: 'en-US',
      levels: ['pre-a1'],
    },
    units: Array.from({ length: unitCount }, (_, u) => ({
      id: `unidade-${u + 1}`,
      course: 'en' as const,
      level: 'pre-a1' as const,
      order: u + 1,
      title: `Unidade inventada ${u + 1}`,
      goal: 'Testar a trilha.',
      lessons: Array.from({ length: lessonCount }, (_, l) => ({
        id: `u${u + 1}-l${l + 1}`,
        order: l + 1,
        title: `Lição ${u + 1}.${l + 1}`,
        goal: 'Testar.',
        minutes: 4,
        review: 'draft' as const,
      })),
    })),
  };
}
