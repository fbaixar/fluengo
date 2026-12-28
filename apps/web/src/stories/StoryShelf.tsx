import type { StorySummary } from '@fluengo/contracts';
import { useEffect, useRef, useState } from 'react';
import { useSession } from '../data/session.tsx';
import { courseIdFromPrefix, type CourseLike } from '../language/course.ts';
import { PauseButton } from '../living/PauseButton.tsx';
import { useHiddenTab, useNearChildren } from '../living/useAmbient.ts';
import { copy } from '../language/messages/stories.ts';
import { StoryCard } from './StoryCard.tsx';
import { markStoryOpened, storyState } from './reading.ts';
import './stories.css';
import './story-shelf.css';
import { Title } from './Title.tsx';

interface Props {
  /** Na ordem em que devem aparecer (a da API é a ordem de estudo). */
  stories: readonly StorySummary[];
  /** Curso da lista; sem ele, cada história usa o prefixo do próprio id como último recurso. */
  course?: CourseLike | undefined;
  onOpen: (storyId: string) => void;
}

const courseOf = (course: CourseLike | undefined, storyId: string) =>
  courseIdFromPrefix(storyId) ?? (typeof course === 'string' ? course : 'en');

/** Estante viva: capas com cenário próprio, estado de leitura escrito e movimento que pausa. */
export function StoryShelf({ stories, course, onOpen }: Props) {
  const { source } = useSession();
  const [paused, setPaused] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hidden = useHiddenTab();
  const key = stories.map((story) => story.id).join('|');
  const listRef = useNearChildren<HTMLUListElement>(key);
  useEffect(() => {
    let moving = false;
    const onScroll = () => {
      if (!moving) {
        moving = true;
        setScrolling(true);
      }
      clearTimeout(scrollTimer.current);
      scrollTimer.current = setTimeout(() => {
        moving = false;
        setScrolling(false);
      }, 140);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      clearTimeout(scrollTimer.current);
    };
  }, []);
  const classes = [
    'st-screen',
    'st-shelf-screen',
    paused ? 'still' : '',
    paused ? 'living-still' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <main
      className={classes}
      data-hidden={hidden ? '' : undefined}
      data-scrolling={scrolling ? '' : undefined}
    >
      <div className="st-shelf__bar">
        <Title focus={false}>{copy().historias}</Title>
        <PauseButton paused={paused} onToggle={() => setPaused((value) => !value)} />
      </div>
      {stories.length === 0 ? (
        <p>{copy().aindaNaoHaHistoriasNesteCurso}</p>
      ) : (
        <ul ref={listRef} className="st-list st-shelf">
          {stories.map((story, index) => {
            const storyCourse = courseOf(course, story.id);
            return (
              <li key={story.id} className="st-shelf__item" data-ambient="">
                <StoryCard
                  story={story}
                  course={course}
                  state={storyState(source.owner, storyCourse, story.id)}
                  index={index}
                  onOpen={(id) => {
                    markStoryOpened(source.owner, courseOf(course, id), id);
                    onOpen(id);
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
