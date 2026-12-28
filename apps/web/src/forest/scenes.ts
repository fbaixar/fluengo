import { copy } from '../language/messages/forest.ts';
export type Landmark = 'grove' | 'market' | 'house' | 'tower' | 'bloom' | 'boat';

export interface Scene {
  place: string;
  /** Matiz do céu e do chão. */
  hue: number;
  landmark: Landmark;
  water?: boolean;
  palm?: boolean;
}

const fallback: Scene = {
  get place() {
    return copy().clareiraDaMata;
  },
  hue: 140,
  landmark: 'grove',
};

const scene = (place: string, hue: number, landmark: Landmark, extra: Partial<Scene> = {}) => ({
  place,
  hue,
  landmark,
  ...extra,
});

/** Cenário de cada unidade publicada, pelo ID. Unidade nova usa o padrão até ganhar o seu. */
const scenes = (text: ReturnType<typeof copy>) => {
  const map = new Map<string, Scene>(
    Object.entries({
      'en-pre-a1-u01': scene(text.bosqueDasBoasVindas, 153, 'bloom'),
      'en-pre-a1-u02': scene(text.cabanaDoLago, 188, 'house', { water: true }),
      'en-pre-a1-u03': scene(text.farolDosNumeros, 205, 'tower', { water: true }),
      'en-pre-a1-u04': scene(text.vilaDosAmigos, 112, 'house'),
      'en-a1-u01': scene(text.pinheirosAoAmanhecer, 84, 'grove'),
      'en-a1-u02': scene(text.casasDaColina, 166, 'house'),
      'en-a1-u03': scene(text.cafeEntreBordos, 27, 'market'),
      'en-a1-u04': scene(text.feiraDoPorto, 192, 'market', { water: true }),
      'en-a1-u05': scene(text.praiaDasVelas, 197, 'boat', { water: true }),
      'en-a1-u06': scene(text.observatorioDoVale, 222, 'tower'),
      'en-a1-u07': scene(text.claroDoEncontro, 40, 'bloom'),
      'en-a1-u08': scene(text.bancaDaFeira, 22, 'market'),
      'en-a1-u09': scene(text.torreDosServicos, 275, 'tower'),
      'en-a1-u10': scene(text.ponteDoConvite, 196, 'boat', { water: true }),
      'en-a2-u01': scene(text.alamedaDosEucaliptos, 98, 'grove'),
      'en-a2-u02': scene(text.chaleDoMirante, 145, 'house'),
      'en-a2-u03': scene(text.estacaoDoVale, 265, 'tower'),
      'en-a2-u04': scene(text.bazarDaPraca, 34, 'market'),
      'en-a2-u05': scene(text.hortaDoMoinho, 310, 'bloom'),
      'en-a2-u06': scene(text.tocaDasErvas, 122, 'house'),
      'en-a2-u07': scene(text.oficinaDaClareira, 345, 'market'),
      'en-a2-u08': scene(text.bibliotecaDoCarvalho, 212, 'tower'),
      'en-a2-u09': scene(text.lagoDosRemos, 182, 'boat', { water: true }),
      'en-a2-u10': scene(text.pousadaDaEstrada, 60, 'house'),
      'en-a2-u11': scene(text.bosqueDasLembrancas, 130, 'grove'),
      'en-a2-u12': scene(text.mercadoDasTelas, 290, 'market'),
      'en-a2-u13': scene(text.jardimDoBairro, 78, 'bloom'),
      'en-a2-u14': scene(text.atelieDosProjetos, 10, 'tower'),
      'en-a2-u15': scene(text.portoDaPartida, 230, 'boat', { water: true }),
      'es-co-pre-a1-u01': scene(text.valeDoCocora, 140, 'grove', { palm: true }),
      'es-co-pre-a1-u02': scene(text.cafeDeSalento, 32, 'market'),
      'es-co-pre-a1-u03': scene(text.ruasDeCartagena, 181, 'house', { palm: true }),
      'es-co-pre-a1-u04': scene(text.relogioDePopayan, 212, 'tower'),
      'es-co-a1-u01': scene(text.jardimDeMedellin, 112, 'bloom'),
      'es-co-a1-u02': scene(text.pousadaDoCaribe, 188, 'house', { water: true, palm: true }),
      'es-co-a1-u03': scene(text.cafezalDeManizales, 57, 'grove'),
      'es-co-a1-u04': scene(text.mercadoDeCali, 24, 'market'),
      'es-co-a1-u05': scene(text.paramoDeSumapaz, 166, 'bloom'),
      'es-co-a1-u06': scene(text.baiaDeSantaMarta, 200, 'boat', { water: true, palm: true }),
      'es-co-a1-u07': scene(text.tayrona, 120, 'grove', { water: true, palm: true }),
      'es-co-a1-u08': scene(text.barranquilla, 40, 'market'),
      'es-co-a1-u09': scene(text.villaDeLeyva, 320, 'house'),
      'es-co-a1-u10': scene(text.canoCristales, 280, 'bloom', { water: true }),
      'es-co-a2-u01': scene(text.guatape, 165, 'house', { water: true }),
      'es-co-a2-u02': scene(text.zipaquira, 230, 'tower'),
      'es-co-a2-u03': scene(text.bucaramanga, 20, 'bloom'),
      'es-co-a2-u04': scene(text.pereira, 70, 'market'),
      'es-co-a2-u05': scene(text.armenia, 105, 'grove'),
      'es-co-a2-u06': scene(text.ibague, 300, 'house'),
      'es-co-a2-u07': scene(text.neiva, 250, 'boat', { water: true }),
      'es-co-a2-u08': scene(text.pasto, 10, 'tower'),
      'es-co-a2-u09': scene(text.leticia, 150, 'grove', { water: true, palm: true }),
      'es-co-a2-u10': scene(text.sanAndres, 195, 'boat', { water: true, palm: true }),
      'es-co-a2-u11': scene(text.barichara, 35, 'house'),
      'es-co-a2-u12': scene(text.tunja, 285, 'market'),
      'es-co-a2-u13': scene(text.quibdo, 330, 'bloom', { water: true, palm: true }),
      'es-co-a2-u14': scene(text.yopal, 85, 'house'),
      'es-co-a2-u15': scene(text.caboDeLaVela, 155, 'boat', { water: true }),
      'pt-BR-pre-a1-u01': scene(text.rioDeJaneiro, 210, 'boat', { water: true, palm: true }),
      'pt-BR-pre-a1-u02': scene(text.salvador, 30, 'house', { palm: true }),
      'pt-BR-pre-a1-u03': scene(text.brasilia, 120, 'tower'),
      'pt-BR-pre-a1-u04': scene(text.manaus, 155, 'grove', { water: true, palm: true }),
      'pt-BR-a1-u01': scene(text.saoPaulo, 285, 'market'),
      'pt-BR-a1-u02': scene(text.beloHorizonte, 350, 'bloom'),
      'pt-BR-a1-u03': scene(text.fortaleza, 195, 'boat', { water: true, palm: true }),
      'pt-BR-a1-u04': scene(text.recife, 45, 'house', { water: true, palm: true }),
      'pt-BR-a1-u05': scene(text.portoAlegre, 315, 'market', { water: true }),
      'pt-BR-a1-u06': scene(text.belem, 130, 'grove', { water: true, palm: true }),
      'pt-BR-a1-u07': scene(text.florianopolis, 205, 'boat', { water: true, palm: true }),
      'pt-BR-a1-u08': scene(text.curitiba, 330, 'bloom'),
      'pt-BR-a1-u09': scene(text.goiania, 85, 'tower'),
      'pt-BR-a1-u10': scene(text.natal, 185, 'boat', { water: true, palm: true }),
      'pt-BR-a2-u01': scene(text.maceio, 145, 'grove', { water: true, palm: true }),
      'pt-BR-a2-u02': scene(text.joaoPessoa, 35, 'house', { water: true, palm: true }),
      'pt-BR-a2-u03': scene(text.aracaju, 275, 'market', { water: true, palm: true }),
      'pt-BR-a2-u04': scene(text.vitoria, 110, 'tower', { water: true }),
      'pt-BR-a2-u05': scene(text.campoGrande, 5, 'bloom'),
      'pt-BR-a2-u06': scene(text.cuiaba, 90, 'house'),
      'pt-BR-a2-u07': scene(text.palmas, 230, 'tower', { water: true, palm: true }),
      'pt-BR-a2-u08': scene(text.portoVelho, 170, 'boat', { water: true, palm: true }),
      'pt-BR-a2-u09': scene(text.rioBranco, 310, 'grove', { palm: true }),
      'pt-BR-a2-u10': scene(text.boaVista, 55, 'market', { water: true }),
      'pt-BR-a2-u11': scene(text.macapa, 200, 'boat', { water: true, palm: true }),
      'pt-BR-a2-u12': scene(text.teresina, 335, 'bloom'),
      'pt-BR-a2-u13': scene(text.saoLuis, 25, 'house', { water: true, palm: true }),
      'pt-BR-a2-u14': scene(text.ouroPreto, 138, 'tower'),
      'pt-BR-a2-u15': scene(text.fozDoIguacu, 265, 'bloom', { water: true }),
    }),
  );
  // O curso en-es reaproveita as cenas do curso en na mesma posição, sem duplicar a lista acima.
  for (const [id, value] of [...map]) {
    if (id.startsWith('en-') && !id.startsWith('en-es-')) {
      map.set(`en-es-${id.slice('en-'.length)}`, value);
    }
  }
  return map;
};

export const skyOf = ({ hue }: Scene) => `hsl(${hue} 72% 79%)`;

const byLanguage = new Map<ReturnType<typeof copy>, Map<string, Scene>>();
export function sceneFor(unitId: string): Scene {
  const text = copy();
  let map = byLanguage.get(text);
  if (!map) {
    map = scenes(text);
    byLanguage.set(text, map);
  }
  return map.get(unitId) ?? fallback;
}
