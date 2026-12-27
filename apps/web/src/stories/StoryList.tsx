import type { StorySummary } from '@fluengo/contracts';
import { levelName } from './levels.ts';
import { Title } from './Title.tsx';
import './stories.css';

interface Props {
  /** Na ordem em que devem aparecer (a da API é a ordem de estudo). */
  stories: readonly StorySummary[];
  onOpen: (storyId: string) => void;
}

/** O idioma do texto estrangeiro vem do prefixo do id, que é o do curso. */
const language = (id: string) => (id.startsWith('es-CO') ? 'es-CO' : 'en');

export function StoryList({ stories, onOpen }: Props) {
  return (
    <main className="st-screen">
      <Title focus={false}>Histórias</Title>
      {stories.length === 0 ? (
        <p>Ainda não há histórias neste curso. Volte em breve!</p>
      ) : (
        <ul className="st-list">
          {stories.map((story) => (
            <li key={story.id}>
              <button type="button" className="st-card" onClick={() => onOpen(story.id)}>
                <span className="st-meta">
                  {levelName[story.level]} · {story.minutes} min
                </span>
                <strong lang={language(story.id)}>{story.title.target}</strong>
                <span>{story.title.pt}</span>
                <span className="st-muted">{story.summary}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
