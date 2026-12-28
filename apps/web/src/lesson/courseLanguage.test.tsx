// @vitest-environment jsdom
import type { Step } from '@fluengo/contracts';
import { sampleSteps } from '@fluengo/contracts/fixtures';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeDetail } from '../progress/testing.ts';
import { StepScreen } from './StepScreen.tsx';
import { listen } from './recognition.ts';

function stepScreen(step: Step, id: 'pt-BR' | 'en-es' | 'en' | 'es-CO') {
  return render(
    <MemoryRouter>
      <StepScreen
        step={step}
        course={makeDetail(id).course}
        kicker={<span>Curso</span>}
        focus={false}
        guard={() => () => {}}
        onDone={() => {}}
      />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('lição com os dados do curso', () => {
  it.each([
    ['pt-BR', 'pt-BR', 'es-CO', 'português'],
    ['en-es', 'en', 'es-CO', 'inglês'],
  ] as const)(
    '%s: texto alvo em %s, tradução em %s, aviso de voz em %s',
    async (id, targetLang, audienceLang, languageName) => {
      const step = { ...sampleSteps.teach, target: 'Oi', pt: '¡Hola!' } as Step;
      const { unmount } = stepScreen(step, id);
      expect(screen.getByText('Oi').getAttribute('lang')).toBe(targetLang);
      expect(screen.getByText('¡Hola!').getAttribute('lang')).toBe(audienceLang);
      fireEvent.click(screen.getByRole('button', { name: /Ouvir/ }));
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain(`voz em ${languageName} instalada`);
      expect(alert.querySelector('span')?.getAttribute('lang')).toBe(targetLang);
      unmount();
    },
  );

  it('declare o idioma no título de escrita, na entrada e no texto de apoio', () => {
    stepScreen({ ...sampleSteps.type, pt: 'Hola' } as Step, 'pt-BR');
    expect(screen.getByRole('heading', { name: 'Escreva em português' })).toBeTruthy();
    expect(screen.getByText('Hola').getAttribute('lang')).toBe('es-CO');
    expect(screen.getByRole('textbox').getAttribute('lang')).toBe('pt-BR');
  });

  it.each([
    ['en', 'en-US'],
    ['es-CO', 'es-CO'],
    ['en-es', 'en-US'],
    ['pt-BR', 'pt-BR'],
  ] as const)('o reconhecimento de %s usa %s', (id, locale) => {
    const instances: { lang: string }[] = [];
    class Recognition {
      lang = '';
      onresult = null;
      onerror = null;
      onend = null;
      constructor() {
        instances.push(this);
      }
      start() {}
      abort() {}
    }
    vi.stubGlobal('SpeechRecognition', Recognition);
    const stop = listen(
      makeDetail(id).course,
      () => {},
      () => {},
    );
    expect(instances[0]!.lang).toBe(locale);
    stop();
  });
});
