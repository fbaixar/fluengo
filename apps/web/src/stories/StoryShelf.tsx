import type { StorySummary } from '@fluengo/contracts';
import { useState } from 'react';
import { useSession } from '../data/session.tsx';
import { PauseButton } from '../living/PauseButton.tsx';
import { useHiddenTab, useNearChildren } from '../living/useAmbient.ts';
import { StoryCard } from './StoryCard.tsx';
import { markStoryOpened, storyState } from './reading.ts';
import './stories.css';
import './story-shelf.css';
import { Title } from './Title.tsx';

interface Props {
  /** Na ordem em que devem aparecer (a da API é a ordem de estudo). */
  stories: readonly StorySummary[];
  onOpen: (storyId: string) => void;
}

/** Estante viva: capas com cenário próprio, estado de leitura escrito e movimento que pausa. */
export function StoryShelf({ stories, onOpen }: Props) {
  const { source } = useSession();
  const [paused, setPaused] = useState(false);
  const hidden = useHiddenTab();
  const key = stories.map((story) => story.id).join('|');
  const listRef = useNearChildren<HTMLUListElement>(key);
  const classes = ['st-screen', 'st-shelf-screen', paused ? 'still living-still' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <main className={classes} data-hidden={hidden ? '' : undefined}>
      <div className="st-shelf__bar">
        <Title focus={false}>Histórias</Title>
        <PauseButton paused={paused} onToggle={() => setPaused((value) => !value)} />
      </div>
      {stories.length === 0 ? (
        <p>Ainda não há histórias neste curso. Volte em breve!</p>
      ) : (
        <ul ref={listRef} className="st-list st-shelf">
          {stories.map((story, index) => (
            <li key={story.id} className="st-shelf__item" data-ambient="">
              <StoryCard
                story={story}
                state={storyState(source.owner, story.id)}
                index={index}
                onOpen={(id) => {
                  markStoryOpened(source.owner, id);
                  onOpen(id);
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
