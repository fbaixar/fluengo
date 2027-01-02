import { uiLocale } from '../locale.ts';
const pt = {
  connecting: 'Conectando…',
  offlineTitle: 'Sem internet',
  offlineBody: 'O Fluengo precisa de conexão para funcionar. Confira a internet e tente de novo.',
  offlineAuto: 'Quando a internet voltar, o site abre sozinho.',
  pauseTitle: 'Sem internet',
  pauseBody:
    'A conexão caiu. Sua atividade está pausada e continua de onde parou quando a internet voltar.',
  pauseSaved: 'O que você já respondeu fica guardado para enviar depois.',
  serverTitle: 'Servidor indisponível',
  serverBody: 'O servidor do Fluengo não está respondendo agora. Tente de novo em instantes.',
  serverAuto: 'Assim que o servidor responder, o site volta sozinho.',
  serverPauseTitle: 'Servidor indisponível',
  serverPauseBody:
    'O servidor do Fluengo não está respondendo. Sua atividade está pausada e continua de onde parou quando ele voltar.',
  serverRequiredBody:
    'O servidor do Fluengo não está respondendo agora. Tente de novo em instantes.',
  requiredTitle: 'Sem internet',
  requiredBody: 'Para começar uma atividade nova, conecte-se à internet.',
  retry: 'Tentar de novo',
  retrying: 'Tentando de novo…',
  home: 'Voltar ao início',
};
const es: typeof pt = {
  connecting: 'Conectando…',
  offlineTitle: 'Sin internet',
  offlineBody: 'Fluengo necesita conexión para funcionar. Revisa tu internet e inténtalo de nuevo.',
  offlineAuto: 'Cuando vuelva internet, el sitio se abre solo.',
  pauseTitle: 'Sin internet',
  pauseBody:
    'Se perdió la conexión. Tu actividad está en pausa y sigue donde quedó cuando vuelva internet.',
  pauseSaved: 'Lo que ya respondiste queda guardado para enviarlo después.',
  serverTitle: 'Servidor no disponible',
  serverBody:
    'El servidor de Fluengo no está respondiendo ahora. Intenta de nuevo en unos instantes.',
  serverAuto: 'Cuando el servidor responda, el sitio vuelve solo.',
  serverPauseTitle: 'Servidor no disponible',
  serverPauseBody:
    'El servidor de Fluengo no está respondiendo. Tu actividad está en pausa y sigue donde quedó cuando vuelva.',
  serverRequiredBody:
    'El servidor de Fluengo no está respondiendo ahora. Intenta de nuevo en unos instantes.',
  requiredTitle: 'Sin internet',
  requiredBody: 'Para empezar una actividad nueva, conéctate a internet.',
  retry: 'Intentar de nuevo',
  retrying: 'Intentando de nuevo…',
  home: 'Volver al inicio',
};
export const en: typeof pt = {
  connecting: 'Connecting…',
  offlineTitle: 'No internet',
  offlineBody: 'Fluengo needs a connection to work. Check your internet and try again.',
  offlineAuto: 'When the internet comes back, the site will open on its own.',
  pauseTitle: 'No internet',
  pauseBody:
    'The connection dropped. Your activity is paused and will pick up where you left off when the internet comes back.',
  pauseSaved: "What you've already answered is saved to send later.",
  serverTitle: 'Server unavailable',
  serverBody: "Fluengo's server isn't responding right now. Try again in a moment.",
  serverAuto: 'As soon as the server responds, the site will come back on its own.',
  serverPauseTitle: 'Server unavailable',
  serverPauseBody:
    "Fluengo's server isn't responding. Your activity is paused and will pick up where it left off when it's back.",
  serverRequiredBody: "Fluengo's server isn't responding right now. Try again in a moment.",
  requiredTitle: 'No internet',
  requiredBody: 'To start a new activity, connect to the internet.',
  retry: 'Try again',
  retrying: 'Trying again…',
  home: 'Back to home',
};
export const it: typeof pt = {
  connecting: 'Connessione…',
  offlineTitle: 'Connessione assente',
  offlineBody: 'Fluengo richiede una connessione. Controlla la rete e riprova.',
  offlineAuto: 'Il sito si aprirà automaticamente quando tornerà la connessione.',
  pauseTitle: 'Connessione assente',
  pauseBody:
    'La connessione si è interrotta. L’attività è in pausa e riprenderà da dove eri quando tornerà la rete.',
  pauseSaved: 'Le risposte sono salvate e verranno inviate più tardi.',
  serverTitle: 'Server non disponibile',
  serverBody: 'Il server di Fluengo non risponde. Riprova tra poco.',
  serverAuto: 'Il sito si riaprirà appena il server risponderà.',
  serverPauseTitle: 'Server non disponibile',
  serverPauseBody:
    'Il server di Fluengo non risponde. L’attività è in pausa e riprenderà dallo stesso punto appena possibile.',
  serverRequiredBody: 'Il server di Fluengo non risponde. Riprova tra poco.',
  requiredTitle: 'Connessione assente',
  requiredBody: 'Per iniziare una nuova attività, connettiti a Internet.',
  retry: 'Riprova',
  retrying: 'Nuovo tentativo…',
  home: 'Torna alla pagina iniziale',
};
export type ConnectionText = typeof pt | typeof es | typeof en | typeof it;
export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
