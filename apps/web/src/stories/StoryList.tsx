import { copy } from '../language/messages/stories.ts';
import type { StorySummary } from '@fluengo/contracts';
import {
  audienceHtmlLang,
  courseIdFromPrefix,
  targetHtmlLang,
  type CourseLike,
} from '../language/course.ts';
import { levelName } from './levels.ts';
import { Title } from './Title.tsx';
import './stories.css';

interface Props {
  /** Na ordem em que devem aparecer (a da API é a ordem de estudo). */
  stories: readonly StorySummary[];
  /** Curso da lista; sem ele, cada história usa o prefixo do próprio id como último recurso. */
  course?: CourseLike;
  onOpen: (storyId: string) => void;
}

export function StoryList({ stories, course, onOpen }: Props) {
  return (
    <main className="st-screen">
      <Title focus={false}>{copy().historias}</Title>
      {stories.length === 0 ? (
        <p>{copy().aindaNaoHaHistoriasNesteCurso}</p>
      ) : (
        <ul className="st-list">
          {stories.map((story) => {
            const storyCourse = course ?? courseIdFromPrefix(story.id) ?? 'en';
            return (
              <li key={story.id}>
                <button type="button" className="st-card" onClick={() => onOpen(story.id)}>
                  <span className="st-meta">
                    {levelName[story.level]} · {story.minutes} min
                  </span>
                  <strong lang={targetHtmlLang(storyCourse)}>{story.title.target}</strong>
                  <span lang={audienceHtmlLang(storyCourse)}>{story.title.pt}</span>
                  <span className="st-muted" lang={audienceHtmlLang(storyCourse)}>
                    {story.summary}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
