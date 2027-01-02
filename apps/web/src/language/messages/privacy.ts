import { uiLocale } from '../locale.ts';
const pt = {
  privacidade: 'Privacidade',
  privacidadeResumo: 'O que é guardado e o que você aceita',
  oQueFicaGuardado: 'O que fica guardado',
  guardadoAparelho:
    'Um código sorteado identifica este navegador. Não usamos impressão digital do aparelho nem identificador de publicidade.',
  guardadoProgresso:
    'Lições, respostas, revisões, histórias, metas e o seu Flui ficam no servidor, para continuar de onde você parou.',
  guardadoSemConta:
    'Sem conta, o progresso fica ligado só a este navegador e é apagado depois de 180 dias sem uso. Com conta, guardamos também o seu e-mail.',
  comunidade: 'Comunidade',
  comunidadeMostra:
    'Se você aceitar aparecer no ranking e nas dúvidas, os outros veem o nome do seu Flui, o ID público FL-XXXXXX, o país que você escolher e os seus selos. Seu e-mail, nome real e id interno nunca aparecem.',
  comunidadeGuarda:
    'A comunidade guarda com a sua conta as perguntas e respostas que você publicar. Ao desligar a participação, você sai do ranking na hora e o que já publicou aparece sem autor. Você pode ligar e desligar quando quiser em Perfil.',
  suasEscolhas: 'Suas escolhas',
  voceDecide: 'Você decide',
  tudoFunciona: 'Tudo continua funcionando sem aceitar nada. Dá para mudar depois em Perfil.',
  estatistica: 'Estatística de uso',
  estatisticaTexto:
    'Contar os dias de uso, os cursos e as lições concluídas deste navegador, para melhorar o Fluengo.',
  publicidade: 'Publicidade personalizada',
  publicidadeTexto:
    'Hoje não há anúncios. Se um dia houver, poderão usar dados deste navegador para escolher o que mostrar.',
  salvarEscolhas: 'Salvar escolhas',
  continuarSemAceitar: 'Continuar sem aceitar',
  salvando: 'Salvando…',
  escolhasSalvas: 'Escolhas salvas.',
  naoDeuParaSalvar: 'Não deu para salvar agora.',
  naoDeuParaCarregar: 'Não deu para carregar.',
  tentarDeNovo: 'Tentar de novo',
  carregando: 'Carregando…',
  aparelhos: 'Aparelhos',
  aparelhosResumo: 'Onde a sua conta está aberta',
  navegador: 'Navegador',
  celularAndroid: 'Celular Android',
  esteAparelho: 'Este aparelho',
  vistoEm: (date: string) => `Usado pela última vez em ${date}`,
  desconectar: 'Desconectar',
  confirmar: 'Confirmar',
  cancelar: 'Cancelar',
  desconectarOutro: 'A conta será fechada nesse aparelho.',
  desconectarEste: 'Você sairá da conta neste navegador.',
  desconectando: 'Desconectando…',
  naoDeuParaDesconectar: 'Não deu para desconectar agora.',
};
const es: typeof pt = {
  privacidade: 'Privacidad',
  privacidadeResumo: 'Qué se guarda y qué aceptas',
  oQueFicaGuardado: 'Qué se guarda',
  guardadoAparelho:
    'Un código al azar identifica este navegador. No usamos huella digital del dispositivo ni identificador publicitario.',
  guardadoProgresso:
    'Las lecciones, respuestas, repasos, historias, metas y tu Flui quedan en el servidor, para seguir donde quedaste.',
  guardadoSemConta:
    'Sin cuenta, el progreso queda ligado solo a este navegador y se borra después de 180 días sin uso. Con cuenta, guardamos también tu correo.',
  comunidade: 'Comunidad',
  comunidadeMostra:
    'Si aceptas aparecer en el ranking y en las preguntas, los demás ven el nombre de tu Flui, el ID público FL-XXXXXX, el país que elijas y tus sellos. Tu correo, nombre real e id interno nunca aparecen.',
  comunidadeGuarda:
    'La comunidad guarda con tu cuenta las preguntas y respuestas que publiques. Si desactivas tu participación, sales del ranking al momento y lo que ya publicaste aparece sin autor. Puedes activarla y desactivarla cuando quieras en tu Perfil.',
  suasEscolhas: 'Tus decisiones',
  voceDecide: 'Tú decides',
  tudoFunciona: 'Todo sigue funcionando sin aceptar nada. Puedes cambiarlo después en Perfil.',
  estatistica: 'Estadística de uso',
  estatisticaTexto:
    'Contar los días de uso, los cursos y las lecciones terminadas de este navegador, para mejorar Fluengo.',
  publicidade: 'Publicidad personalizada',
  publicidadeTexto:
    'Hoy no hay anuncios. Si algún día los hay, podrán usar datos de este navegador para elegir qué mostrar.',
  salvarEscolhas: 'Guardar decisiones',
  continuarSemAceitar: 'Seguir sin aceptar',
  salvando: 'Guardando…',
  escolhasSalvas: 'Decisiones guardadas.',
  naoDeuParaSalvar: 'No se pudo guardar ahora.',
  naoDeuParaCarregar: 'No se pudo cargar.',
  tentarDeNovo: 'Intentar de nuevo',
  carregando: 'Cargando…',
  aparelhos: 'Dispositivos',
  aparelhosResumo: 'Dónde está abierta tu cuenta',
  navegador: 'Navegador',
  celularAndroid: 'Celular Android',
  esteAparelho: 'Este dispositivo',
  vistoEm: (date: string) => `Usado por última vez el ${date}`,
  desconectar: 'Desconectar',
  confirmar: 'Confirmar',
  cancelar: 'Cancelar',
  desconectarOutro: 'La cuenta se cerrará en ese dispositivo.',
  desconectarEste: 'Saldrás de la cuenta en este navegador.',
  desconectando: 'Desconectando…',
  naoDeuParaDesconectar: 'No se pudo desconectar ahora.',
};
export const en: typeof pt = {
  privacidade: 'Privacy',
  privacidadeResumo: 'What is stored and what you agree to',
  oQueFicaGuardado: 'What is stored',
  guardadoAparelho:
    "A random code identifies this browser. We don't use device fingerprinting or advertising IDs.",
  guardadoProgresso:
    'Lessons, answers, reviews, stories, goals, and your Flui are stored on the server so you can pick up where you left off.',
  guardadoSemConta:
    'Without an account, progress is linked only to this browser and is deleted after 180 days of no use. With an account, we also store your email.',
  comunidade: 'Community',
  comunidadeMostra:
    "If you agree to appear on the leaderboard and in questions, others see your Flui's name, public ID FL-XXXXXX, the country you choose, and your badges. Your email, real name, and internal ID never appear.",
  comunidadeGuarda:
    'The community stores the questions and answers you post with your account. When you turn off participation, you leave the leaderboard right away and what you already posted appears without an author. You can turn it on or off anytime in Profile.',
  suasEscolhas: 'Your choices',
  voceDecide: 'You decide',
  tudoFunciona:
    'Everything keeps working without agreeing to anything. You can change this later in Profile.',
  estatistica: 'Usage analytics',
  estatisticaTexto:
    'Counts days of use, courses, and lessons completed on this browser to improve Fluengo.',
  publicidade: 'Personalized advertising',
  publicidadeTexto:
    'There are no ads today. If there are someday, they may use data from this browser to choose what to show.',
  salvarEscolhas: 'Save choices',
  continuarSemAceitar: 'Continue without agreeing',
  salvando: 'Saving…',
  escolhasSalvas: 'Choices saved.',
  naoDeuParaSalvar: "Couldn't save right now.",
  naoDeuParaCarregar: "Couldn't load.",
  tentarDeNovo: 'Try again',
  carregando: 'Loading…',
  aparelhos: 'Devices',
  aparelhosResumo: 'Where your account is signed in',
  navegador: 'Browser',
  celularAndroid: 'Android phone',
  esteAparelho: 'This device',
  vistoEm: (date: string) => `Last used on ${date}`,
  desconectar: 'Sign out',
  confirmar: 'Confirm',
  cancelar: 'Cancel',
  desconectarOutro: 'The account will be signed out on that device.',
  desconectarEste: "You'll be signed out of your account in this browser.",
  desconectando: 'Signing out…',
  naoDeuParaDesconectar: "Couldn't sign out right now.",
};
export const it: typeof pt = {
  privacidade: 'Privacy',
  privacidadeResumo: 'Dati salvati e consensi',
  oQueFicaGuardado: 'Dati salvati',
  guardadoAparelho:
    'Un codice casuale identifica questo browser. Non usiamo il fingerprinting del dispositivo né identificatori pubblicitari.',
  guardadoProgresso:
    'Lezioni, risposte, ripassi, storie, obiettivi e il tuo Flui vengono salvati sul server per permetterti di riprendere da dove avevi lasciato.',
  guardadoSemConta:
    'Senza account, i progressi sono associati solo a questo browser e vengono eliminati dopo 180 giorni di inattività. Con un account salviamo anche la tua email.',
  comunidade: 'Community',
  comunidadeMostra:
    'Se accetti di comparire in classifica e nelle domande, gli altri vedono il nome del tuo Flui, l’ID pubblico FL-XXXXXX, il Paese che scegli e i distintivi. Email, nome vero e ID interno restano privati.',
  comunidadeGuarda:
    'La community conserva le domande e le risposte pubblicate con il tuo account. Se disattivi la partecipazione, esci subito dalla classifica e i tuoi contributi appaiono senza autore. Puoi modificare questa scelta in qualsiasi momento dal profilo.',
  suasEscolhas: 'Le tue scelte',
  voceDecide: 'Decidi tu',
  tudoFunciona: 'Tutto funziona anche senza dare il consenso. Puoi cambiare idea dal profilo.',
  estatistica: 'Analisi dell’utilizzo',
  estatisticaTexto:
    'Conta i giorni di utilizzo, i corsi e le lezioni completate in questo browser per migliorare Fluengo.',
  publicidade: 'Pubblicità personalizzata',
  publicidadeTexto:
    'Oggi non ci sono annunci. Se in futuro ce ne saranno, i dati di questo browser potranno essere usati per scegliere cosa mostrarti.',
  salvarEscolhas: 'Salva preferenze',
  continuarSemAceitar: 'Continua senza dare il consenso',
  salvando: 'Salvataggio…',
  escolhasSalvas: 'Preferenze salvate.',
  naoDeuParaSalvar: 'Impossibile salvare al momento.',
  naoDeuParaCarregar: 'Caricamento non riuscito.',
  tentarDeNovo: 'Riprova',
  carregando: 'Caricamento…',
  aparelhos: 'Dispositivi',
  aparelhosResumo: 'Dove hai effettuato l’accesso',
  navegador: 'Browser',
  celularAndroid: 'Telefono Android',
  esteAparelho: 'Questo dispositivo',
  vistoEm: (date: string) => `Ultimo utilizzo il ${date}`,
  desconectar: 'Esci',
  confirmar: 'Conferma',
  cancelar: 'Annulla',
  desconectarOutro: 'La sessione verrà chiusa su quel dispositivo.',
  desconectarEste: 'Uscirai dal tuo account in questo browser.',
  desconectando: 'Disconnessione…',
  naoDeuParaDesconectar: 'Impossibile uscire al momento.',
};
export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
