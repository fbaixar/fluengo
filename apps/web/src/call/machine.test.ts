// Máquina de estados da chamada, com voz, microfone e servidor simulados.
import type { ConversationRequest, ConversationTurn } from '@fluengo/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CallFailure } from './api.ts';
import { createCall, type CallDeps, type MicEvents, type SayOptions } from './machine.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const answer = (turnsLeft = 19): ConversationTurn => ({
  reply: { text: 'Nice! And you?', translation: 'Legal! E você?' },
  suggestion: { text: 'Me too.', translation: 'Eu também.' },
  turnsLeft,
});

function setup(options: { canListen?: boolean; voice?: boolean } = {}) {
  const spoken: { text: string; options: SayOptions; cancelled: boolean }[] = [];
  const mics: { events: MicEvents; stopped: boolean }[] = [];
  const requests: {
    body: ConversationRequest;
    signal: AbortSignal;
    resolve(turn: ConversationTurn): void;
    reject(error: unknown): void;
  }[] = [];
  const deps: CallDeps = {
    course: 'en',
    callId: '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f',
    maxSeconds: 300,
    greeting: { text: 'Hi! How are you?', translation: 'Oi! Como vai?' },
    nudges: [
      { text: 'Take your time.', translation: 'Sem pressa.' },
      { text: 'No rush.', translation: 'Calma.' },
    ],
    voice: (text, _course, sayOptions) => {
      const item = { text, options: sayOptions, cancelled: false };
      spoken.push(item);
      if (options.voice === false) sayOptions.done(false);
      return () => void (item.cancelled = true);
    },
    canListen: () => options.canListen ?? true,
    listen: (_course, events) => {
      const mic = { events, stopped: false };
      mics.push(mic);
      return () => void (mic.stopped = true);
    },
    send: (body, signal) =>
      new Promise((resolve, reject) => {
        requests.push({ body, signal, resolve, reject });
      }),
  };
  const call = createCall(deps);
  const state = () => call.state();
  /** O Flui termina de falar. */
  const finishVoice = () => {
    const item = spoken.at(-1)!;
    item.options.onStart();
    item.options.done(true);
  };
  const say = (text: string) => mics.at(-1)!.events.heard(text);
  const reply = async (turn = answer()) => {
    requests.at(-1)!.resolve(turn);
    await vi.advanceTimersByTimeAsync(0);
  };
  const fail = async (error: unknown) => {
    requests.at(-1)!.reject(error);
    await vi.advanceTimersByTimeAsync(0);
  };
  /** Liga e deixa o microfone aberto. */
  const open = () => {
    call.start();
    finishVoice();
  };
  return { call, state, spoken, mics, requests, finishVoice, say, reply, fail, open };
}

describe('uma chamada', () => {
  it('cumprimenta, ouve, pensa, fala e reabre o microfone sozinha', async () => {
    const t = setup();
    t.call.start();
    expect(t.state().phase).toBe('calling');
    expect(t.mics).toHaveLength(0);
    t.spoken[0]!.options.onStart();
    expect(t.state().phase).toBe('speaking');
    t.spoken[0]!.options.done(true);
    expect(t.state().phase).toBe('listening');

    t.say('Fine thanks');
    expect(t.state().phase).toBe('thinking');
    expect(t.requests[0]!.body.messages).toEqual([
      { from: 'flui', text: 'Hi! How are you?' },
      { from: 'student', text: 'Fine thanks' },
    ]);
    await vi.advanceTimersByTimeAsync(800);
    await t.reply();
    expect(t.state()).toMatchObject({ phase: 'speaking', suggestion: { text: 'Me too.' } });
    expect(t.mics).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(200);
    t.finishVoice();
    expect(t.state()).toMatchObject({ phase: 'listening', latencyMs: 1000 });
    expect(t.mics).toHaveLength(2);
  });

  it('clique duplo em Ligar faz uma chamada só', () => {
    const t = setup();
    t.call.start();
    t.call.start();
    expect(t.spoken).toHaveLength(1);
  });

  it('não corta fala longa que já começou, mas desiste se o fim nunca chega', async () => {
    const t = setup();
    t.call.start();
    t.spoken[0]!.options.onStart();
    await vi.advanceTimersByTimeAsync(7000);
    expect(t.state().phase).toBe('speaking');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(t.spoken[0]!.cancelled).toBe(true);
    expect(t.state().phase).toBe('listening');
  });

  it('mais devagar repete a última fala, com o microfone fechado', () => {
    const t = setup();
    t.open();
    t.call.toggleSlow();
    expect(t.mics[0]!.stopped).toBe(true);
    expect(t.spoken[1]).toMatchObject({ text: 'Hi! How are you?' });
    expect(t.spoken[1]!.options.rate).toBeLessThan(1);
  });

  it('mudo fecha o microfone e reabre ao voltar', () => {
    const t = setup();
    t.open();
    t.call.toggleMute();
    expect(t.mics[0]!.stopped).toBe(true);
    expect(t.state()).toMatchObject({ phase: 'paused', muted: true });
    t.call.toggleMute();
    expect(t.state().phase).toBe('listening');
  });

  it('acaba quando os turnos acabam, depois de o Flui falar', async () => {
    const t = setup();
    t.open();
    t.say('bye');
    await t.reply(answer(0));
    t.finishVoice();
    expect(t.state()).toMatchObject({ phase: 'ended', endReason: 'turns' });
    expect(t.mics).toHaveLength(1);
  });
});

describe('falhas', () => {
  it('silêncio dá três janelas de escuta, com ajuda do Flui sem IA, antes de pausar', async () => {
    const t = setup();
    t.open();
    const question = t.state().caption;
    for (const [i, text] of ['Take your time.', 'No rush.'].entries()) {
      t.mics.at(-1)!.events.failed('no-speech');
      await vi.advanceTimersByTimeAsync(400);
      expect(t.state()).toMatchObject({ phase: 'speaking', caption: { text } });
      expect(t.mics).toHaveLength(i + 1);
      t.finishVoice();
      expect(t.state()).toMatchObject({ phase: 'listening', caption: question });
    }
    t.mics.at(-1)!.events.failed('no-speech');
    expect(t.mics).toHaveLength(3);
    expect(t.state()).toMatchObject({ phase: 'paused', notice: 'silence' });
    expect(t.requests).toHaveLength(0);
    t.call.resume();
    expect(t.state().phase).toBe('listening');
  });
  it('microfone que não responde conta como silêncio', async () => {
    const t = setup();
    t.open();
    await vi.advanceTimersByTimeAsync(31_000);
    expect(t.mics[0]!.stopped).toBe(true);
    t.finishVoice();
    expect(t.mics).toHaveLength(2);
  });

  it.each(['not-allowed', 'service-not-allowed', 'audio-capture'])(
    'permissão negada (%s) troca para digitar',
    async (error) => {
      const t = setup();
      t.open();
      t.mics[0]!.events.failed(error);
      expect(t.state()).toMatchObject({ phase: 'typing', notice: 'denied' });
      t.call.type('I typed');
      expect(t.state().phase).toBe('thinking');
      await t.reply();
      t.finishVoice();
      expect(t.state().phase).toBe('typing');
      expect(t.mics).toHaveLength(1);
    },
  );

  it('navegador sem reconhecimento começa no teclado', () => {
    const t = setup({ canListen: false });
    t.open();
    expect(t.state()).toMatchObject({ phase: 'typing', notice: 'unsupported' });
    t.call.type('   ');
    expect(t.requests).toHaveLength(0);
  });

  it('sem voz no idioma, fica a legenda pelo tempo de leitura', async () => {
    const t = setup({ voice: false });
    t.call.start();
    expect(t.state()).toMatchObject({ phase: 'speaking', noVoice: true });
    await vi.advanceTimersByTimeAsync(6000);
    expect(t.state().phase).toBe('listening');
  });

  it('aba em segundo plano ou tela bloqueada desliga microfone e voz até um toque', () => {
    const t = setup();
    t.call.start();
    t.call.hidden(true);
    expect(t.spoken[0]!.cancelled).toBe(true);
    expect(t.state()).toMatchObject({ phase: 'paused', notice: 'background' });
    t.call.hidden(false);
    expect(t.mics).toHaveLength(0);
    t.call.resume();
    expect(t.state().phase).toBe('listening');
    t.call.hidden(true);
    expect(t.mics[0]!.stopped).toBe(true);
  });

  it('resposta que chega em segundo plano vira legenda, sem som', async () => {
    const t = setup();
    t.open();
    t.say('hi');
    t.call.hidden(true);
    await t.reply();
    expect(t.spoken).toHaveLength(1);
    expect(t.state()).toMatchObject({ phase: 'paused', caption: { text: 'Nice! And you?' } });
  });

  it.each([
    ['offline', 'offline'],
    ['limit', 'limit'],
    ['unavailable', 'unavailable'],
  ] as const)('falha %s espera um toque e não repete sozinha', async (kind, notice) => {
    const t = setup();
    t.open();
    t.say('hi');
    await t.fail(new CallFailure(kind));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.requests).toHaveLength(1);
    expect(t.state()).toMatchObject({ phase: 'paused', notice, canRetry: true });
    t.call.retry();
    expect(t.requests[1]!.body.messages).toEqual(t.requests[0]!.body.messages);
  });

  it('falar de novo descarta a frase que não foi', async () => {
    const t = setup();
    t.open();
    t.say('first');
    await t.fail(new CallFailure('offline'));
    t.call.resume();
    t.say('second');
    expect(t.requests[1]!.body.messages.map((m) => m.text)).toEqual(['Hi! How are you?', 'second']);
  });

  it('resposta que não chega é cancelada no tempo máximo', async () => {
    const t = setup();
    t.open();
    t.say('hi');
    await vi.advanceTimersByTimeAsync(16_000);
    expect(t.requests[0]!.signal.aborted).toBe(true);
  });

  it('rede caída no reconhecimento avisa e espera', () => {
    const t = setup();
    t.open();
    t.mics[0]!.events.failed('network');
    expect(t.state()).toMatchObject({ phase: 'paused', notice: 'offline' });
  });

  it('o tempo acaba aos cinco minutos e tudo desliga', async () => {
    const t = setup();
    t.open();
    t.say('hi');
    await vi.advanceTimersByTimeAsync(300_000);
    expect(t.state()).toMatchObject({ phase: 'ended', endReason: 'time', secondsLeft: 0 });
    expect(t.requests[0]!.signal.aborted).toBe(true);
  });

  it.each(['calling', 'listening', 'thinking', 'speaking'])(
    'encerrar em "%s" desliga microfone e voz, e o que chega depois é ignorado',
    async (when) => {
      const t = setup();
      t.call.start();
      if (when !== 'calling') t.finishVoice();
      if (when === 'thinking' || when === 'speaking') t.say('hi');
      if (when === 'speaking') await t.reply();
      t.call.hangUp();
      const count = [t.spoken.length, t.mics.length];
      expect(t.state()).toMatchObject({ phase: 'ended', endReason: 'user' });
      if (when === 'calling' || when === 'speaking') expect(t.spoken.at(-1)!.cancelled).toBe(true);
      if (when === 'listening') expect(t.mics.at(-1)!.stopped).toBe(true);
      if (when === 'thinking') expect(t.requests[0]!.signal.aborted).toBe(true);
      if (when === 'thinking') await t.reply();
      t.spoken.at(-1)!.options.done(true);
      t.mics.at(-1)?.events.heard('late');
      await vi.advanceTimersByTimeAsync(60_000);
      expect([t.spoken.length, t.mics.length]).toEqual(count);
      expect(t.state().phase).toBe('ended');
    },
  );
});
