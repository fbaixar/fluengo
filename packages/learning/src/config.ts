// Todos os números das regras de aprendizagem e do Flui ficam aqui, para o dono ajustar.
// Mudar um valor vale para o que acontecer depois: o que já está no livro não é recalculado.

export const learningConfig = {
  guest: {
    /** Primeiras lições de cada curso que dá para fazer sem conta. */
    lessonsPerCourse: 2,
  },
  lesson: {
    /** Tentativas por passagem: a primeira errada dá a pista, a última mostra a explicação. */
    attempts: 2,
    /** Quantas vezes um item errado volta no fim da lição. */
    returns: 1,
  },
  xp: {
    lessonFirst: 20,
    lessonRepeat: 5,
    /** Repetições que rendem XP por dia local. */
    repeatsPerDay: 3,
    review: 1,
    /** Itens de revisão que rendem XP por dia local. */
    reviewsPerDay: 20,
    /** Uma vez por história. */
    story: 10,
  },
  review: {
    /** Dias até a próxima revisão, por caixa. Acerto sobe uma caixa; erro volta à primeira. */
    intervals: [1, 2, 4, 7, 15, 30, 60],
    perDay: 20,
  },
  placement: {
    maxQuestions: 12,
    /** Acertos para dar uma faixa por sabida, ou erros para dar por não sabida. */
    decisive: 2,
  },
  /** XP total mínimo de cada fase. O ovo só nasce depois da primeira lição concluída. */
  stages: { ovo: 0, filhote: 20, jovem: 300, adulto: 900, guardiao: 2000 },
  seeds: {
    xpPerSeed: 2,
    unitBonus: 25,
  },
  /** Marcos por total de dias de estudo (não precisam ser seguidos). */
  milestones: [
    { id: 'dias-7', studyDays: 7, seeds: 20 },
    { id: 'dias-30', studyDays: 30, seeds: 60 },
    { id: 'dias-60', studyDays: 60, seeds: 100 },
    { id: 'dias-100', studyDays: 100, seeds: 150 },
  ],
  /** Lições diferentes de um curso que liberam os itens de cultura dele. */
  cultureLessons: 8,
  /** Preço em sementes por faixa do catálogo. */
  prices: { lanche: 10, refeicao: 25, comum: 40, especial: 100, raro: 250 },
  /** Carinho por comida, conforme a faixa. */
  affection: { lanche: 1, refeicao: 3, comum: 5, especial: 8, raro: 12 },
  /** Carinho total que libera cada reação do Flui. */
  reactions: [
    { id: 'piscadela', affection: 5 },
    { id: 'danca', affection: 15 },
    { id: 'abraco', affection: 40 },
    { id: 'cambalhota', affection: 80 },
  ],
  community: {
    /** XP por dia e idioma que conta no ranking: vinte lições novas. */
    rankedXpPerDay: 400,
    help: {
      /** Quanto rende cada ajuda, conforme quantas a pessoa já deu. */
      steps: [
        { from: 0, xp: 5 },
        { from: 5, xp: 8 },
        { from: 15, xp: 12 },
        { from: 40, xp: 15 },
      ],
      /** Ajudas que rendem XP por dia, e vindas da mesma pessoa por semana. */
      perDay: 5,
      perPersonWeek: 2,
    },
    /** Denúncias de pessoas diferentes que escondem uma mensagem até a revisão. */
    reportsToHide: 3,
  },
  name: { min: 2, max: 12, fallback: 'Meu' },
  /** Ordem de desempate das próximas conquistas. `metric` diz o que é contado. */
  achievements: [
    { id: 'primeira-licao', title: 'Primeira lição', metric: 'lessons', target: 1 },
    { id: 'cinco-licoes', title: '5 lições', metric: 'lessons', target: 5 },
    { id: 'vinte-licoes', title: '20 lições', metric: 'lessons', target: 20 },
    { id: 'primeira-unidade', title: 'Primeira unidade', metric: 'units', target: 1 },
    { id: 'cinco-unidades', title: '5 unidades', metric: 'units', target: 5 },
    { id: 'tres-dias', title: '3 dias de estudo', metric: 'studyDays', target: 3 },
    { id: 'sete-dias', title: '7 dias de estudo', metric: 'studyDays', target: 7 },
    { id: 'trinta-dias', title: '30 dias de estudo', metric: 'studyDays', target: 30 },
    { id: 'cem-revisoes', title: '100 revisões', metric: 'reviews', target: 100 },
    { id: 'primeira-historia', title: 'Primeira história', metric: 'stories', target: 1 },
    { id: 'cinco-historias', title: '5 histórias', metric: 'stories', target: 5 },
    { id: 'mil-xp', title: '1000 XP', metric: 'xp', target: 1000 },
  ],
} as const;

export type LearningConfig = {
  [Key in keyof typeof learningConfig]: Widen<(typeof learningConfig)[Key]>;
};
/** Permite trocar os valores em testes sem perder a forma. */
type Widen<T> = T extends number
  ? number
  : T extends string
    ? T
    : { [Key in keyof T]: Widen<T[Key]> };

export const achievementTitlesEs = {
  'primeira-licao': 'Primera lección',
  'cinco-licoes': '5 lecciones',
  'vinte-licoes': '20 lecciones',
  'primeira-unidade': 'Primera unidad',
  'cinco-unidades': '5 unidades',
  'tres-dias': '3 días de estudio',
  'sete-dias': '7 días de estudio',
  'trinta-dias': '30 días de estudio',
  'cem-revisoes': '100 repasos',
  'primeira-historia': 'Primera historia',
  'cinco-historias': '5 historias',
  'mil-xp': '1000 XP',
} satisfies Record<(typeof learningConfig.achievements)[number]['id'], string>;

export const achievementTitlesEn = {
  'primeira-licao': 'First lesson',
  'cinco-licoes': '5 lessons',
  'vinte-licoes': '20 lessons',
  'primeira-unidade': 'First unit',
  'cinco-unidades': '5 units',
  'tres-dias': '3 days of study',
  'sete-dias': '7 days of study',
  'trinta-dias': '30 days of study',
  'cem-revisoes': '100 reviews',
  'primeira-historia': 'First story',
  'cinco-historias': '5 stories',
  'mil-xp': '1000 XP',
} satisfies Record<(typeof learningConfig.achievements)[number]['id'], string>;
export const achievementTitlesIt = {
  'primeira-licao': 'Prima lezione',
  'cinco-licoes': '5 lezioni',
  'vinte-licoes': '20 lezioni',
  'primeira-unidade': 'Prima unità',
  'cinco-unidades': '5 unità',
  'tres-dias': '3 giorni di studio',
  'sete-dias': '7 giorni di studio',
  'trinta-dias': '30 giorni di studio',
  'cem-revisoes': '100 ripassi',
  'primeira-historia': 'Prima storia',
  'cinco-historias': '5 storie',
  'mil-xp': '1000 XP',
} satisfies Record<(typeof learningConfig.achievements)[number]['id'], string>;
