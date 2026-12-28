// O que a chamada pede a mais da voz e do reconhecimento, e o cliente das rotas.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { speak } from '../audio/voice.ts';
import { applyLocale } from '../language/locale.ts';
import { canListen, listen } from '../lesson/recognition.ts';
import { conversationApi } from './api.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  applyLocale('pt-BR');
});

class Utterance {
  lang = '';
  rate = 1;
  voice = null;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
  text: string;
  constructor(text: string) {
    this.text = text;
  }
}

describe('voz do aparelho', () => {
  it('aceita velocidade e avisa quando começa', () => {
    const spoken: Utterance[] = [];
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [],
      speak: (u: Utterance) => spoken.push(u),
      cancel: () => {},
    });
    const onStart = vi.fn();
    const done = vi.fn();
    speak('Hello', 'en', done, { rate: 0.7, onStart });
    spoken[0]!.onstart!();
    spoken[0]!.onend!();
    expect(spoken[0]!.rate).toBe(0.7);
    expect(onStart).toHaveBeenCalledOnce();
    expect(done).toHaveBeenCalledWith(true);
  });
});

describe('reconhecimento', () => {
  class Recognition {
    static last: Recognition;
    lang = '';
    onresult: unknown;
    onerror: ((event: { error: string }) => void) | null = null;
    onend: (() => void) | null = null;
    onspeechend: (() => void) | null = null;
    constructor() {
      Recognition.last = this;
    }
    start() {}
    abort() {}
  }

  it('diz por que falhou e quando a fala terminou', () => {
    expect(canListen()).toBe(false);
    vi.stubGlobal('webkitSpeechRecognition', Recognition);
    expect(canListen()).toBe(true);
    const failed = vi.fn();
    const ended = vi.fn();
    listen('en', () => {}, failed, ended);
    Recognition.last.onspeechend!();
    Recognition.last.onerror!({ error: 'not-allowed' });
    listen('en', () => {}, failed);
    Recognition.last.onend!();
    expect(ended).toHaveBeenCalledOnce();
    expect(failed.mock.calls).toEqual([['not-allowed'], ['no-speech']]);
  });
});

describe('cliente da chamada', () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const body = {
    callId: '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f',
    course: 'en' as const,
    messages: [{ from: 'student' as const, text: 'hi' }],
  };
  const signal = () => new AbortController().signal;
  const failure = (send: typeof fetch) =>
    conversationApi(send)
      .turn(body, signal())
      .catch((error: unknown) => error);

  it('diz se está ligado; sem resposta, está desligado', async () => {
    const on = { enabled: true, maxTurns: 20, maxSeconds: 300 };
    await expect(conversationApi(async () => json(on)).status()).resolves.toEqual(on);
    for (const send of [
      async () => json({}, 404),
      async () => Promise.reject(new TypeError('rede')),
    ]) {
      await expect(conversationApi(send).status()).resolves.toMatchObject({ enabled: false });
    }
  });

  it('manda Accept-Language conforme a escolha', async () => {
    applyLocale('es-CO');
    const seen: HeadersInit[] = [];
    const send = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      seen.push(init?.headers ?? {});
      return json({ enabled: true, maxTurns: 20, maxSeconds: 300 });
    });
    await conversationApi(send).status();
    expect(seen[0]).toMatchObject({ 'Accept-Language': 'es-CO' });
  });

  it('classifica as falhas', async () => {
    const error = (code: string) => ({ error: { code, message: 'm' } });
    expect(await failure(async () => json(error('RATE_LIMITED'), 429))).toMatchObject({
      kind: 'limit',
      message: 'm',
    });
    expect(await failure(async () => json(error('UNAVAILABLE'), 503))).toMatchObject({
      kind: 'unavailable',
    });
    expect(await failure(async () => json({ reply: 1 }))).toMatchObject({ kind: 'unavailable' });
    expect(await failure(async () => Promise.reject(new TypeError('rede')))).toMatchObject({
      kind: 'offline',
    });
  });
});
