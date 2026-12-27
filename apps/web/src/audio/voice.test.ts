import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickVoice, speak } from './voice.ts';

const voices = (...langs: string[]) => langs.map((lang) => ({ lang }) as SpeechSynthesisVoice);

class Utterance {
  lang = '';
  voice: SpeechSynthesisVoice | null = null;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
  text: string;
  constructor(text: string) {
    this.text = text;
  }
}

function synth(list: SpeechSynthesisVoice[]) {
  const said: Utterance[] = [];
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => list,
    speak: (u: Utterance) => said.push(u),
    cancel: vi.fn(),
    speaking: false,
    pending: false,
  });
  return said;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('voz do aparelho', () => {
  it('segue a ordem do DESIGN.md para o espanhol', () => {
    const list = voices('es-ES', 'es_419', 'es-US', 'es-MX', 'es-CO');
    for (const expected of ['es-CO', 'es-MX', 'es-US', 'es_419', 'es-ES']) {
      const picked = pickVoice(list, 'es-CO')!;
      expect(picked.lang).toBe(expected);
      if (expected !== 'es-ES') list.splice(list.indexOf(picked), 1);
    }
  });

  it('usa en-US antes de outro inglês e nunca outro idioma', () => {
    expect(pickVoice(voices('en-GB', 'en_US'), 'en')?.lang).toBe('en_US');
    expect(pickVoice(voices('pt-BR', 'es-CO'), 'en')).toBeUndefined();
  });

  it('usa o idioma-alvo dos quatro cursos, inclusive en-es e pt-BR', () => {
    expect(pickVoice(voices('en-GB', 'en-US'), 'en-es')?.lang).toBe('en-US');
    expect(pickVoice(voices('pt-PT', 'pt-BR'), 'pt-BR')?.lang).toBe('pt-BR');
    const said = synth([]);
    speak('olá', 'pt-BR', () => {});
    expect(said[0]).toMatchObject({ text: 'olá', lang: 'pt-BR' });
    speak('hello', 'en-es', () => {});
    expect(said[1]).toMatchObject({ text: 'hello', lang: 'en-US' });
  });

  it('fala com o idioma do curso, mesmo antes de a lista de vozes chegar', () => {
    const said = synth([]);
    speak('hola', 'es-CO', () => {});
    expect(said[0]).toMatchObject({ text: 'hola', lang: 'es-CO' });
  });

  it('avisa quando não há voz do idioma', () => {
    synth(voices('pt-BR'));
    const done = vi.fn();
    speak('hello', 'en', done);
    expect(done).toHaveBeenCalledWith(false);
  });

  it('avisa quando a fala não começa em 2,5 s', () => {
    vi.useFakeTimers();
    synth([]);
    const done = vi.fn();
    speak('hello', 'en', done);
    vi.advanceTimersByTime(2500);
    expect(done).toHaveBeenCalledWith(false);
  });
});
