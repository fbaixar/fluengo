import { uiLocale, formatValue } from '../locale.ts';
const pt = {
  dia: 'dia',
  dias: 'dias',
  criarConta: 'Criar conta',
  preA: 'Pré-A1',
  de: 'de',
  conta: 'Conta',
  diaDeEstudo: 'dia de estudo',
  diasDeEstudo: 'dias de estudo',
  licao: 'lição',
  licoes: 'lições',
  seuProgresso: 'Seu progresso',
  aindaNaoHaProgressoNesteCurso: 'Ainda não há progresso neste curso.',
  metaDaSemanaConcluida: (v0: string | number, v1: string | number) =>
    `Meta da semana concluída · ${formatValue(v0)} ${formatValue(v1)}`,
  deNestaSemana: (v0: string | number, v1: string | number, v2: string | number) =>
    `${formatValue(v0)} de ${formatValue(v1)} ${formatValue(v2)} nesta semana`,
  voceEstaComoVisitanteSeQuiser:
    'Você está como visitante. Se quiser, crie uma conta para levar seu progresso com você.',
  tituloDiasDeEstudo: 'Dias de estudo',
  soAumentamCadaDiaContaUma: 'Só aumentam. Cada dia conta uma vez.',
  diasDeEstudoSoAumentamCada: (v0: string | number) =>
    `Dias de estudo: ${formatValue(v0)}. Só aumentam. Cada dia conta uma vez.`,
  xpNesteCurso: 'XP neste curso',
  naoSeGasta: 'Não se gasta.',
  xpNesteCursoNaoSeGasta: (v0: string | number) =>
    `XP neste curso: ${formatValue(v0)}. Não se gasta.`,
  sementes: 'Sementes',
  cuidarDoFlui: 'Para cuidar do Flui.',
  sementesParaCuidarDoFlui: (v0: string | number) =>
    `Sementes: ${formatValue(v0)}. Para cuidar do Flui.`,
  progressoConquista: (title: string, current: number, target: number) =>
    `${title}: ${formatValue(current)} de ${formatValue(target)}`,
  metaSemanal: 'Meta semanal',
  diasDeEstudoNestaSemana: 'Dias de estudo nesta semana',
  escolhaDeADiasORitmo: 'Escolha de 1 a 7 dias. O ritmo é seu.',
  diasDeEstudoPorSemana: 'Dias de estudo por semana',
  porSemana: (v0: string | number, v1: string | number) =>
    `${formatValue(v0)} ${formatValue(v1)} por semana`,
  salvarMeta: 'Salvar meta',
  salvandoMeta: 'Salvando meta…',
  metaSalva: 'Meta salva.',
  naoDeuParaSalvarAMeta: 'Não deu para salvar a meta agora. Tente de novo.',
  niveis: 'Níveis',
  voceConcluiuTodosOsNiveisDeste: 'Você concluiu todos os níveis deste curso.',
  semLicoes: 'Sem lições',
  concluido: '✓ Concluído',
  nivelAtual: 'Nível atual',
  emAndamento: 'Em andamento',
  naoIniciado: 'Não iniciado',
  deConcluidas: (
    v0: string | number,
    v1: string | number,
    v2: string | number,
    v3: string | number,
  ) => `${formatValue(v0)}: ${formatValue(v1)} de ${formatValue(v2)} ${formatValue(v3)} concluídas`,
  proximasConquistas: 'Próximas conquistas',
  todasConquistas: (n: number) =>
    `Você já conquistou todas as ${formatValue(n)} conquistas disponíveis.`,
  faltaSoConquistaParaCompletarAs: (v0: string | number) =>
    `Falta só 1 conquista para completar as ${formatValue(v0)}.`,
  faltamSoConquistasParaCompletarAs: (v0: string | number) =>
    `Faltam só 2 conquistas para completar as ${formatValue(v0)}.`,
};
const es: typeof pt = {
  dia: 'día',
  dias: 'días',
  criarConta: 'Crear cuenta',
  preA: 'Pre-A1',
  de: 'de',
  conta: 'Cuenta',
  diaDeEstudo: 'día de estudio',
  diasDeEstudo: 'días de estudio',
  licao: 'lección',
  licoes: 'lecciones',
  seuProgresso: 'Tu progreso',
  aindaNaoHaProgressoNesteCurso: 'Aún no tienes progreso en este curso.',
  metaDaSemanaConcluida: (v0: string | number, v1: string | number) =>
    `Meta semanal cumplida · ${formatValue(v0)} ${formatValue(v1)}`,
  deNestaSemana: (v0: string | number, v1: string | number, v2: string | number) =>
    `${formatValue(v0)} de ${formatValue(v1)} ${formatValue(v2)} esta semana`,
  voceEstaComoVisitanteSeQuiser:
    'Estás como visitante. Si quieres, crea una cuenta para llevar tu progreso contigo.',
  tituloDiasDeEstudo: 'Días de estudio',
  soAumentamCadaDiaContaUma: 'Siempre suman. Cada día cuenta una vez.',
  diasDeEstudoSoAumentamCada: (v0: string | number) =>
    `Días de estudio: ${formatValue(v0)}. Siempre suman. Cada día cuenta una vez.`,
  xpNesteCurso: 'XP en este curso',
  naoSeGasta: 'No se gastan.',
  xpNesteCursoNaoSeGasta: (v0: string | number) =>
    `XP en este curso: ${formatValue(v0)}. No se gastan.`,
  sementes: 'Semillas',
  cuidarDoFlui: 'Para cuidar a Flui.',
  sementesParaCuidarDoFlui: (v0: string | number) =>
    `Semillas: ${formatValue(v0)}. Para cuidar a Flui.`,
  progressoConquista: (title: string, current: number, target: number) =>
    `${title}: ${formatValue(current)} de ${formatValue(target)}`,
  metaSemanal: 'Meta semanal',
  diasDeEstudoNestaSemana: 'Días de estudio esta semana',
  escolhaDeADiasORitmo: 'Elige de 1 a 7 días. Tú marcas el ritmo.',
  diasDeEstudoPorSemana: 'Días de estudio por semana',
  porSemana: (v0: string | number, v1: string | number) =>
    `${formatValue(v0)} ${formatValue(v1)} por semana`,
  salvarMeta: 'Guardar meta',
  salvandoMeta: 'Guardando meta…',
  metaSalva: 'Meta guardada.',
  naoDeuParaSalvarAMeta: 'No pudimos guardar la meta. Inténtalo de nuevo.',
  niveis: 'Niveles',
  voceConcluiuTodosOsNiveisDeste: 'Completaste todos los niveles de este curso.',
  semLicoes: 'Sin lecciones',
  concluido: '✓ Completado',
  nivelAtual: 'Nivel actual',
  emAndamento: 'En curso',
  naoIniciado: 'Sin empezar',
  deConcluidas: (
    v0: string | number,
    v1: string | number,
    v2: string | number,
    v3: string | number,
  ) =>
    `${formatValue(v0)}: ${formatValue(v1)} de ${formatValue(v2)} ${formatValue(v3)} ${v2 === 1 ? 'completada' : 'completadas'}`,
  proximasConquistas: 'Próximos logros',
  todasConquistas: (n: number) => `Ya conseguiste los ${formatValue(n)} logros disponibles.`,
  faltaSoConquistaParaCompletarAs: (v0: string | number) =>
    `Solo te falta 1 logro para completar los ${formatValue(v0)}.`,
  faltamSoConquistasParaCompletarAs: (v0: string | number) =>
    `Solo te faltan 2 logros para completar los ${formatValue(v0)}.`,
};
export const en: typeof pt = {
  dia: 'day',
  dias: 'days',
  criarConta: 'Create account',
  preA: 'Pre-A1',
  de: 'of',
  conta: 'Account',
  diaDeEstudo: 'study day',
  diasDeEstudo: 'study days',
  licao: 'lesson',
  licoes: 'lessons',
  seuProgresso: 'Your progress',
  aindaNaoHaProgressoNesteCurso: 'There is no progress in this course yet.',
  metaDaSemanaConcluida: (v0: string | number, v1: string | number) =>
    `Weekly goal met · ${formatValue(v0)} ${formatValue(v1)}`,
  deNestaSemana: (v0: string | number, v1: string | number, v2: string | number) =>
    `${formatValue(v0)} of ${formatValue(v1)} ${formatValue(v2)} this week`,
  voceEstaComoVisitanteSeQuiser:
    "You're browsing as a guest. If you want, create an account to take your progress with you.",
  tituloDiasDeEstudo: 'Study days',
  soAumentamCadaDiaContaUma: 'They only go up. Each day counts once.',
  diasDeEstudoSoAumentamCada: (v0: string | number) =>
    `Study days: ${formatValue(v0)}. They only go up. Each day counts once.`,
  xpNesteCurso: 'XP in this course',
  naoSeGasta: "It doesn't get spent.",
  xpNesteCursoNaoSeGasta: (v0: string | number) =>
    `XP in this course: ${formatValue(v0)}. It doesn't get spent.`,
  sementes: 'Seeds',
  cuidarDoFlui: 'To take care of Flui.',
  sementesParaCuidarDoFlui: (v0: string | number) =>
    `Seeds: ${formatValue(v0)}. To take care of Flui.`,
  progressoConquista: (title: string, current: number, target: number) =>
    `${title}: ${formatValue(current)} of ${formatValue(target)}`,
  metaSemanal: 'Weekly goal',
  diasDeEstudoNestaSemana: 'Study days this week',
  escolhaDeADiasORitmo: 'Choose 1 to 7 days. You set the pace.',
  diasDeEstudoPorSemana: 'Study days per week',
  porSemana: (v0: string | number, v1: string | number) =>
    `${formatValue(v0)} ${formatValue(v1)} per week`,
  salvarMeta: 'Save goal',
  salvandoMeta: 'Saving goal…',
  metaSalva: 'Goal saved.',
  naoDeuParaSalvarAMeta: "Couldn't save the goal right now. Try again.",
  niveis: 'Levels',
  voceConcluiuTodosOsNiveisDeste: 'You completed all the levels in this course.',
  semLicoes: 'No lessons',
  concluido: '✓ Complete',
  nivelAtual: 'Current level',
  emAndamento: 'In progress',
  naoIniciado: 'Not started',
  deConcluidas: (
    v0: string | number,
    v1: string | number,
    v2: string | number,
    v3: string | number,
  ) => `${formatValue(v0)}: ${formatValue(v1)} of ${formatValue(v2)} ${formatValue(v3)} completed`,
  proximasConquistas: 'Upcoming achievements',
  todasConquistas: (n: number) => `You've earned all ${formatValue(n)} available achievements.`,
  faltaSoConquistaParaCompletarAs: (v0: string | number) =>
    `You're just 1 achievement away from completing all ${formatValue(v0)}.`,
  faltamSoConquistasParaCompletarAs: (v0: string | number) =>
    `You're just 2 achievements away from completing all ${formatValue(v0)}.`,
};
export const it: typeof pt = {
  dia: 'giorno',
  dias: 'giorni',
  criarConta: 'Crea account',
  preA: 'Pre-A1',
  de: 'di',
  conta: 'Account',
  diaDeEstudo: 'giorno di studio',
  diasDeEstudo: 'giorni di studio',
  licao: 'lezione',
  licoes: 'lezioni',
  seuProgresso: 'I tuoi progressi',
  aindaNaoHaProgressoNesteCurso: 'Non hai ancora fatto progressi in questo corso.',
  metaDaSemanaConcluida: (v0: string | number, v1: string | number) =>
    `Obiettivo settimanale raggiunto · ${formatValue(v0)} ${formatValue(v1)}`,
  deNestaSemana: (v0: string | number, v1: string | number, v2: string | number) =>
    `${formatValue(v0)} su ${formatValue(v1)} ${formatValue(v2)} questa settimana`,
  voceEstaComoVisitanteSeQuiser:
    'Stai navigando come ospite. Se vuoi, crea un account per portare con te i tuoi progressi.',
  tituloDiasDeEstudo: 'Giorni di studio',
  soAumentamCadaDiaContaUma: 'Aumentano soltanto. Ogni giorno conta una volta sola.',
  diasDeEstudoSoAumentamCada: (v0: string | number) =>
    `Giorni di studio: ${formatValue(v0)}. Aumentano soltanto. Ogni giorno conta una volta sola.`,
  xpNesteCurso: 'XP in questo corso',
  naoSeGasta: 'Non si consumano.',
  xpNesteCursoNaoSeGasta: (v0: string | number) =>
    `XP in questo corso: ${formatValue(v0)}. Non si consumano.`,
  sementes: 'Semi',
  cuidarDoFlui: 'Per prenderti cura di Flui.',
  sementesParaCuidarDoFlui: (v0: string | number) =>
    `Semi: ${formatValue(v0)}. Per prenderti cura di Flui.`,
  progressoConquista: (title: string, current: number, target: number) =>
    `${title}: ${formatValue(current)} su ${formatValue(target)}`,
  metaSemanal: 'Obiettivo settimanale',
  diasDeEstudoNestaSemana: 'Giorni di studio questa settimana',
  escolhaDeADiasORitmo: 'Scegli da 1 a 7 giorni. Decidi tu il ritmo.',
  diasDeEstudoPorSemana: 'Giorni di studio a settimana',
  porSemana: (v0: string | number, v1: string | number) =>
    `${formatValue(v0)} ${formatValue(v1)} a settimana`,
  salvarMeta: 'Salva obiettivo',
  salvandoMeta: 'Salvataggio dell’obiettivo…',
  metaSalva: 'Obiettivo salvato.',
  naoDeuParaSalvarAMeta: 'Impossibile salvare l’obiettivo. Riprova.',
  niveis: 'Livelli',
  voceConcluiuTodosOsNiveisDeste: 'Hai completato tutti i livelli di questo corso.',
  semLicoes: 'Nessuna lezione',
  concluido: '✓ Completato',
  nivelAtual: 'Livello attuale',
  emAndamento: 'In corso',
  naoIniciado: 'Da iniziare',
  deConcluidas: (
    v0: string | number,
    v1: string | number,
    v2: string | number,
    v3: string | number,
  ) => `${formatValue(v0)}: ${formatValue(v1)} su ${formatValue(v2)} ${formatValue(v3)} completate`,
  proximasConquistas: 'Prossimi traguardi',
  todasConquistas: (n: number) => `Hai raggiunto tutti i ${formatValue(n)} traguardi disponibili.`,
  faltaSoConquistaParaCompletarAs: (v0: string | number) =>
    `Ti manca solo un traguardo per raggiungerli tutti e ${formatValue(v0)}.`,
  faltamSoConquistasParaCompletarAs: (v0: string | number) =>
    `Ti mancano solo due traguardi per raggiungerli tutti e ${formatValue(v0)}.`,
};
export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
