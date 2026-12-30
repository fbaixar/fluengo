// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { readSpeed, saveSpeed } from './speed.ts';
import { speak } from './voice.ts';

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

it('guarda só as velocidades oferecidas', () => {
  expect(readSpeed()).toBe(1);
  saveSpeed(0.75);
  expect(readSpeed()).toBe(0.75);
  saveSpeed(3);
  expect(readSpeed()).toBe(1);
});

it('a escolha multiplica a velocidade da fala', () => {
  const spoken: { rate?: number }[] = [];
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      text: string;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [],
    speak: (utterance: { rate?: number }) => spoken.push(utterance),
    cancel: () => {},
  });
  saveSpeed(1.5);
  const stops = [speak('a', 'en', () => {}), speak('b', 'en', () => {}, { rate: 0.5 })];
  expect(spoken.map((utterance) => utterance.rate)).toEqual([1.5, 0.75]);
  for (const stop of stops) stop();
});
