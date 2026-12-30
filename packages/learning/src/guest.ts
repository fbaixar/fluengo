// O que dá para fazer sem conta. O site, o app e o servidor seguem a mesma lista.
import { learningConfig, type LearningConfig } from './config.ts';

interface CourseLessons {
  units: readonly { lessons: readonly { id: string }[] }[];
}

/** As lições abertas ao visitante: as primeiras do curso, na ordem da trilha. */
export const guestLessonIds = (
  course: CourseLessons,
  config: LearningConfig = learningConfig,
): string[] =>
  course.units
    .flatMap((unit) => unit.lessons.map((lesson) => lesson.id))
    .slice(0, config.guest.lessonsPerCourse);
