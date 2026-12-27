import type { CourseDetail, Lesson, LessonResponse, Step } from '@fluengo/contracts';
import { sampleSteps } from '@fluengo/contracts/fixtures';

export const version = 'a'.repeat(64);

export const makeLesson = (...names: (keyof typeof sampleSteps)[]): Lesson => ({
  id: 'en-pre-a1-u01-l01',
  unitId: 'en-pre-a1-u01',
  order: 1,
  title: 'Oi e tchau',
  goal: 'Cumprimentar e se despedir.',
  minutes: 4,
  review: 'draft',
  vocabulary: [],
  steps: (names.length
    ? names.map((name) => sampleSteps[name])
    : Object.values(sampleSteps)) as Step[],
});

export const lesson = makeLesson();
export const lessonResponse: LessonResponse = { lesson, version };

export const courseDetail: CourseDetail = {
  course: { id: 'en', title: 'Inglês', from: 'pt-BR', locale: 'en-US', levels: ['pre-a1'] },
  units: [
    {
      id: lesson.unitId,
      course: 'en',
      level: 'pre-a1',
      order: 1,
      title: 'Primeiras conversas',
      goal: 'Cumprimentar e se apresentar.',
      lessons: [
        { id: lesson.id, order: 1, title: 'Oi e tchau', goal: 'x', minutes: 4, review: 'draft' },
        {
          id: 'en-pre-a1-u01-l02',
          order: 2,
          title: 'Meu nome',
          goal: 'y',
          minutes: 5,
          review: 'draft',
        },
      ],
    },
  ],
};
