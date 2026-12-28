import { uiLocale } from '../locale.ts';
const pt = {
  semArmazenamento: 'sem armazenamento',
  oAparelhoNaoDeixouGuardar: 'O aparelho não deixou guardar.',
  aContaDesteNavegadorMudou: 'A conta deste navegador mudou.',
  aRespostaAindaNaoFoiAceita: 'A resposta ainda não foi aceita.',
  travaEntreAbas: 'Não foi possível reservar a trava entre abas',
};
const es: typeof pt = {
  semArmazenamento: 'sin almacenamiento',
  oAparelhoNaoDeixouGuardar: 'El dispositivo no permitió guardar los datos.',
  aContaDesteNavegadorMudou: 'Cambió la cuenta de este navegador.',
  aRespostaAindaNaoFoiAceita: 'Aún no se ha aceptado la respuesta.',
  travaEntreAbas: 'No pudimos reservar el turno entre pestañas.',
};
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
