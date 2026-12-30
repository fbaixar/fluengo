// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { recordedName } from './recorded.ts';
import { speak } from './voice.ts';

afterEach(() => vi.unstubAllGlobals());

it('o nome depende de quem fala e do texto, sem contar acento no nome', () => {
  expect(recordedName('Olá')).toBe(recordedName('Olá', 'narration'));
  expect(recordedName('Olá', 'Lívia')).toBe(recordedName('Olá', 'livia'));
  expect(recordedName('Olá', 'livia')).not.toBe(recordedName('Olá'));
  // Mesma conta do gerador dos arquivos; mudar isto deixa o curso sem áudio.
  expect(recordedName('Bom dia!', 'Nora')).toMatch(/^[0-9a-f]{16}\.mp3$/);
});

it('toca o arquivo gravado e usa a voz do aparelho quando ele falta', async () => {
  const sources: string[] = [];
  const said: string[] = [];
  let fail = false;
  vi.stubGlobal(
    'Audio',
    class {
      src = '';
      play() {
        sources.push(this.src);
        return fail ? Promise.reject(new Error('sem arquivo')) : Promise.resolve();
      }
      pause() {}
    },
  );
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
    speak: (utterance: { text: string }) => said.push(utterance.text),
    cancel: () => {},
  });
  speak('Olá', 'pt-BR', () => {}, { speaker: 'Nora' })();
  expect(sources[0]).toBe(`/audio/pt-BR/${recordedName('Olá', 'Nora')}`);
  expect(said).toEqual([]);
  fail = true;
  const stop = speak('Tchau', 'pt-BR', () => {});
  await Promise.resolve();
  await Promise.resolve();
  expect(said).toEqual(['Tchau']);
  stop();
});
