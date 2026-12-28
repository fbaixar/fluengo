// Reconhecimento de fala do navegador, onde existir. O microfone só é pedido no toque.
import { voiceLocales, type CourseLike } from '../language/course.ts';

interface Recognition {
  lang: string;
  onresult: ((event: { results: { transcript: string }[][] }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
type Constructor = new () => Recognition;

export function listen(
  course: CourseLike,
  heard: (transcript: string) => void,
  failed: () => void,
): () => void {
  const scope = globalThis as {
    SpeechRecognition?: Constructor;
    webkitSpeechRecognition?: Constructor;
  };
  const Api = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  if (!Api) {
    failed();
    return () => {};
  }
  const recognition = new Api();
  let over = false;
  const finish = (act: () => void) => {
    if (over) return;
    over = true;
    act();
  };
  recognition.lang = voiceLocales(course)[0]!;
  recognition.onresult = (event) => {
    const transcript = event.results[0]?.[0]?.transcript.slice(0, 500) ?? '';
    finish(/\S/.test(transcript) ? () => heard(transcript) : failed);
  };
  recognition.onerror = () => finish(failed);
  recognition.onend = () => finish(failed);
  try {
    recognition.start();
  } catch {
    finish(failed);
  }
  return () => {
    over = true;
    recognition.abort();
  };
}
