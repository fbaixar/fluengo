import { plural, uiLocale, formatValue } from '../locale.ts';
const pt = {
  enviando: 'Enviando...',
  continuar: 'Continuar',
  de: 'de',
  tentarDeNovo: 'Tentar de novo',
  digiteUmaResposta: 'Digite uma resposta.',
  conferir: 'Conferir',
  revisaoDoDia: 'Revisão do dia',
  acerto: 'Acerto!',
  quase: 'Quase!',
  significa: (v0: string | number, v1: string | number) =>
    `“${formatValue(v0)}” significa “${formatValue(v1)}”.`,
  soFaltouOAcentoSignifica: (v0: string | number, v1: string | number, v2: string | number) =>
    `Só faltou o acento: “${formatValue(v0)}”. “${formatValue(v1)}” significa “${formatValue(v2)}”.`,
  aindaNao: 'Ainda não',
  aRespostaCertaESignifica: (v0: string | number, v1: string | number, v2: string | number) =>
    `A resposta certa é “${formatValue(v0)}”. “${formatValue(v1)}” significa “${formatValue(v2)}”.`,
  suaRespostaEstaGuardadaParaEnviar: 'Sua resposta está guardada para enviar depois.',
  naoFoiPossivelSalvarSuaResposta:
    'Não foi possível salvar sua resposta no aparelho. Tente de novo quando a conexão voltar.',
  naoDeuParaEnviarAgoraSua: 'Não deu para enviar agora. Sua resposta está guardada.',
  naoDeuParaEnviarNemSalvar:
    'Não deu para enviar nem salvar sua resposta no aparelho. Tente de novo.',
  voceEstaSemConexaoPodeResponder: 'Você está sem conexão. Pode responder e tentar enviar depois.',
  nadaParaRevisarHoje: 'Nada para revisar hoje',
  respostasAguardandoEnvio: 'Respostas aguardando envio',
  voceEstaEmDiaVolteAmanha:
    'Você está em dia. Volte amanhã ou faça uma lição para continuar praticando.',
  respostaAguardandoEnvio: '1 resposta aguardando envio.',
  totalPendente: (v0: string | number) => `${formatValue(v0)} respostas aguardando envio.`,
  enviandoSuaResposta: 'Enviando sua resposta...',
  voltar: 'Voltar',
  revisaoConcluida: 'Revisão concluída',
  voceRevisou: (n: number) => `Você revisou ${formatValue(n)} ${plural(n, 'palavra', 'palavras')}.`,
  letras: (n: number) => `${formatValue(n)} ${plural(n, 'letra', 'letras')}`,
  acertos: 'Acertos:',
  paraRever: 'Para rever:',
  xpRecebido: 'XP recebido:',
  semConexaoParteDasRespostasNao: 'Sem conexão. Parte das respostas não foi salva no aparelho.',
  semConexaoElasSeraoEnviadasQuando: 'Sem conexão. Elas serão enviadas quando a conexão voltar.',
  tentarEnviarDeNovo: 'Tentar enviar de novo',
  comoSeDiz: 'Como se diz',
  progressoDaRevisao: 'Progresso da revisão',
  escrevaEm: 'Escreva em',
  suaRespostaEm: 'Sua resposta em',
  dica: 'Dica',
  suaResposta: 'Sua resposta: “',
  preparandoSuaResposta: 'Preparando sua resposta...',
  respostaEnviada: 'Resposta enviada.',
  palavrasE: (v0: string | number, v1: string | number) =>
    `${formatValue(v0)} palavras e ${formatValue(v1)}`,
  comecaComETem: (v0: string | number, v1: string | number) =>
    `Começa com “${formatValue(v0)}” e tem ${formatValue(v1)}.`,
};
const es: typeof pt = {
  enviando: 'Enviando...',
  continuar: 'Continuar',
  de: 'de',
  tentarDeNovo: 'Intentar de nuevo',
  digiteUmaResposta: 'Escribe una respuesta.',
  conferir: 'Comprobar',
  revisaoDoDia: 'Repaso del día',
  acerto: '¡Acertaste!',
  quase: '¡Casi!',
  significa: (v0: string | number, v1: string | number) =>
    `“${formatValue(v0)}” significa “${formatValue(v1)}”.`,
  soFaltouOAcentoSignifica: (v0: string | number, v1: string | number, v2: string | number) =>
    `Solo faltó la tilde: “${formatValue(v0)}”. “${formatValue(v1)}” significa “${formatValue(v2)}”.`,
  aindaNao: 'Todavía no',
  aRespostaCertaESignifica: (v0: string | number, v1: string | number, v2: string | number) =>
    `La respuesta correcta es “${formatValue(v0)}”. “${formatValue(v1)}” significa “${formatValue(v2)}”.`,
  suaRespostaEstaGuardadaParaEnviar: 'Guardamos tu respuesta para enviarla después.',
  naoFoiPossivelSalvarSuaResposta:
    'No pudimos guardar tu respuesta en el dispositivo. Inténtalo cuando vuelva la conexión.',
  naoDeuParaEnviarAgoraSua: 'No pudimos enviarla. Guardamos tu respuesta.',
  naoDeuParaEnviarNemSalvar: 'No pudimos enviar ni guardar tu respuesta. Inténtalo de nuevo.',
  voceEstaSemConexaoPodeResponder:
    'Estás sin conexión. Puedes responder y volver a intentar el envío después.',
  nadaParaRevisarHoje: 'No hay nada que repasar hoy',
  respostasAguardandoEnvio: 'Respuestas pendientes de envío',
  voceEstaEmDiaVolteAmanha:
    'Estás al día. Vuelve mañana o haz una lección para seguir practicando.',
  respostaAguardandoEnvio: '1 respuesta pendiente de envío.',
  totalPendente: (v0: string | number) => `${formatValue(v0)} respuestas pendientes de envío.`,
  enviandoSuaResposta: 'Enviando tu respuesta...',
  voltar: 'Volver',
  revisaoConcluida: 'Repaso completado',
  voceRevisou: (n: number) => `Repasaste ${formatValue(n)} ${plural(n, 'palabra', 'palabras')}.`,
  letras: (n: number) => `${formatValue(n)} ${plural(n, 'letra', 'letras')}`,
  acertos: 'Aciertos:',
  paraRever: 'Para repasar:',
  xpRecebido: 'XP recibidos:',
  semConexaoParteDasRespostasNao:
    'Sin conexión. Algunas respuestas no se guardaron en el dispositivo.',
  semConexaoElasSeraoEnviadasQuando: 'Sin conexión. Se enviarán cuando vuelva la conexión.',
  tentarEnviarDeNovo: 'Volver a enviar',
  comoSeDiz: '¿Cómo se dice',
  progressoDaRevisao: 'Progreso del repaso',
  escrevaEm: 'Escribe en',
  suaRespostaEm: 'Tu respuesta en',
  dica: 'Pista',
  suaResposta: 'Tu respuesta: “',
  preparandoSuaResposta: 'Preparando tu respuesta...',
  respostaEnviada: 'Respuesta enviada.',
  palavrasE: (v0: string | number, v1: string | number) =>
    `${formatValue(v0)} palabras y ${formatValue(v1)}`,
  comecaComETem: (v0: string | number, v1: string | number) =>
    `Empieza con “${formatValue(v0)}” y tiene ${formatValue(v1)}.`,
};
export const en: typeof pt = {
  enviando: 'Sending...',
  continuar: 'Continue',
  de: 'of',
  tentarDeNovo: 'Try again',
  digiteUmaResposta: 'Type an answer.',
  conferir: 'Check',
  revisaoDoDia: "Today's review",
  acerto: 'Correct!',
  quase: 'Almost!',
  significa: (v0: string | number, v1: string | number) =>
    `“${formatValue(v0)}” means “${formatValue(v1)}”.`,
  soFaltouOAcentoSignifica: (v0: string | number, v1: string | number, v2: string | number) =>
    `You just missed the accent: “${formatValue(v0)}”. “${formatValue(v1)}” means “${formatValue(v2)}”.`,
  aindaNao: 'Not yet',
  aRespostaCertaESignifica: (v0: string | number, v1: string | number, v2: string | number) =>
    `The correct answer is “${formatValue(v0)}”. “${formatValue(v1)}” means “${formatValue(v2)}”.`,
  suaRespostaEstaGuardadaParaEnviar: 'Your answer is saved to send later.',
  naoFoiPossivelSalvarSuaResposta:
    "Couldn't save your answer on this device. Try again when the connection is back.",
  naoDeuParaEnviarAgoraSua: "Couldn't send right now. Your answer is saved.",
  naoDeuParaEnviarNemSalvar: "Couldn't send or save your answer on this device. Try again.",
  voceEstaSemConexaoPodeResponder: "You're offline. You can answer and try sending later.",
  nadaParaRevisarHoje: 'Nothing to review today',
  respostasAguardandoEnvio: 'Answers waiting to be sent',
  voceEstaEmDiaVolteAmanha:
    "You're all caught up. Come back tomorrow or do a lesson to keep practicing.",
  respostaAguardandoEnvio: '1 answer waiting to be sent.',
  totalPendente: (v0: string | number) => `${formatValue(v0)} answers waiting to be sent.`,
  enviandoSuaResposta: 'Sending your answer...',
  voltar: 'Back',
  revisaoConcluida: 'Review complete',
  voceRevisou: (n: number) => `You reviewed ${formatValue(n)} ${plural(n, 'word', 'words')}.`,
  letras: (n: number) => `${formatValue(n)} ${plural(n, 'letter', 'letters')}`,
  acertos: 'Correct:',
  paraRever: 'To review again:',
  xpRecebido: 'XP received:',
  semConexaoParteDasRespostasNao: "You're offline. Some answers weren't saved on this device.",
  semConexaoElasSeraoEnviadasQuando: "You're offline. They'll be sent when the connection is back.",
  tentarEnviarDeNovo: 'Try sending again',
  comoSeDiz: 'How do you say',
  progressoDaRevisao: 'Review progress',
  escrevaEm: 'Write in',
  suaRespostaEm: 'Your answer in',
  dica: 'Hint',
  suaResposta: 'Your answer: “',
  preparandoSuaResposta: 'Preparing your answer...',
  respostaEnviada: 'Answer sent.',
  palavrasE: (v0: string | number, v1: string | number) =>
    `${formatValue(v0)} words and ${formatValue(v1)}`,
  comecaComETem: (v0: string | number, v1: string | number) =>
    `Starts with “${formatValue(v0)}” and has ${formatValue(v1)}.`,
};
export const it: typeof pt = {
  enviando: 'Invio…',
  continuar: 'Continua',
  de: 'di',
  tentarDeNovo: 'Riprova',
  digiteUmaResposta: 'Scrivi una risposta.',
  conferir: 'Verifica',
  revisaoDoDia: 'Ripasso di oggi',
  acerto: 'Esatto!',
  quase: 'Quasi!',
  significa: (v0: string | number, v1: string | number) =>
    `“${formatValue(v0)}” significa “${formatValue(v1)}”.`,
  soFaltouOAcentoSignifica: (v0: string | number, v1: string | number, v2: string | number) =>
    `Manca solo l’accento: “${formatValue(v0)}”. “${formatValue(v1)}” significa “${formatValue(v2)}”.`,
  aindaNao: 'Non ancora',
  aRespostaCertaESignifica: (v0: string | number, v1: string | number, v2: string | number) =>
    `La risposta corretta è “${formatValue(v0)}”. “${formatValue(v1)}” significa “${formatValue(v2)}”.`,
  suaRespostaEstaGuardadaParaEnviar: 'Risposta salvata per l’invio successivo.',
  naoFoiPossivelSalvarSuaResposta:
    'Impossibile salvare la risposta su questo dispositivo. Riprova quando torna la connessione.',
  naoDeuParaEnviarAgoraSua: 'Invio non riuscito. La risposta è salvata.',
  naoDeuParaEnviarNemSalvar:
    'Impossibile inviare o salvare la risposta su questo dispositivo. Riprova.',
  voceEstaSemConexaoPodeResponder: 'Sei offline. Puoi rispondere e riprovare a inviare più tardi.',
  nadaParaRevisarHoje: 'Niente da ripassare oggi',
  respostasAguardandoEnvio: 'Risposte in attesa di invio',
  voceEstaEmDiaVolteAmanha:
    'Sei in pari. Torna domani o fai una lezione per continuare a esercitarti.',
  respostaAguardandoEnvio: '1 risposta in attesa di invio.',
  totalPendente: (v0: string | number) => `${formatValue(v0)} risposte in attesa di invio.`,
  enviandoSuaResposta: 'Invio della risposta…',
  voltar: 'Indietro',
  revisaoConcluida: 'Ripasso completato',
  voceRevisou: (n: number) => `Hai ripassato ${formatValue(n)} ${plural(n, 'parola', 'parole')}.`,
  letras: (n: number) => `${formatValue(n)} ${plural(n, 'lettera', 'lettere')}`,
  acertos: 'Risposte corrette:',
  paraRever: 'Da ripassare ancora:',
  xpRecebido: 'XP ricevuti:',
  semConexaoParteDasRespostasNao:
    'Sei offline. Alcune risposte non sono state salvate su questo dispositivo.',
  semConexaoElasSeraoEnviadasQuando: 'Sei offline. Verranno inviate quando tornerà la connessione.',
  tentarEnviarDeNovo: 'Riprova a inviare',
  comoSeDiz: 'Come si dice',
  progressoDaRevisao: 'Avanzamento del ripasso',
  escrevaEm: 'Scrivi in',
  suaRespostaEm: 'La tua risposta in',
  dica: 'Suggerimento',
  suaResposta: 'La tua risposta: “',
  preparandoSuaResposta: 'Preparazione della risposta…',
  respostaEnviada: 'Risposta inviata.',
  palavrasE: (v0: string | number, v1: string | number) =>
    `${formatValue(v0)} parole e ${formatValue(v1)}`,
  comecaComETem: (v0: string | number, v1: string | number) =>
    `Inizia con “${formatValue(v0)}” e ha ${formatValue(v1)}.`,
};
export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
