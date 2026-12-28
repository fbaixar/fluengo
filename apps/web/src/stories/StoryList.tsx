import type { StorySummary } from '@fluengo/contracts';
import type { CourseLike } from '../language/course.ts';
import { StoryShelf } from './StoryShelf.tsx';

interface Props {
  /** Na ordem em que devem aparecer (a da API é a ordem de estudo). */
  stories: readonly StorySummary[];
  /** Curso da lista; sem ele, cada história usa o prefixo do próprio id como último recurso. */
  course?: CourseLike | undefined;
  onOpen: (storyId: string) => void;
}

export function StoryList({ stories, course, onOpen }: Props) {
  return <StoryShelf stories={stories} course={course} onOpen={onOpen} />;
}
