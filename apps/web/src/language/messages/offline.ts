import { uiLocale } from '../locale.ts';
const pt = {
  novaVersaoDisponivel: 'Nova versão disponível.',
  atualizarAgora: 'Atualizar agora',
};
const es: typeof pt = {
  novaVersaoDisponivel: 'Hay una nueva versión.',
  atualizarAgora: 'Actualizar ahora',
};
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
