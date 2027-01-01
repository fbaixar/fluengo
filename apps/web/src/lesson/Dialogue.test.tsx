// @vitest-environment jsdom
import type { Step } from '@fluengo/contracts';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recordedName, timingsName } from '../audio/recorded.ts';
import { StepScreen } from './StepScreen.tsx';

const course = { from: 'pt-BR' as const, locale: 'en-US' as const };
const lines = [
  { speaker: 'Ana', target: 'Hello there', pt: 'Olá!' },
  { speaker: 'Bia', target: 'Good morning', pt: 'Bom dia!' },
];
const step: Step = { id: 's01', type: 'dialogue', lines };
const [first, second] = lines as [(typeof lines)[number], (typeof lines)[number]];

interface AudioControl {
  sources: string[];
  current?: TestAudio;
  paused: boolean;
  fail: boolean;
}

let audio: AudioControl;
let said: TestUtterance[];
let scroll: ReturnType<typeof vi.fn>;

class TestAudio {
  src = '';
  currentTime = 0;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  onplaying?: () => void;
  ontimeupdate?: () => void;
  onended?: () => void;
  onerror?: () => void;
  play() {
    audio.sources.push(this.src);
    audio.current = this;
    audio.paused = false;
    return audio.fail ? Promise.reject(new Error('sem arquivo')) : Promise.resolve();
  }
  pause() {
    audio.paused = true;
  }
}

class TestUtterance {
  text: string;
  lang = '';
  voice: SpeechSynthesisVoice | null = null;
  rate = 1;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
  constructor(text: string) {
    this.text = text;
  }
}

const timingsFor = (target: string, speaker: string) =>
  `/audio/${course.locale}/${timingsName(target, speaker)}`;

function timings(words: number) {
  return Array.from({ length: words }, (_, i) => [i + 0.1, i + 0.5]);
}

function renderDialogue() {
  return render(
    <MemoryRouter>
      <StepScreen
        step={step}
        course={course}
        kicker={null}
        focus={false}
        guard={(act) => () => act()}
        onDone={() => {}}
      />
    </MemoryRouter>,
  );
}

async function timingsLoaded() {
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Ouvir a conversa' })).toBeTruthy(),
  );
}

beforeEach(() => {
  audio = { sources: [], paused: false, fail: false };
  said = [];
  scroll = vi.fn();
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    value: scroll,
    configurable: true,
    writable: true,
  });
  vi.stubGlobal('Audio', TestAudio);
  vi.stubGlobal('SpeechSynthesisUtterance', TestUtterance);
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{ lang: 'en-US' } as SpeechSynthesisVoice],
    speak: (utterance: TestUtterance) => said.push(utterance),
    cancel: () => {},
    speaking: false,
    pending: false,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('diálogo com tempos do áudio', () => {
  it('sem arquivo de tempos ou com contagem diferente, fica como hoje', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === timingsFor(first.target, first.speaker)) return Response.json(timings(2));
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const view = renderDialogue();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      timingsFor(first.target, first.speaker),
      timingsFor(second.target, second.speaker),
    ]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.queryByRole('button', { name: 'Ouvir a conversa' })).toBeNull();
    expect(view.container.querySelectorAll('.word')).toHaveLength(0);
    expect(screen.getByText('Hello there').textContent).toBe('Hello there');
    expect(screen.getByRole('button', { name: 'Ouvir Ana' })).toBeTruthy();
  });

  it('com tempos em uma fala fora do formato, também não mostra o recurso', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === timingsFor(first.target, first.speaker)) return Response.json(timings(2));
      return Response.json([[0.1, 0.5]]);
    });
    vi.stubGlobal('fetch', fetchMock);
    renderDialogue();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.queryByRole('button', { name: 'Ouvir a conversa' })).toBeNull();
    expect(screen.getByText('Good morning').textContent).toBe('Good morning');
  });

  it('toca as falas em ordem, destaca a linha e as palavras e volta ao fim', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === timingsFor(first.target, first.speaker))
        return Response.json([
          [0.1, 0.4],
          [0.5, 0.9],
        ]);
      return Response.json([
        [0.1, 0.5],
        [0.6, 1],
      ]);
    });
    vi.stubGlobal('fetch', fetchMock);
    renderDialogue();
    await timingsLoaded();
    expect(screen.getByRole('button', { name: 'Ouvir Ana' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Ouvir a conversa' }));
    expect(screen.getByRole('button', { name: 'Parar' })).toBeTruthy();
    expect(audio.sources[0]).toBe(
      `/audio/${course.locale}/${recordedName(first.target, first.speaker)}`,
    );
    expect(document.querySelectorAll('.line.current')).toHaveLength(1);
    expect(scroll).toHaveBeenCalled();

    act(() => {
      audio.current!.onplaying!();
      audio.current!.currentTime = 0.2;
      audio.current!.ontimeupdate!();
    });
    expect(document.querySelector('.line.current .word.current')?.textContent).toBe('Hello');

    act(() => {
      audio.current!.currentTime = 0.6;
      audio.current!.ontimeupdate!();
    });
    expect(document.querySelector('.line.current .word.said')?.textContent).toBe('Hello');
    expect(document.querySelector('.line.current .word.current')?.textContent).toBe('there');

    act(() => audio.current!.onended!());
    await act(async () => {
      await Promise.resolve();
    });
    expect(audio.sources[1]).toBe(
      `/audio/${course.locale}/${recordedName(second.target, second.speaker)}`,
    );
    expect(document.querySelectorAll('.line.current')).toHaveLength(1);
    expect(document.querySelector('.line.current strong')?.textContent).toBe('Bia');
    expect(document.querySelectorAll('.line.current .said, .line.current .current')).toHaveLength(
      0,
    );

    act(() => {
      audio.current!.onplaying!();
      audio.current!.currentTime = 0.7;
      audio.current!.ontimeupdate!();
      audio.current!.onended!();
    });
    expect(screen.getByRole('button', { name: 'Repetir a conversa' })).toBeTruthy();
    expect(document.querySelectorAll('.line.current')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Repetir a conversa' }));
    expect(audio.sources[2]).toBe(audio.sources[0]);
  });

  it('para no botão Parar, ao usar outro botão de áudio e ao sair do passo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(timings(2))),
    );
    const view = renderDialogue();
    await timingsLoaded();
    const play = () => fireEvent.click(screen.getByRole('button', { name: 'Ouvir a conversa' }));

    play();
    fireEvent.click(screen.getByRole('button', { name: 'Parar' }));
    expect(audio.paused).toBe(true);
    expect(screen.getByRole('button', { name: 'Ouvir a conversa' })).toBeTruthy();

    play();
    const before = audio.sources.length;
    fireEvent.click(screen.getByRole('button', { name: 'Ouvir Ana' }));
    expect(audio.sources.length).toBe(before + 1);
    expect(screen.getByRole('button', { name: 'Ouvir a conversa' })).toBeTruthy();
    expect(document.querySelectorAll('.line.current')).toHaveLength(0);

    play();
    view.unmount();
    expect(audio.paused).toBe(true);
  });

  it('na voz do aparelho, destaca só a fala', async () => {
    audio.fail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(timings(2))),
    );
    renderDialogue();
    await timingsLoaded();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvir a conversa' }));
    await waitFor(() => expect(said).toHaveLength(1));
    act(() => said[0]!.onstart!());
    expect(document.querySelectorAll('.line.current')).toHaveLength(1);
    expect(document.querySelectorAll('.line.current .word.said')).toHaveLength(0);
    expect(document.querySelectorAll('.line.current .word.current')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Parar' })).toBeTruthy();
  });
});
