// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { lesson } from '../testing/lesson.ts';
import { Completion } from './Completion.tsx';

afterEach(cleanup);

describe('conclusão da lição', () => {
  it('leva o Flui embutido: a conexão pode ter caído no meio da lição', () => {
    const { container } = render(
      <MemoryRouter>
        <Completion
          lesson={lesson}
          xp={20}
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
