// Falas fixas do Flui: a chamada começa e ajuda no silêncio sem gastar pedido à IA. A fala vai no
// idioma-alvo e a tradução no idioma do aluno, os dois tirados dos dados do curso.
import type { Course } from '@fluengo/contracts';
import { courseAudience, courseTargetLocale, type CourseLike } from '../language/course.ts';
import { copy } from '../language/messages/call.ts';
import type { Line } from './machine.ts';

const texts: Record<
  Course['locale'],
  { hello: string; nudges: readonly ((help: string) => string)[] }
> = {
  'en-US': {
    hello: 'Hi! I’m Flui. What would you like to talk about today?',
    nudges: [() => 'Take your time. I’m listening.', (help) => `One word is fine. Or tap ${help}.`],
  },
  'es-CO': {
    hello: '¡Hola! Soy Flui. ¿De qué quieres hablar hoy?',
    nudges: [
      () => 'Tranquilo, te escucho.',
      (help) => `Puede ser una sola palabra. O toca ${help}.`,
    ],
  },
  'pt-BR': {
    hello: 'Oi! Eu sou o Flui. Sobre o que você quer conversar hoje?',
    nudges: [
      () => 'Sem pressa. Estou ouvindo.',
      (help) => `Pode ser uma palavra só. Ou toque em ${help}.`,
    ],
  },
  'it-IT': {
    hello: 'Ciao! Sono Flui. Di cosa vuoi parlare oggi?',
    nudges: [
      () => 'Con calma. Ti ascolto.',
      (help) => `Va bene anche una parola sola. Oppure tocca ${help}.`,
    ],
  },
};

const sides = (course: CourseLike) =>
  [texts[courseTargetLocale(course)], texts[courseAudience(course)]] as const;

export function greeting(course: CourseLike): Line {
  const [target, learner] = sides(course);
  return { text: target.hello, translation: learner.hello };
}

export function nudges(course: CourseLike): Line[] {
  const [target, learner] = sides(course);
  const help = copy().ajuda;
  return target.nudges.map((text, i) => ({
    text: text(help),
    translation: learner.nudges[i]!(help),
  }));
}
