// @vitest-environment jsdom
import { placementStartResponseSchema } from '@fluengo/contracts';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeDetail } from '../progress/testing.ts';
import { PlacementTest } from './PlacementTest.tsx';

const attemptId = '11111111-1111-4111-8111-111111111111';

afterEach(cleanup);

describe('PlacementTest com os dados do curso', () => {
  it.each([
    ['pt-BR', 'es-CO', 'pt-BR'],
    ['en-es', 'es-CO', 'en'],
    ['en', 'pt-BR', 'en'],
    ['es-CO', 'pt-BR', 'es-CO'],
  ] as const)('%s: pergunta em %s e alternativas em %s', async (id, audienceLang, targetLang) => {
    const detail = makeDetail(id);
    const question = placementStartResponseSchema.parse({
      attemptId,
      number: 1,
      question: {
        questionId: `${id}-q1`,
        prompt: '¿Cómo estás?',
        options: [
          { id: 'a', text: 'Bom dia' },
          { id: 'b', text: 'Boa tarde' },
        ],
      },
    });
    const { unmount } = render(
      <PlacementTest
        detail={detail}
        onStart={vi.fn(async () => question)}
        onAnswer={vi.fn()}
        onSkip={vi.fn()}
        onChoose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Fazer o teste' }));
    const prompt = await screen.findByText('¿Cómo estás?');
    expect(prompt.getAttribute('lang')).toBe(audienceLang);
    const option = screen.getByRole('button', { name: 'Bom dia' });
    expect(option.getAttribute('lang')).toBe(targetLang);
    unmount();
  });
});
