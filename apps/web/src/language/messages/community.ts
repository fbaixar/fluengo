import { uiLocale, formatValue, plural } from '../locale.ts';

const pt = {
  ranking: 'Ranking',
  carregando: 'Carregando…',
  tentarDeNovo: 'Tentar de novo',
  alguemDoFluengo: 'Alguém do Fluengo',
  voce: 'Você',
  lugar: (n: number) => `Lugar ${formatValue(n)}`,
  posicao: (n: number) => `${formatValue(n)}º`,
  xp: (n: number) => `${formatValue(n)} XP`,
  idioma: { en: 'Inglês', es: 'Espanhol', pt: 'Português', it: 'Italiano' },
  idiomasDoRanking: 'Idioma do ranking',
  semana: 'Semana',
  estaSemana: 'Esta semana',
  semanaPassada: 'Semana passada',
  semanaNumero: (n: number) => `Semana ${formatValue(n)}`,
  semanaEncerrada: 'Semana encerrada.',
  viraEm: (tempo: string) => `A semana vira em ${tempo}.`,
  tempoRestante: (dias: number, horas: number, minutos: number) => {
    const partes: string[] = [];
    if (dias > 0) partes.push(`${formatValue(dias)} ${dias === 1 ? 'dia' : 'dias'}`);
    if (horas > 0) partes.push(`${formatValue(horas)} ${horas === 1 ? 'hora' : 'horas'}`);
    if (minutos > 0 || partes.length === 0)
      partes.push(
        `${formatValue(Math.max(1, minutos))} ${Math.max(1, minutos) === 1 ? 'minuto' : 'minutos'}`,
      );
    return partes.join(' e ');
  },
  listaDoRanking: (idioma: string) => `Ranking de ${idioma}`,
  suaPosicao: 'Sua posição',
  fazerLicao: 'Fazer uma lição',
  listaVazia: 'Ainda ninguém pontuou nesta semana. Faça uma lição e apareça aqui!',
  listaVaziaEncerrada: 'Ninguém pontuou na semana passada.',
  conviteTitulo: 'Quer aparecer no ranking?',
  conviteTexto:
    'Quem participa aparece no ranking e nas dúvidas com o nome do Flui, o ID público FL-…, o país escolhido e os selos. Seu e-mail e nome real nunca aparecem. Você pode desligar quando quiser.',
  conviteBotao: 'Quero aparecer no ranking',
  entrandoNoRanking: 'Entrando no ranking…',
  agoraNoRanking: 'Pronto! Agora você aparece no ranking.',
  erroNoRanking: 'Não deu para entrar no ranking agora. Tente de novo.',
  naoDeuParaCarregarRanking: 'Não deu para carregar o ranking agora.',
  sessaoVencida: 'Sua sessão terminou. Entre na conta para continuar.',
  entrarDeNovo: 'Entrar de novo',
  mudancaNaoSalva: 'Você tem uma mudança ainda não salva.',
  semContaTitulo: 'Entre para ver o ranking',
  semContaTexto:
    'O ranking é para quem tem conta no Fluengo. Entre ou crie uma conta para participar.',
  entrar: 'Entrar',
  criarConta: 'Criar conta',
  paisOpcional: 'País (opcional)',
  prefiroNaoDizer: 'Prefiro não dizer',
  queroAparecer: 'Quero aparecer no ranking e nas dúvidas',
  oQueOsOutrosVeem:
    'Os outros veem o nome do seu Flui, o ID público FL-…, o país que você escolher e os seus selos. Seu e-mail e nome real nunca aparecem.',
  comunidade: 'Comunidade',
  apareceNoRanking: 'Você aparece no ranking e nas dúvidas.',
  naoApareceNoRanking: 'Você ainda não aparece no ranking nem nas dúvidas.',
  suaIdentidade: 'Sua identidade na comunidade',
  ajudasFeitas: (n: number) => `Você já deu ${formatValue(n)} ${plural(n, 'ajuda', 'ajudas')}.`,
  proximaAjuda: (xp: number) => `A próxima ajuda vale até ${formatValue(xp)} XP.`,
  meusSelos: 'Seus selos',
  semSelos: 'Ainda não há selos. Eles chegam quando a semana fecha.',
  salvarEscolha: 'Salvar escolha',
  salvando: 'Salvando…',
  escolhaSalva: 'Escolha salva.',
  naoDeuParaSalvarComunidade: 'Não deu para salvar agora. Tente de novo.',
  naoDeuParaCarregarComunidade: 'Não deu para carregar sua comunidade agora.',
  salvandoComunidade: 'Salvando sua escolha de comunidade…',
  comunidadeSalva: 'Sua escolha de comunidade foi salva.',
  comunidadeNaoSalva:
    'Sua conta foi criada, mas não deu para salvar a escolha de comunidade agora. Você pode tentar de novo no Perfil.',
  lembreteTitulo: 'Lembrete diário',
  lembreteTexto:
    'Receba um aviso todos os dias no horário que escolher para praticar no Fluengo. O arquivo funciona no calendário do seu celular ou computador.',
  horario: 'Horário do lembrete',
  porNaAgenda: 'Pôr na minha agenda',
  lembreteArquivo: 'fluengo-lembrete.ics',
  lembreteBaixado: 'Arquivo de agenda baixado. Abra-o para adicionar o lembrete ao calendário.',
  lembreteErro: 'Não deu para preparar o arquivo. Tente de novo.',
  horarioInvalido: 'Escolha um horário.',
  lembreteResumo: 'Praticar idiomas no Fluengo',
  lembreteDescricao: 'Lembrete diário para fazer uma lição no Fluengo.',
  lembreteAlarme: 'Hora de praticar no Fluengo!',
};
const es: typeof pt = {
  ranking: 'Ranking',
  carregando: 'Cargando…',
  tentarDeNovo: 'Intentar de nuevo',
  alguemDoFluengo: 'Alguien de Fluengo',
  voce: 'Tú',
  lugar: (n: number) => `Puesto ${formatValue(n)}`,
  posicao: (n: number) => `${formatValue(n)}.º`,
  xp: (n: number) => `${formatValue(n)} XP`,
  idioma: { en: 'Inglés', es: 'Español', pt: 'Portugués', it: 'Italiano' },
  idiomasDoRanking: 'Idioma del ranking',
  semana: 'Semana',
  estaSemana: 'Esta semana',
  semanaPassada: 'Semana pasada',
  semanaNumero: (n: number) => `Semana ${formatValue(n)}`,
  semanaEncerrada: 'Semana terminada.',
  viraEm: (tempo: string) => `La semana cambia en ${tempo}.`,
  tempoRestante: (dias: number, horas: number, minutos: number) => {
    const partes: string[] = [];
    if (dias > 0) partes.push(`${formatValue(dias)} ${dias === 1 ? 'día' : 'días'}`);
    if (horas > 0) partes.push(`${formatValue(horas)} ${horas === 1 ? 'hora' : 'horas'}`);
    if (minutos > 0 || partes.length === 0)
      partes.push(
        `${formatValue(Math.max(1, minutos))} ${Math.max(1, minutos) === 1 ? 'minuto' : 'minutos'}`,
      );
    return partes.join(' y ');
  },
  listaDoRanking: (idioma: string) => `Ranking de ${idioma}`,
  suaPosicao: 'Tu posición',
  fazerLicao: 'Hacer una lección',
  listaVazia: 'Todavía nadie sumó puntos esta semana. ¡Haz una lección y aparece aquí!',
  listaVaziaEncerrada: 'Nadie sumó puntos la semana pasada.',
  conviteTitulo: '¿Quieres aparecer en el ranking?',
  conviteTexto:
    'Quien participa aparece en el ranking y en las preguntas con el nombre de Flui, el ID público FL-…, el país elegido y los sellos. Tu correo y tu nombre real nunca aparecen. Puedes desactivarlo cuando quieras.',
  conviteBotao: 'Quiero aparecer en el ranking',
  entrandoNoRanking: 'Entrando al ranking…',
  agoraNoRanking: '¡Listo! Ya apareces en el ranking.',
  erroNoRanking: 'No pudimos ingresarte al ranking ahora. Inténtalo de nuevo.',
  naoDeuParaCarregarRanking: 'No pudimos cargar el ranking ahora.',
  sessaoVencida: 'Tu sesión terminó. Inicia sesión de nuevo para continuar.',
  entrarDeNovo: 'Volver a iniciar sesión',
  mudancaNaoSalva: 'Tienes un cambio aún sin guardar.',
  semContaTitulo: 'Inicia sesión para ver el ranking',
  semContaTexto:
    'El ranking es para quienes tienen cuenta en Fluengo. Inicia sesión o crea una cuenta para participar.',
  entrar: 'Iniciar sesión',
  criarConta: 'Crear cuenta',
  paisOpcional: 'País (opcional)',
  prefiroNaoDizer: 'Prefiero no decirlo',
  queroAparecer: 'Quiero aparecer en el ranking y en las preguntas',
  oQueOsOutrosVeem:
    'Los demás ven el nombre de tu Flui, el ID público FL-…, el país que elijas y tus sellos. Tu correo y tu nombre real nunca aparecen.',
  comunidade: 'Comunidad',
  apareceNoRanking: 'Apareces en el ranking y en las preguntas.',
  naoApareceNoRanking: 'Todavía no apareces en el ranking ni en las preguntas.',
  suaIdentidade: 'Tu identidad en la comunidad',
  ajudasFeitas: (n: number) => `Ya diste ${formatValue(n)} ${plural(n, 'ayuda', 'ayudas')}.`,
  proximaAjuda: (xp: number) => `La siguiente ayuda vale hasta ${formatValue(xp)} XP.`,
  meusSelos: 'Tus sellos',
  semSelos: 'Todavía no hay sellos. Llegan cuando cierra la semana.',
  salvarEscolha: 'Guardar elección',
  salvando: 'Guardando…',
  escolhaSalva: 'Elección guardada.',
  naoDeuParaSalvarComunidade: 'No pudimos guardar ahora. Inténtalo de nuevo.',
  naoDeuParaCarregarComunidade: 'No pudimos cargar tu comunidad ahora.',
  salvandoComunidade: 'Guardando tu elección de comunidad…',
  comunidadeSalva: 'Guardamos tu elección de comunidad.',
  comunidadeNaoSalva:
    'Tu cuenta se creó, pero no pudimos guardar tu elección de comunidad ahora. Puedes intentarlo de nuevo en tu Perfil.',
  lembreteTitulo: 'Recordatorio diario',
  lembreteTexto:
    'Recibe un aviso todos los días a la hora que elijas para practicar en Fluengo. El archivo funciona en el calendario de tu celular o computador.',
  horario: 'Hora del recordatorio',
  porNaAgenda: 'Poner en mi agenda',
  lembreteArquivo: 'fluengo-recordatorio.ics',
  lembreteBaixado:
    'Archivo de agenda descargado. Ábrelo para agregar el recordatorio al calendario.',
  lembreteErro: 'No pudimos preparar el archivo. Inténtalo de nuevo.',
  horarioInvalido: 'Elige una hora.',
  lembreteResumo: 'Practicar idiomas en Fluengo',
  lembreteDescricao: 'Recordatorio diario para hacer una lección en Fluengo.',
  lembreteAlarme: '¡Hora de practicar en Fluengo!',
};
export const en: typeof pt = {
  ranking: 'Leaderboard',
  carregando: 'Loading…',
  tentarDeNovo: 'Try again',
  alguemDoFluengo: 'Someone from Fluengo',
  voce: 'You',
  lugar: (n: number) => `Rank ${formatValue(n)}`,
  posicao: (n: number) => `#${formatValue(n)}`,
  xp: (n: number) => `${formatValue(n)} XP`,
  idioma: { en: 'English', es: 'Spanish', pt: 'Portuguese', it: 'Italian' },
  idiomasDoRanking: 'Leaderboard language',
  semana: 'Week',
  estaSemana: 'This week',
  semanaPassada: 'Last week',
  semanaNumero: (n: number) => `Week ${formatValue(n)}`,
  semanaEncerrada: 'Week over.',
  viraEm: (tempo: string) => `The week resets in ${tempo}.`,
  tempoRestante: (dias: number, horas: number, minutos: number) => {
    const partes: string[] = [];
    if (dias > 0) partes.push(`${formatValue(dias)} ${dias === 1 ? 'day' : 'days'}`);
    if (horas > 0) partes.push(`${formatValue(horas)} ${horas === 1 ? 'hour' : 'hours'}`);
    if (minutos > 0 || partes.length === 0)
      partes.push(
        `${formatValue(Math.max(1, minutos))} ${Math.max(1, minutos) === 1 ? 'minute' : 'minutes'}`,
      );
    return partes.reduce(
      (acc, part, i) =>
        i === 0 ? part : i === partes.length - 1 ? `${acc} and ${part}` : `${acc}, ${part}`,
      '',
    );
  },
  listaDoRanking: (idioma: string) => `${idioma} leaderboard`,
  suaPosicao: 'Your rank',
  fazerLicao: 'Do a lesson',
  listaVazia: 'Nobody has scored this week yet. Do a lesson and show up here!',
  listaVaziaEncerrada: 'Nobody scored last week.',
  conviteTitulo: 'Want to appear on the leaderboard?',
  conviteTexto:
    "People who join appear on the leaderboard and in questions with their Flui's name, public ID FL-…, chosen country, and badges. Your email and real name never appear. You can turn this off anytime.",
  conviteBotao: 'I want to appear on the leaderboard',
  entrandoNoRanking: 'Joining the leaderboard…',
  agoraNoRanking: 'Done! You now appear on the leaderboard.',
  erroNoRanking: "Couldn't join the leaderboard right now. Try again.",
  naoDeuParaCarregarRanking: "Couldn't load the leaderboard right now.",
  sessaoVencida: 'Your session ended. Log in to continue.',
  entrarDeNovo: 'Log in again',
  mudancaNaoSalva: "You have a change that hasn't been saved yet.",
  semContaTitulo: 'Log in to see the leaderboard',
  semContaTexto:
    'The leaderboard is for people with a Fluengo account. Log in or create an account to join.',
  entrar: 'Log in',
  criarConta: 'Create account',
  paisOpcional: 'Country (optional)',
  prefiroNaoDizer: 'I prefer not to say',
  queroAparecer: 'I want to appear on the leaderboard and in questions',
  oQueOsOutrosVeem:
    "Others see your Flui's name, your public ID FL-…, the country you choose, and your badges. Your email and real name never appear.",
  comunidade: 'Community',
  apareceNoRanking: 'You appear on the leaderboard and in questions.',
  naoApareceNoRanking: "You don't appear on the leaderboard or in questions yet.",
  suaIdentidade: 'Your community identity',
  ajudasFeitas: (n: number) =>
    `You've already helped ${formatValue(n)} ${plural(n, 'time', 'times')}.`,
  proximaAjuda: (xp: number) => `The next help is worth up to ${formatValue(xp)} XP.`,
  meusSelos: 'Your badges',
  semSelos: 'No badges yet. They arrive when the week closes.',
  salvarEscolha: 'Save choice',
  salvando: 'Saving…',
  escolhaSalva: 'Choice saved.',
  naoDeuParaSalvarComunidade: "Couldn't save right now. Try again.",
  naoDeuParaCarregarComunidade: "Couldn't load your community right now.",
  salvandoComunidade: 'Saving your community choice…',
  comunidadeSalva: 'Your community choice has been saved.',
  comunidadeNaoSalva:
    "Your account was created, but we couldn't save your community choice right now. You can try again in Profile.",
  lembreteTitulo: 'Daily reminder',
  lembreteTexto:
    'Get a daily reminder at the time you choose to practice on Fluengo. The file works with your phone or computer calendar.',
  horario: 'Reminder time',
  porNaAgenda: 'Add to my calendar',
  lembreteArquivo: 'fluengo-reminder.ics',
  lembreteBaixado: 'Calendar file downloaded. Open it to add the reminder to your calendar.',
  lembreteErro: "Couldn't prepare the file. Try again.",
  horarioInvalido: 'Choose a time.',
  lembreteResumo: 'Practice languages on Fluengo',
  lembreteDescricao: 'Daily reminder to do a lesson on Fluengo.',
  lembreteAlarme: 'Time to practice on Fluengo!',
};
export const it: typeof pt = {
  ranking: 'Classifica',
  carregando: 'Caricamento…',
  tentarDeNovo: 'Riprova',
  alguemDoFluengo: 'Qualcuno su Fluengo',
  voce: 'Tu',
  lugar: (n: number) => `Posizione ${formatValue(n)}`,
  posicao: (n: number) => `#${formatValue(n)}`,
  xp: (n: number) => `${formatValue(n)} XP`,
  idioma: { en: 'Inglese', es: 'Spagnolo', pt: 'Portoghese', it: 'Italiano' },
  idiomasDoRanking: 'Lingua della classifica',
  semana: 'Settimana',
  estaSemana: 'Questa settimana',
  semanaPassada: 'Settimana scorsa',
  semanaNumero: (n: number) => `Settimana ${formatValue(n)}`,
  semanaEncerrada: 'Settimana conclusa.',
  viraEm: (tempo: string) => `La classifica si azzera tra ${tempo}.`,
  tempoRestante: (dias: number, horas: number, minutos: number) => {
    const partes: string[] = [];
    if (dias > 0) partes.push(`${formatValue(dias)} ${dias === 1 ? 'giorno' : 'giorni'}`);
    if (horas > 0) partes.push(`${formatValue(horas)} ${horas === 1 ? 'ora' : 'ore'}`);
    if (minutos > 0 || partes.length === 0)
      partes.push(
        `${formatValue(Math.max(1, minutos))} ${Math.max(1, minutos) === 1 ? 'minuto' : 'minuti'}`,
      );
    return partes.reduce(
      (acc, part, i) =>
        i === 0 ? part : i === partes.length - 1 ? `${acc} e ${part}` : `${acc}, ${part}`,
      '',
    );
  },
  listaDoRanking: (idioma: string) => `Classifica di ${idioma}`,
  suaPosicao: 'La tua posizione',
  fazerLicao: 'Fai una lezione',
  listaVazia: 'Nessuno ha ancora fatto punti questa settimana. Fai una lezione per comparire qui!',
  listaVaziaEncerrada: 'Nessuno ha fatto punti la settimana scorsa.',
  conviteTitulo: 'Vuoi comparire in classifica?',
  conviteTexto:
    'Chi partecipa compare in classifica e nelle domande con il nome del proprio Flui, l’ID pubblico FL-…, il Paese scelto e i distintivi. Email e nome vero restano privati. Puoi disattivare questa opzione quando vuoi.',
  conviteBotao: 'Voglio comparire in classifica',
  entrandoNoRanking: 'Iscrizione alla classifica…',
  agoraNoRanking: 'Fatto! Ora sei in classifica.',
  erroNoRanking: 'Iscrizione non riuscita. Riprova.',
  naoDeuParaCarregarRanking: 'Impossibile caricare la classifica.',
  sessaoVencida: 'Sessione scaduta. Accedi per continuare.',
  entrarDeNovo: 'Accedi di nuovo',
  mudancaNaoSalva: 'Hai una modifica non ancora salvata.',
  semContaTitulo: 'Accedi per vedere la classifica',
  semContaTexto:
    'La classifica è riservata a chi ha un account Fluengo. Accedi o crea un account per partecipare.',
  entrar: 'Accedi',
  criarConta: 'Crea account',
  paisOpcional: 'Paese (facoltativo)',
  prefiroNaoDizer: 'Preferisco non dirlo',
  queroAparecer: 'Voglio comparire in classifica e nelle domande',
  oQueOsOutrosVeem:
    'Gli altri vedono il nome del tuo Flui, l’ID pubblico FL-…, il Paese che scegli e i distintivi. Email e nome vero restano privati.',
  comunidade: 'Community',
  apareceNoRanking: 'Compari in classifica e nelle domande.',
  naoApareceNoRanking: 'Non compari ancora in classifica né nelle domande.',
  suaIdentidade: 'La tua identità nella community',
  ajudasFeitas: (n: number) => `Hai già aiutato ${formatValue(n)} ${plural(n, 'volta', 'volte')}.`,
  proximaAjuda: (xp: number) => `Il prossimo aiuto vale fino a ${formatValue(xp)} XP.`,
  meusSelos: 'I tuoi distintivi',
  semSelos: 'Ancora nessun distintivo. Arriveranno a fine settimana.',
  salvarEscolha: 'Salva scelta',
  salvando: 'Salvataggio…',
  escolhaSalva: 'Scelta salvata.',
  naoDeuParaSalvarComunidade: 'Salvataggio non riuscito. Riprova.',
  naoDeuParaCarregarComunidade: 'Impossibile caricare la community.',
  salvandoComunidade: 'Salvataggio delle preferenze della community…',
  comunidadeSalva: 'Preferenze della community salvate.',
  comunidadeNaoSalva:
    'Account creato. Non è stato possibile salvare le preferenze della community. Puoi riprovare dal profilo.',
  lembreteTitulo: 'Promemoria giornaliero',
  lembreteTexto:
    'Scegli a che ora ricevere ogni giorno un promemoria per esercitarti su Fluengo. Il file funziona con il calendario del telefono o del computer.',
  horario: 'Orario del promemoria',
  porNaAgenda: 'Aggiungi al calendario',
  lembreteArquivo: 'promemoria-fluengo.ics',
  lembreteBaixado: 'File scaricato. Aprilo per aggiungere il promemoria al calendario.',
  lembreteErro: 'Impossibile preparare il file. Riprova.',
  horarioInvalido: 'Scegli un orario.',
  lembreteResumo: 'Esercitati con le lingue su Fluengo',
  lembreteDescricao: 'Promemoria giornaliero per fare una lezione su Fluengo.',
  lembreteAlarme: 'È ora di esercitarti su Fluengo!',
};
export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
