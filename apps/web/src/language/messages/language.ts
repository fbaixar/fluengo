import { uiLocale } from '../locale.ts';
const pt = { espanholIdioma: 'espanhol', ingles: 'inglês', portugues: 'português' };
const es: typeof pt = { espanholIdioma: 'español', ingles: 'inglés', portugues: 'portugués' };
export const en: typeof pt = {
  espanholIdioma: 'Spanish',
  ingles: 'English',
  portugues: 'Portuguese',
};
export const copy = () => (uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt);
