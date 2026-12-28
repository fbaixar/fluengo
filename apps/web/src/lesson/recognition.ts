// Reconhecimento de fala do navegador, onde existir. O microfone só é pedido no toque.
import type { CourseId } from '@fluengo/contracts';
import { locales } from '../audio/voice.ts';

interface Recognition {
  lang: string;
  onresult: ((event: { results: { transcript: string }[][] }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechend: (() => void) | null;
  start(): void;
  abort(): void;
}
type Constructor = new () => Recognition;

function recognizer() {
  const scope = globalThis as {
    SpeechRecognition?: Constructor;
    webkitSpeechRecognition?: Constructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

export const canListen = () => recognizer() !== undefined;

export function listen(
  course: CourseId,
  heard: (transcript: string) => void,
  failed: (error: string) => void,
  speechEnded?: () => void,
): () => void {
  const Api = recognizer();
  if (!Api) {
    failed('unsupported');
    return () => {};
  }
  const recognition = new Api();
  let over = false;
  const finish = (act: () => void) => {
    if (over) return;
    over = true;
    act();
  };
  recognition.lang = locales[course][0]!;
  recognition.onresult = (event) => {
    const transcript = event.results[0]?.[0]?.transcript.slice(0, 500) ?? '';
    finish(/\S/.test(transcript) ? () => heard(transcript) : () => failed('no-speech'));
  };
  recognition.onerror = (event) => finish(() => failed(event.error));
  recognition.onend = () => finish(() => failed('no-speech'));
  recognition.onspeechend = () => speechEnded?.();
  try {
    recognition.start();
  } catch {
    finish(() => failed('start'));
  }
  return () => {
    over = true;
    recognition.abort();
  };
}
