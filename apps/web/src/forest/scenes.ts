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
const scenes = (text: ReturnType<typeof copy>) =>
  new Map<string, Scene>(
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
    }),
  );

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
