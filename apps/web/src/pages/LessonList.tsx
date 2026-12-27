// Lista simples das unidades e lições. A trilha pela floresta entra no lugar deste componente,
// com as mesmas propriedades.
import type { CourseDetail } from '@fluengo/contracts';
import { Link } from 'react-router';
import { Icon } from '../ui/Icon.tsx';
import { levelName } from './levels.ts';

export interface LessonListProps {
  courseId: string;
  units: CourseDetail['units'];
  completedIds: readonly string[];
  currentId?: string | undefined;
}

export function LessonList({ courseId, units, completedIds, currentId }: LessonListProps) {
  return (
    <section aria-label="Unidades e lições">
      {units.map((unit) => (
        <div className="unit" key={unit.id}>
          <small>
            {levelName[unit.level]} · Unidade {unit.order}
          </small>
          <h2>{unit.title}</h2>
          <div className="list">
            {unit.lessons.map((lesson) => {
              const done = completedIds.includes(lesson.id);
              return (
                <Link
                  key={lesson.id}
                  to={`/curso/${courseId}/licao/${lesson.id}`}
                  aria-current={lesson.id === currentId ? 'step' : undefined}
                >
                  <div className="badge" aria-hidden="true">
                    {done ? '✓' : lesson.order}
                  </div>
                  <span>
                    {lesson.title}
                    <p>
                      {done ? 'Concluída · ' : ''}
                      {lesson.minutes} min
                    </p>
                  </span>
                  <Icon name="arrow" />
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
