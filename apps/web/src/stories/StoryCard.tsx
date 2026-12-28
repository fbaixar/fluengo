import type { StorySummary } from '@fluengo/contracts';
import {
  audienceHtmlLang,
  courseIdFromPrefix,
  targetHtmlLang,
  type CourseLike,
} from '../language/course.ts';
import { copy } from '../language/messages/stories.ts';
import { levelName } from './levels.ts';
import { StoryCover } from './StoryCover.tsx';
import type { StoryState } from './reading.ts';

export const storyStateLabel: Record<StoryState, string> = {
  get new() {
    return copy().estadoNova;
  },
  get reading() {
    return copy().estadoLendo;
  },
  get read() {
    return copy().estadoLida;
  },
};

interface Props {
  story: StorySummary;
  /** Curso da lista; sem ele, o prefixo do id da história é o último recurso. */
  course?: CourseLike | undefined;
  state: StoryState;
  index: number;
  onOpen: (storyId: string) => void;
}

export function StoryCard({ story, course, state, index, onOpen }: Props) {
  const storyCourse = course ?? courseIdFromPrefix(story.id) ?? 'en';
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
        <strong lang={targetHtmlLang(storyCourse)}>{story.title.target}</strong>
        <span className="st-card__pt" lang={audienceHtmlLang(storyCourse)}>
          {story.title.pt}
        </span>
        <span className="st-muted" lang={audienceHtmlLang(storyCourse)}>
          {story.summary}
        </span>
      </span>
    </button>
  );
}
