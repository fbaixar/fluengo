import { uiLocale } from '../locale.ts';
const pt = {
  novaVersaoDisponivel: 'Nova versão disponível.',
  atualizarAgora: 'Atualizar agora',
};
const es: typeof pt = {
  novaVersaoDisponivel: 'Hay una nueva versión.',
  atualizarAgora: 'Actualizar ahora',
};
export const en: typeof pt = {
  novaVersaoDisponivel: 'A new version is available.',
  atualizarAgora: 'Update now',
};
export const copy = () => (uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt);
