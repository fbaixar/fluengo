// A chamada: quem fala, quem ouve e o que acontece quando algo falha. Sem React e sem DOM.
// Turnos alternados: o microfone só abre depois que a voz do Flui termina.
import {
  conversationPolicy,
  type ConversationMessage,
  type ConversationRequest,
  type ConversationTurn,
  type CourseId,
} from '@fluengo/contracts';
import { CallFailure } from './api.ts';

export interface Line {
  text: string;
  translation: string;
}

export interface SayOptions {
  rate: number;
  onStart(): void;
  done(spoken: boolean): void;
}

/** Quem dá voz ao Flui: hoje o aparelho; depois pode ser áudio gerado no servidor. */
export type Voice = (text: string, course: CourseId, options: SayOptions) => () => void;

export interface MicEvents {
  heard(text: string): void;
  failed(error: string): void;
  speechEnd(): void;
}

export interface CallDeps {
  course: CourseId;
  callId: string;
  maxSeconds: number;
  greeting: Line;
  /** Frases fixas de ajuda no silêncio: não gastam pedido à IA. */
  nudges: readonly Line[];
  voice: Voice;
  canListen(): boolean;
  listen(course: CourseId, events: MicEvents): () => void;
  send(body: ConversationRequest, signal: AbortSignal): Promise<ConversationTurn>;
}

export type Phase =
  'idle' | 'calling' | 'speaking' | 'listening' | 'typing' | 'thinking' | 'paused' | 'ended';

export type Notice =
  'silence' | 'denied' | 'unsupported' | 'background' | 'offline' | 'limit' | 'unavailable' | null;

export interface CallState {
  phase: Phase;
  caption: Line | null;
  heard: string;
  suggestion: Line | null;
  notice: Notice;
  /** Mensagem do servidor, quando há. */
  detail: string;
  muted: boolean;
  slow: boolean;
  noVoice: boolean;
  canRetry: boolean;
  secondsLeft: number;
  latencyMs: number | null;
  endReason: 'user' | 'time' | 'turns' | null;
}

const slowRate = 0.7;
/** Janelas de escuta antes de pausar. */
const listenWindows = 3;
const reopenMs = 300;
const listenMs = 30_000;
const replyMs = 15_000;

/** Prazo para desistir de uma fala sem fim, folgado para voz lenta. */
const speechMs = (text: string) => 8000 + text.length * 150;
/** Sem voz, o tempo de ler a legenda. */
const readingMs = (text: string) => 1500 + text.length * 60;
const denied = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'];

export function createCall(deps: CallDeps) {
  let state: CallState = {
    phase: 'idle',
    caption: null,
    heard: '',
    suggestion: null,
    notice: null,
    detail: '',
    muted: false,
    slow: false,
    noVoice: false,
    canRetry: false,
    secondsLeft: deps.maxSeconds,
    latencyMs: null,
    endReason: null,
  };
  const messages: ConversationMessage[] = [];
  const subscribers = new Set<() => void>();
  let typing = false;
  let away = false;
  let silences = 0;
  let turnsLeft = 1;
  let endsAt = 0;
  let speechEndedAt: number | null = null;
  let stopVoice = () => {};
  let stopMic = () => {};
  let request: AbortController | undefined;
  /** O que ainda vale: cada fala, escuta ou pedido novo invalida os anteriores. */
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let clock: ReturnType<typeof setInterval> | undefined;

  function set(change: Partial<CallState>) {
    state = { ...state, ...change };
    for (const notify of subscribers) notify();
  }
  const over = () => state.phase === 'ended';

  /** Cala a voz, fecha o microfone e esquece o que estava por vir. */
  function quiet() {
    generation++;
    clearTimeout(timer);
    stopVoice();
    stopMic();
    stopVoice = stopMic = () => {};
  }

  const pause = (notice: Notice, detail = '') => {
    quiet();
    set({ phase: 'paused', notice, detail });
  };

  function openTurn() {
    quiet();
    if (over()) return;
    if (away) return pause('background');
    if (typing) return set({ phase: 'typing' });
    if (state.muted) return pause(null);
    const current = generation;
    const valid = () => current === generation;
    speechEndedAt = null;
    set({ phase: 'listening', notice: null, detail: '' });
    const failed = (error: string) => {
      if (!valid()) return;
      quiet();
      if (denied.includes(error)) {
        typing = true;
        return set({ phase: 'typing', notice: 'denied' });
      }
      if (error === 'network') return pause('offline');
      if (++silences >= listenWindows) return pause('silence');
      timer = setTimeout(nudge, reopenMs);
    };
    const stop = deps.listen(deps.course, {
      heard: (text) => valid() && heard(text),
      failed,
      speechEnd: () => {
        if (valid()) speechEndedAt = Date.now();
      },
    });
    if (!valid()) return;
    stopMic = stop;
    timer = setTimeout(() => failed('no-speech'), listenMs);
  }

  function say(line: Line, after: () => void) {
    quiet();
    const current = generation;
    const valid = () => current === generation;
    set({ caption: line, notice: typing ? state.notice : null, detail: '' });
    const next = () => {
      if (!valid()) return;
      clearTimeout(timer);
      after();
    };
    const captionOnly = () => {
      set({ phase: 'speaking', noVoice: true });
      clearTimeout(timer);
      timer = setTimeout(next, readingMs(line.text));
    };
    if (state.phase !== 'calling') set({ phase: 'speaking' });
    timer = setTimeout(() => {
      stopVoice();
      next();
    }, speechMs(line.text));
    const stop = deps.voice(line.text, deps.course, {
      rate: state.slow ? slowRate : 1,
      onStart: () => {
        if (!valid()) return;
        const latencyMs = speechEndedAt === null ? state.latencyMs : Date.now() - speechEndedAt;
        speechEndedAt = null;
        set({ phase: 'speaking', noVoice: false, latencyMs });
      },
      done: (spoken) => {
        if (!valid()) return;
        if (spoken) next();
        else captionOnly();
      },
    });
    if (valid()) stopVoice = stop;
  }

  /** O Flui ajuda, a legenda volta à pergunta e o microfone reabre. */
  function nudge() {
    const line = deps.nudges[(silences - 1) % deps.nudges.length]!;
    const question = state.caption;
    speechEndedAt = null;
    say(line, () => {
      set({ caption: question });
      openTurn();
    });
  }

  const afterReply = () => (turnsLeft > 0 ? openTurn() : end('turns'));

  async function send() {
    quiet();
    const current = generation;
    const controller = new AbortController();
    request = controller;
    set({ phase: 'thinking', notice: typing ? state.notice : null, canRetry: false });
    const deadline = setTimeout(() => controller.abort(), replyMs);
    const body = {
      callId: deps.callId,
      course: deps.course,
      messages: messages.slice(-conversationPolicy.maxMessages),
    };
    try {
      const turn = await deps.send(body, controller.signal);
      // Encerrou enquanto esperava: a resposta não interessa mais.
      if (request !== controller || over()) return;
      turnsLeft = turn.turnsLeft;
      messages.push({ from: 'flui', text: turn.reply.text });
      request = undefined;
      set({ suggestion: turn.suggestion });
      // Pausada no meio (segundo plano): vira legenda, sem som.
      if (current !== generation) {
        set({ caption: turn.reply });
        return pause('background');
      }
      say(turn.reply, afterReply);
    } catch (error) {
      if (request !== controller || over()) return;
      const failure = error instanceof CallFailure ? error : new CallFailure('unavailable');
      set({ canRetry: true });
      pause(failure.kind, failure.message);
    } finally {
      clearTimeout(deadline);
    }
  }

  function heard(text: string) {
    const said = text.trim().slice(0, conversationPolicy.maxText);
    if (!said) return;
    silences = 0;
    speechEndedAt ??= Date.now();
    messages.push({ from: 'student', text: said });
    set({ heard: said });
    void send();
  }

  /** A frase que não foi enviada sai do histórico. */
  function dropUnsent() {
    if (!state.canRetry) return;
    messages.pop();
    set({ canRetry: false });
  }

  function end(reason: NonNullable<CallState['endReason']>) {
    if (over()) return;
    quiet();
    request?.abort();
    request = undefined;
    clearInterval(clock);
    set({ phase: 'ended', endReason: reason, canRetry: false });
  }

  function tick() {
    const secondsLeft = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    if (secondsLeft !== state.secondsLeft) set({ secondsLeft });
    if (secondsLeft === 0) end('time');
  }

  return {
    state: () => state,
    messages: () => [...messages],
    subscribe(notify: () => void) {
      subscribers.add(notify);
      return () => void subscribers.delete(notify);
    },
    start() {
      if (state.phase !== 'idle') return;
      endsAt = Date.now() + deps.maxSeconds * 1000;
      clock = setInterval(tick, 500);
      typing = !deps.canListen();
      messages.push({ from: 'flui', text: deps.greeting.text });
      set({ phase: 'calling' });
      say(deps.greeting, () => {
        if (typing) set({ notice: state.notice ?? 'unsupported' });
        openTurn();
      });
      if (typing) set({ notice: 'unsupported' });
    },
    /** Texto digitado, no lugar da fala. */
    type(text: string) {
      if (!['typing', 'listening', 'paused'].includes(state.phase) || !text.trim()) return;
      dropUnsent();
      heard(text);
    },
    resume() {
      if (state.phase !== 'paused') return;
      silences = 0;
      dropUnsent();
      set({ muted: false });
      openTurn();
    },
    retry() {
      if (state.phase === 'paused' && state.canRetry) void send();
    },
    toggleMute() {
      if (over() || state.phase === 'idle') return;
      const muted = !state.muted;
      set({ muted });
      if (muted && state.phase === 'listening') pause(null);
      else if (!muted && state.phase === 'paused' && !state.notice) openTurn();
    },
    toggleSlow() {
      if (over() || state.phase === 'idle') return;
      set({ slow: !state.slow });
      // Ligou: repete a última fala, se não houver pedido no ar nem frase por enviar.
      if (state.slow && state.caption && state.phase !== 'thinking' && !state.canRetry) {
        say(state.caption, afterReply);
      }
    },
    hidden(hidden: boolean) {
      away = hidden;
      if (!hidden) return tick();
      if (['calling', 'speaking', 'listening'].includes(state.phase)) pause('background');
      // Pensando: o pedido segue, e a resposta chega sem som.
      else if (state.phase === 'thinking') generation++;
    },
    hangUp: () => end('user'),
    /** Saiu da tela. */
    dispose() {
      if (state.phase !== 'idle') end('user');
    },
  };
}

export type Call = ReturnType<typeof createCall>;
