// Textos novos da conexão, reunidos nos dois idiomas até o mecanismo de tradução do PR 049.
import type { LearnerLocale } from '@fluengo/contracts';

export const connectionTexts = {
  'pt-BR': {
    offlineTitle: 'Sem internet',
    offlineBody: 'O Fluengo precisa de conexão para funcionar. Confira a internet e tente de novo.',
    offlineAuto: 'Quando a internet voltar, o site abre sozinho.',
    pauseTitle: 'Sem internet',
    pauseBody:
      'A conexão caiu. Sua atividade está pausada e continua de onde parou quando a internet voltar.',
    pauseSaved: 'O que você já respondeu fica guardado para enviar depois.',
    requiredTitle: 'Sem internet',
    requiredBody: 'Para começar uma atividade nova, conecte-se à internet.',
    retry: 'Tentar de novo',
    retrying: 'Tentando de novo…',
    home: 'Voltar ao início',
  },
  'es-CO': {
    offlineTitle: 'Sin internet',
    offlineBody:
      'Fluengo necesita conexión para funcionar. Revisa tu internet e inténtalo de nuevo.',
    offlineAuto: 'Cuando vuelva internet, el sitio se abre solo.',
    pauseTitle: 'Sin internet',
    pauseBody:
      'Se perdió la conexión. Tu actividad está en pausa y sigue donde quedó cuando vuelva internet.',
    pauseSaved: 'Lo que ya respondiste queda guardado para enviarlo después.',
    requiredTitle: 'Sin internet',
    requiredBody: 'Para empezar una actividad nueva, conéctate a internet.',
    retry: 'Intentar de nuevo',
    retrying: 'Intentando de nuevo…',
    home: 'Volver al inicio',
  },
} as const;

export type ConnectionText = (typeof connectionTexts)[LearnerLocale];
