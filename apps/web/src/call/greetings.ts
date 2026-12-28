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
