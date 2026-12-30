// Voz do aparelho, na ordem de idiomas do DESIGN.md. Ainda não há áudio gravado no conteúdo.
import type { CourseId } from '@fluengo/contracts';
import { courseTargetLocale, voiceLocales, type CourseLike } from '../language/course.ts';
import { playRecorded, recordedName } from './recorded.ts';
import { readSpeed } from './speed.ts';

export const locales: Record<CourseId, string[]> = {
  en: ['en-US'],
  'es-CO': ['es-CO', 'es-MX', 'es-US', 'es-419'],
  'en-es': ['en-US'],
  'pt-BR': ['pt-BR'],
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

/** `done(false)` quando não há como falar. Devolve o cancelamento. */
export function speak(
  text: string,
  course: CourseLike,
  done: (spoken: boolean) => void,
  options: SpeakOptions = {},
): () => void {
  // Só o curso de português tem áudio gravado por enquanto; o que faltar sai na voz do aparelho.
  const locale = courseTargetLocale(course);
  if (options.recorded === false || locale !== 'pt-BR' || !globalThis.Audio) {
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
