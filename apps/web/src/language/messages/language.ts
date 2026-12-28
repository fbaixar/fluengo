import { uiLocale } from '../locale.ts';
const pt = { espanholIdioma: 'espanhol', ingles: 'inglês', portugues: 'português' };
const es: typeof pt = { espanholIdioma: 'español', ingles: 'inglés', portugues: 'portugués' };
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
