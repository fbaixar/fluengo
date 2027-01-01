// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lessonResult, resumeSession } from '@fluengo/learning';
import { lesson, version } from '../testing/lesson.ts';
import { Completion } from './Completion.tsx';

import { shareAchievement } from './share.ts';
vi.mock('./share.ts', () => ({ shareAchievement: vi.fn() }));
afterEach(cleanup);

describe('conclusão da lição', () => {
  it('compartilha só o título, curso, XP e acertos disponíveis', async () => {
    const xp = Promise.resolve(12);
    render(
      <MemoryRouter>
        <Completion
          courseLabel="Inglês - Pré-A1"
          lesson={lesson}
          xp={xp}
          result={lessonResult(lesson, resumeSession(lesson, version, undefined))}
          saved
          courseHref="/curso/en"
          nextHref={undefined}
          guard={(act) => () => act()}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar minha conquista' }));
    expect(shareAchievement).toHaveBeenCalledWith(
      lesson.title,
      'Inglês - Pré-A1',
      xp,
      undefined,
      expect.any(Promise),
    );
    await screen.findByRole('img', { name: /12 XP/ });
  });
  it('leva o Flui embutido: a conexão pode ter caído no meio da lição', () => {
    const { container } = render(
      <MemoryRouter>
        <Completion
          courseLabel="Inglês - Pré-A1"
          result={lessonResult(lesson, resumeSession(lesson, version, undefined))}
          lesson={lesson}
          saved
          courseHref="/curso/en"
          nextHref={undefined}
          guard={(act) => () => act()}
        />
      </MemoryRouter>,
    );
    const sources = [...container.querySelectorAll('.flui img')].map((img) =>
      img.getAttribute('src'),
    );
    expect(sources.length).toBeGreaterThan(0);
    for (const src of sources) expect(src).toMatch(/^data:image\/webp/);
  });
});
