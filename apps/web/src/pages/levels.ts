import type { CourseId, Level } from '@fluengo/contracts';

export const levelName: Record<Level, string> = { 'pre-a1': 'Pré-A1', a1: 'A1' };
export const courseName: Record<CourseId, string> = {
  en: 'Inglês',
  'es-CO': 'Espanhol',
  'en-es': 'Inglês para quem fala espanhol',
  'pt-BR': 'Português para quem fala espanhol',
};
/** Nome do idioma-alvo; use os dados do curso quando disponíveis. */
export const language: Record<CourseId, string> = {
  en: 'inglês',
  'es-CO': 'espanhol',
  'en-es': 'inglês',
  'pt-BR': 'português',
};
