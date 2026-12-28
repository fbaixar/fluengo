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
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
