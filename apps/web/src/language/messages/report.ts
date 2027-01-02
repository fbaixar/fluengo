import { formatValue, uiLocale } from '../locale.ts';

const pt = {
  avisarErro: 'Avisar um erro',
  titulo: 'Avisar um erro nesta lição',
  instrucao: 'Conte o que aconteceu. Você pode avisar sem conta.',
  tipo: 'Tipo de erro',
  tipoResposta: 'Resposta certa não aceita',
  tipoTraducao: 'Tradução',
  tipoAudio: 'Áudio',
  tipoTexto: 'Texto',
  tipoOutro: 'Outro',
  observacao: 'Observação (opcional)',
  enviar: 'Enviar aviso',
  enviando: 'Enviando…',
  tentarDeNovo: 'Tentar de novo',
  obrigado: 'Obrigado! Recebemos seu aviso.',
  fechar: 'Fechar',
  naoDeuParaEnviar: 'Não foi possível enviar o aviso agora. Tente de novo.',
  semConexao: 'Sem conexão. Confira a internet e tente de novo.',
  muitasTentativas: 'Muitas tentativas. Espere um pouco e tente de novo.',
  muitasTentativasEm: (value: string | number) =>
    `Muitas tentativas. Tente de novo em ${formatValue(value)} s.`,
};

const es: typeof pt = {
  avisarErro: 'Avisar de un error',
  titulo: 'Avisar de un error en esta lección',
  instrucao: 'Cuenta lo que pasó. Puedes avisar sin cuenta.',
  tipo: 'Tipo de error',
  tipoResposta: 'Respuesta correcta no aceptada',
  tipoTraducao: 'Traducción',
  tipoAudio: 'Audio',
  tipoTexto: 'Texto',
  tipoOutro: 'Otro',
  observacao: 'Observación (opcional)',
  enviar: 'Enviar aviso',
  enviando: 'Enviando…',
  tentarDeNovo: 'Intentar de nuevo',
  obrigado: '¡Gracias! Recibimos tu aviso.',
  fechar: 'Cerrar',
  naoDeuParaEnviar: 'No pudimos enviar el aviso ahora. Inténtalo de nuevo.',
  semConexao: 'Sin conexión. Revisa internet e inténtalo de nuevo.',
  muitasTentativas: 'Demasiados intentos. Espera un poco e inténtalo de nuevo.',
  muitasTentativasEm: (value: string | number) =>
    `Demasiados intentos. Vuelve a intentarlo en ${formatValue(value)} s.`,
};

export const en: typeof pt = {
  avisarErro: 'Report a mistake',
  titulo: 'Report a mistake in this lesson',
  instrucao: 'Tell us what happened. You can report without an account.',
  tipo: 'Type of mistake',
  tipoResposta: 'Correct answer not accepted',
  tipoTraducao: 'Translation',
  tipoAudio: 'Audio',
  tipoTexto: 'Text',
  tipoOutro: 'Other',
  observacao: 'Note (optional)',
  enviar: 'Send report',
  enviando: 'Sending…',
  tentarDeNovo: 'Try again',
  obrigado: 'Thank you! We got your report.',
  fechar: 'Close',
  naoDeuParaEnviar: "Couldn't send the report right now. Try again.",
  semConexao: "You're offline. Check your internet connection and try again.",
  muitasTentativas: 'Too many attempts. Wait a bit and try again.',
  muitasTentativasEm: (value: string | number) =>
    `Too many attempts. Try again in ${formatValue(value)} s.`,
};

export const it: typeof pt = {
  avisarErro: 'Segnala un errore',
  titulo: 'Segnala un errore in questa lezione',
  instrucao: 'Raccontaci cos’è successo. Puoi inviare una segnalazione anche senza account.',
  tipo: 'Tipo di errore',
  tipoResposta: 'Risposta corretta non accettata',
  tipoTraducao: 'Traduzione',
  tipoAudio: 'Audio',
  tipoTexto: 'Testo',
  tipoOutro: 'Altro',
  observacao: 'Nota (facoltativa)',
  enviar: 'Invia segnalazione',
  enviando: 'Invio…',
  tentarDeNovo: 'Riprova',
  obrigado: 'Grazie! Abbiamo ricevuto la segnalazione.',
  fechar: 'Chiudi',
  naoDeuParaEnviar: 'Invio della segnalazione non riuscito. Riprova.',
  semConexao: 'Sei offline. Controlla la connessione e riprova.',
  muitasTentativas: 'Troppi tentativi. Attendi un po’ e riprova.',
  muitasTentativasEm: (value: string | number) =>
    `Troppi tentativi. Riprova tra ${formatValue(value)} s.`,
};

export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
