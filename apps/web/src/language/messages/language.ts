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
export const it: typeof pt = {
  espanholIdioma: 'spagnolo',
  ingles: 'inglese',
  italiano: 'italiano',
  portugues: 'portoghese',
};
export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
