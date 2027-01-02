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
export const en: typeof pt = {
  semArmazenamento: 'no storage',
  oAparelhoNaoDeixouGuardar: "The device didn't allow saving.",
  aContaDesteNavegadorMudou: 'The account on this browser changed.',
  aRespostaAindaNaoFoiAceita: "The answer hasn't been accepted yet.",
  travaEntreAbas: "Couldn't reserve the cross-tab lock.",
};
export const it: typeof pt = {
  semArmazenamento: 'memoria non disponibile',
  oAparelhoNaoDeixouGuardar: 'Il dispositivo non ha consentito il salvataggio.',
  aContaDesteNavegadorMudou: 'L’account in questo browser è cambiato.',
  aRespostaAindaNaoFoiAceita: 'La risposta non è ancora stata accettata.',
  travaEntreAbas: 'Impossibile ottenere l’accesso esclusivo tra le schede.',
};
export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
