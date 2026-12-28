// A saudação é fixa: a chamada começa na hora, sem gastar um pedido à IA.
import type { CourseId } from '@fluengo/contracts';
import type { Line } from './machine.ts';

const pt = 'Oi! Eu sou o Flui. Sobre o que você quer conversar hoje?';
const es = '¡Hola! Soy Flui. ¿De qué quieres hablar hoy?';
const en = 'Hi! I’m Flui. What would you like to talk about today?';

export const greetings: Record<CourseId, Line> = {
  en: { text: en, translation: pt },
  'es-CO': { text: es, translation: pt },
  'en-es': { text: en, translation: es },
  'pt-BR': { text: pt, translation: es },
};

/** Ajuda no silêncio, também fixa: não gasta pedido à IA. */
const help = {
  pt: ['Sem pressa. Estou ouvindo.', 'Pode ser uma palavra só. Ou toque em Me ajuda.'],
  es: ['Tranquilo, te escucho.', 'Puede ser una sola palabra. O toca Me ajuda.'],
  en: ['Take your time. I’m listening.', 'One word is fine. Or tap Me ajuda.'],
} as const;
const pair = (text: keyof typeof help, translation: keyof typeof help): Line[] =>
  help[text].map((line, i) => ({ text: line, translation: help[translation][i]! }));

export const nudges: Record<CourseId, Line[]> = {
  en: pair('en', 'pt'),
  'es-CO': pair('es', 'pt'),
  'en-es': pair('en', 'es'),
  'pt-BR': pair('pt', 'es'),
};
