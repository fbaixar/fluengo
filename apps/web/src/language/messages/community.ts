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
  idioma: { en: 'Inglês', es: 'Espanhol', pt: 'Português' },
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
  idioma: { en: 'Inglés', es: 'Español', pt: 'Portugués' },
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
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
