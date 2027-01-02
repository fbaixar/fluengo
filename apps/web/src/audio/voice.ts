// Voz do aparelho, na ordem de idiomas do DESIGN.md. Ainda não há áudio gravado no conteúdo.
import type { CourseId, LearnerLocale } from '@fluengo/contracts';
import {
  courseMeta,
  courseTargetLocale,
  voiceLocales,
  type CourseLike,
} from '../language/course.ts';
import { playRecorded, recordedName } from './recorded.ts';
import { readSpeed } from './speed.ts';

export const locales: Record<CourseId, string[]> = {
  en: ['en-US'],
  'es-CO': ['es-CO', 'es-MX', 'es-US', 'es-419'],
  'en-es': ['en-US'],
  'pt-BR': ['pt-BR'],
  'en-it': ['en-US'],
  'pt-it': ['pt-BR'],
  'es-it': ['es-CO', 'es-MX', 'es-US', 'es-419'],
  'es-en': ['es-CO', 'es-MX', 'es-US', 'es-419'],
  'pt-en': ['pt-BR'],
  it: ['it-IT'],
  'it-es': ['it-IT'],
  'it-en': ['it-IT'],
};

const normalize = (lang: string) => lang.replaceAll('_', '-').toLowerCase();

export function pickVoice(voices: readonly SpeechSynthesisVoice[], course: CourseLike) {
  for (const tag of voiceLocales(course)) {
    const voice = voices.find((item) => normalize(item.lang) === normalize(tag));
    if (voice) return voice;
  }
  const language = courseTargetLocale(course).split('-')[0]!;
  return voices.find((item) => normalize(item.lang).split('-')[0] === language);
}

/** Carta de um par: a palavra estudada sai na voz do curso; a tradução, na de quem fala. */
export function speakPair(course: CourseLike, side: 'target' | 'translation', text: string) {
  const { from, locale } = courseMeta(course);
  const voiceFor = side === 'target' ? course : { from: locale as LearnerLocale, locale: from };
  return speak(text, voiceFor, () => {});
}

/** Encerra a fala em andamento, de qualquer botão: nunca há duas ao mesmo tempo. */
let interrupt: (() => void) | undefined;

/**
 * `done(false)` quando não há como falar; `done(true, true)` quando outra fala tomou o lugar.
 * Devolve o cancelamento.
 */
export function speak(
  text: string,
  course: CourseLike,
  done: (spoken: boolean, interrupted?: boolean) => void,
  options: SpeakOptions = {},
): () => void {
  interrupt?.();
  let over = false;
  let stop = () => {};
  const close = () => {
    over = true;
    if (interrupt === take) interrupt = undefined;
  };
  const cancel = () => {
    if (over) return;
    close();
    stop();
  };
  const take = () => {
    if (over) return;
    cancel();
    done(true, true);
  };
  interrupt = take;
  stop = start(
    text,
    course,
    (spoken) => {
      if (over) return;
      close();
      done(spoken);
    },
    options,
  );
  return cancel;
}

function start(
  text: string,
  course: CourseLike,
  done: (spoken: boolean) => void,
  options: SpeakOptions,
): () => void {
  // Todo curso pede o áudio gravado ao servidor; o que faltar sai na voz do aparelho.
  const locale = courseTargetLocale(course);
  if (options.recorded === false || !globalThis.Audio) {
    return speakDevice(text, course, done, options);
  }
  let cancel = () => {};
  let cancelled = false;
  const stop = playRecorded(
    `/audio/${locale}/${recordedName(text, options.speaker)}`,
    (options.rate ?? 1) * readSpeed(),
    {
      started: () => options.onStart?.(),
      ended: () => done(true),
      time: (seconds) => options.onTime?.(seconds),
      missing: () => {
        if (!cancelled) cancel = speakDevice(text, course, done, options);
      },
    },
  );
  return () => {
    cancelled = true;
    stop();
    cancel();
  };
}

export interface SpeakOptions {
  rate?: number;
  onStart?: () => void;
  /** Posição do arquivo gravado, em segundos, para acompanhar as palavras. */
  onTime?: (seconds: number) => void;
  /** Personagem que fala; cada um tem a própria voz gravada. */
  speaker?: string | undefined;
  /** `false` para texto que nunca foi gravado, como as respostas da ligação. */
  recorded?: boolean;
}

function speakDevice(
  text: string,
  course: CourseLike,
  done: (spoken: boolean) => void,
  options: SpeakOptions,
) {
  const synth = globalThis.speechSynthesis;
  const voices = synth?.getVoices() ?? [];
  const voice = pickVoice(voices, course);
  if (!synth || !globalThis.SpeechSynthesisUtterance || (voices.length && !voice)) {
    done(false);
    return () => {};
  }
  // O Android pode só publicar a lista depois do primeiro toque: aí vai só o idioma.
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice ? voice.lang.replaceAll('_', '-') : voiceLocales(course)[0]!;
  if (voice) utterance.voice = voice;
  // O "mais devagar" da ligação continua valendo em cima da escolha da pessoa.
  const rate = (options.rate ?? 1) * readSpeed();
  if (rate !== 1) utterance.rate = rate;
  let started = false;
  let over = false;
  const finish = (spoken: boolean) => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    done(spoken);
  };
  const timer = setTimeout(() => {
    cancel();
    done(false);
  }, 2500);
  const cancel = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    if (synth.speaking || synth.pending) synth.cancel();
  };
  utterance.onstart = () => {
    started = true;
    clearTimeout(timer);
    options.onStart?.();
  };
  utterance.onend = () => finish(started);
  utterance.onerror = () => finish(false);
  if (synth.speaking || synth.pending) synth.cancel();
  try {
    synth.speak(utterance);
  } catch {
    finish(false);
  }
  return cancel;
}
