import type { StorySummary } from '@fluengo/contracts';
import { StoryShelf } from './StoryShelf.tsx';

interface Props {
  /** Na ordem em que devem aparecer (a da API é a ordem de estudo). */
  stories: readonly StorySummary[];
  onOpen: (storyId: string) => void;
}

export function StoryList({ stories, onOpen }: Props) {
  return <StoryShelf stories={stories} onOpen={onOpen} />;
}
