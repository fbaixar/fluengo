import { uiLocale } from '../locale.ts';
const pt = {
  espanholIdioma: 'espanhol',
  ingles: 'inglês',
  italiano: 'italiano',
  portugues: 'português',
};
const es: typeof pt = {
  espanholIdioma: 'español',
  ingles: 'inglés',
  italiano: 'italiano',
  portugues: 'portugués',
};
export const en: typeof pt = {
  espanholIdioma: 'Spanish',
  ingles: 'English',
  italiano: 'Italian',
  portugues: 'Portuguese',
};
export const copy = () => (uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt);
