// @vitest-environment jsdom
import type { Story, StorySummary } from '@fluengo/contracts';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeDetail } from '../progress/testing.ts';
import { StoryList } from './StoryList.tsx';
import { StoryReader, type Speak } from './StoryReader.tsx';

const storyOf = (course: 'en-es' | 'pt-BR'): Story => ({
  id: `${course}-story-teste`,
  course,
  level: 'pre-a1',
  fromUnitId: `${course}-pre-a1-u01`,
  title: { target: 'Oi', pt: 'Hola' },
  summary: 'Uma história.',
  minutes: 2,
  review: 'draft',
  characters: [{ id: 'ana', name: 'Ana', role: 'amiga' }],
  glossary: [{ target: 'Oi', pt: 'Hola' }],
  scenes: [
    {
      id: 'c01',
      lines: [{ speaker: 'ana', target: 'Oi!', pt: '¡Hola!' }],
    },
  ],
});

afterEach(cleanup);

describe('histórias com os dados do curso', () => {
  it('a lista marca título e tradução no idioma certo em pt-BR e en-es', () => {
    const summary = (id: string): StorySummary => ({
      id,
      level: 'pre-a1',
      fromUnitId: `${id}-u01`,
      title: { target: 'Oi', pt: 'Hola' },
      summary: 'Uma história.',
      minutes: 2,
      review: 'draft',
    });
    for (const [id, targetLang, audienceLang] of [
      ['pt-BR', 'pt-BR', 'es-CO'],
      ['en-es', 'en', 'es-CO'],
      ['en', 'en', 'pt-BR'],
      ['es-CO', 'es-CO', 'pt-BR'],
    ] as const) {
      const { unmount } = render(
        <StoryList
          stories={[summary(`${id}-story-teste`)]}
          course={makeDetail(id).course}
          onOpen={() => {}}
        />,
      );
      expect(screen.getByText('Oi').getAttribute('lang')).toBe(targetLang);
      expect(screen.getByText('Hola').getAttribute('lang')).toBe(audienceLang);
      unmount();
    }
  });

  it.each([
    ['pt-BR', 'pt-BR', 'es-CO', 'português'],
    ['en-es', 'en', 'es-CO', 'inglês'],
  ] as const)(
    'a leitura de %s anuncia o texto, a tradução e a voz',
    (id, targetLang, audienceLang, voiceLanguage) => {
      const story = storyOf(id);
      const speak = vi.fn<Speak>((_text, _course, done) => {
        done(false);
        return () => {};
      });
      render(
        <StoryReader
          story={story}
          courseInfo={makeDetail(id).course}
          speak={speak}
          onComplete={vi.fn()}
          onExit={vi.fn()}
        />,
      );
      expect(document.querySelector('.st-meta')?.getAttribute('lang')).toBe(targetLang);
      expect(screen.getByText('Hola').getAttribute('lang')).toBe(audienceLang);
      const phrase = screen.getByRole('button', { name: /Oi!/ });
      expect(phrase.querySelector('span')?.getAttribute('lang')).toBe(targetLang);
      fireEvent.click(phrase);
      expect(screen.getByText('¡Hola!').getAttribute('lang')).toBe(audienceLang);
      fireEvent.click(screen.getByRole('button', { name: /Ouvir fala 1/ }));
      expect(speak).toHaveBeenCalled();
      expect(speak.mock.calls[0]![1]).toMatchObject({ locale: id === 'pt-BR' ? 'pt-BR' : 'en-US' });
      expect(screen.getByRole('alert').textContent).toContain(`voz em ${voiceLanguage} instalada`);
      expect(screen.getByRole('alert').querySelector('span')?.getAttribute('lang')).toBe(
        targetLang,
      );
    },
  );
});
