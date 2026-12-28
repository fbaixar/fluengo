import type { StorySummary } from '@fluengo/contracts';
import { levelName } from './levels.ts';
import { StoryCover } from './StoryCover.tsx';
import type { StoryState } from './reading.ts';

export const storyStateLabel: Record<StoryState, string> = {
  new: 'Nova',
  reading: 'Em andamento',
  read: 'Lida',
};

interface Props {
  story: StorySummary;
  state: StoryState;
  index: number;
  onOpen: (storyId: string) => void;
}

/** O idioma do texto estrangeiro vem do prefixo do id, que é o do curso. */
const language = (id: string) => (id.startsWith('es-CO') ? 'es-CO' : 'en');

export function StoryCard({ story, state, index, onOpen }: Props) {
  return (
    <button
      type="button"
      className="st-card st-card--living"
      data-state={state}
      onClick={() => onOpen(story.id)}
    >
      <StoryCover storyId={story.id} index={index} />
      <span className="st-card__body">
        <span className="st-card__top">
          <span className="st-meta">
            {levelName[story.level]} · {story.minutes} min
          </span>
          <span className="st-state" data-state={state}>
            {storyStateLabel[state]}
          </span>
        </span>
        <strong lang={language(story.id)}>{story.title.target}</strong>
        <span className="st-card__pt">{story.title.pt}</span>
        <span className="st-muted">{story.summary}</span>
      </span>
    </button>
  );
}
