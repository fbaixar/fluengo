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

it('uma fala nova encerra a anterior, e arquivo travado cai na voz do aparelho', async () => {
  // O tocador é um só por página: módulo novo para não herdar o de outro teste.
  vi.resetModules();
  const { speak } = await import('./voice.ts');
  vi.useFakeTimers();
  const said: string[] = [];
  vi.stubGlobal(
    'Audio',
    class {
      play() {
        return new Promise(() => {});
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
  const first = vi.fn();
  speak('Um', 'pt-BR', first);
  const stop = speak('Dois', 'pt-BR', () => {});
  expect(first).toHaveBeenCalledWith(true, true);
  vi.advanceTimersByTime(6000);
  expect(said).toEqual(['Dois']);
  stop();
  vi.useRealTimers();
  vi.resetModules();
});

it('arquivo que trava no meio encerra a fala sem repetir na voz do aparelho', async () => {
  vi.resetModules();
  const { playRecorded } = await import('./recorded.ts');
  vi.useFakeTimers();
  const made: { onplaying?: () => void; onerror?: () => void }[] = [];
  vi.stubGlobal(
    'Audio',
    class {
      onplaying?: () => void;
      onerror?: () => void;
      constructor() {
        made.push(this);
      }
      play() {
        return new Promise(() => {});
      }
      pause() {}
    },
  );
  const events = { started: vi.fn(), ended: vi.fn(), missing: vi.fn() };
  playRecorded('/a.mp3', 1, events);
  made[0]!.onplaying!();
  vi.advanceTimersByTime(6000);
  expect(events.ended).toHaveBeenCalledOnce();
  expect(events.missing).not.toHaveBeenCalled();
  // Erro depois de começar a tocar também não repete.
  playRecorded('/b.mp3', 1, events);
  made[0]!.onplaying!();
  made[0]!.onerror!();
  expect(events.ended).toHaveBeenCalledTimes(2);
  expect(events.missing).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.resetModules();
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
  // Curso ainda sem gravação também pergunta ao servidor: basta subir os arquivos.
  speak('Hola', 'es-CO', () => {})();
  expect(sources[1]).toBe(`/audio/es-CO/${recordedName('Hola')}`);
  fail = true;
  const stop = speak('Tchau', 'pt-BR', () => {});
  await Promise.resolve();
  await Promise.resolve();
  expect(said).toEqual(['Tchau']);
  stop();
});
