import { uiLocale } from '../language/locale.ts';
import { copy } from '../language/messages/pages.ts';
import type { CourseId, Level } from '@fluengo/contracts';

export const levelName: Record<Level, string> = {
  get 'pre-a1'() {
    return copy().preA;
  },
  a1: 'A1',
  a2: 'A2',
  b1: 'B1',
  b2: 'B2',
  c1: 'C1',
};
export const courseName: Record<CourseId, string> = {
  get en() {
    return copy().tituloIngles;
  },
  get 'es-CO'() {
    return copy().espanhol;
  },
  get 'en-es'() {
    return copy().inglesParaQuemFalaEspanhol;
  },
  get 'pt-BR'() {
    return copy().portuguesParaQuemFalaEspanhol;
  },
  'en-it': 'Inglese',
  'pt-it': 'Portoghese',
  'es-it': 'Spagnolo',
  'es-en': 'Spanish',
  'pt-en': 'Portuguese',
  get it() {
    return copy().italiano;
  },
  get 'it-es'() {
    return copy().italiano;
  },
  get 'it-en'() {
    return copy().italiano;
  },
};
/** Nome do idioma-alvo; use os dados do curso quando disponíveis. */
export const language: Record<CourseId, string> = {
  get en() {
    return copy().ingles;
  },
  get 'es-CO'() {
    return copy().espanholIdioma;
  },
  get 'en-es'() {
    return copy().ingles;
  },
  get 'pt-BR'() {
    return copy().portugues;
  },
  get 'en-it'() {
    return copy().ingles;
  },
  get 'es-it'() {
    return copy().espanholIdioma;
  },
  get 'pt-it'() {
    return copy().portugues;
  },
  get 'es-en'() {
    return copy().espanholIdioma;
  },
  get 'pt-en'() {
    return copy().portugues;
  },
  get it() {
    return copy().italianoIdioma;
  },
  get 'it-es'() {
    return copy().italianoIdioma;
  },
  get 'it-en'() {
    return copy().italianoIdioma;
  },
};

export function courseTitle(course: { id: CourseId; title: string }) {
  return uiLocale() === 'es-CO' ? courseName[course.id] : course.title;
}
