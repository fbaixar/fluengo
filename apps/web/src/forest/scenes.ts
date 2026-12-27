export type Landmark = 'grove' | 'market' | 'house' | 'tower' | 'bloom' | 'boat';

export interface Scene {
  place: string;
  /** Matiz do céu e do chão. */
  hue: number;
  landmark: Landmark;
  water?: boolean;
  palm?: boolean;
}

const fallback: Scene = { place: 'Clareira da mata', hue: 140, landmark: 'grove' };

const scene = (place: string, hue: number, landmark: Landmark, extra: Partial<Scene> = {}) => ({
  place,
  hue,
  landmark,
  ...extra,
});

/** Cenário de cada unidade publicada, pelo ID. Unidade nova usa o padrão até ganhar o seu. */
const scenes = new Map<string, Scene>(
  Object.entries({
    'en-pre-a1-u01': scene('Bosque das boas-vindas', 153, 'bloom'),
    'en-pre-a1-u02': scene('Cabana do lago', 188, 'house', { water: true }),
    'en-pre-a1-u03': scene('Farol dos números', 205, 'tower', { water: true }),
    'en-pre-a1-u04': scene('Vila dos amigos', 112, 'house'),
    'en-a1-u01': scene('Pinheiros ao amanhecer', 84, 'grove'),
    'en-a1-u02': scene('Casas da colina', 166, 'house'),
    'en-a1-u03': scene('Café entre bordos', 27, 'market'),
    'en-a1-u04': scene('Feira do porto', 192, 'market', { water: true }),
    'en-a1-u05': scene('Praia das velas', 197, 'boat', { water: true }),
    'en-a1-u06': scene('Observatório do vale', 222, 'tower'),
    'es-co-pre-a1-u01': scene('Vale do Cocora', 140, 'grove', { palm: true }),
    'es-co-pre-a1-u02': scene('Café de Salento', 32, 'market'),
    'es-co-pre-a1-u03': scene('Ruas de Cartagena', 181, 'house', { palm: true }),
    'es-co-pre-a1-u04': scene('Relógio de Popayán', 212, 'tower'),
    'es-co-a1-u01': scene('Jardim de Medellín', 112, 'bloom'),
    'es-co-a1-u02': scene('Pousada do Caribe', 188, 'house', { water: true, palm: true }),
    'es-co-a1-u03': scene('Cafezal de Manizales', 57, 'grove'),
    'es-co-a1-u04': scene('Mercado de Cali', 24, 'market'),
    'es-co-a1-u05': scene('Páramo de Sumapaz', 166, 'bloom'),
    'es-co-a1-u06': scene('Baía de Santa Marta', 200, 'boat', { water: true, palm: true }),
  }),
);

export const skyOf = ({ hue }: Scene) => `hsl(${hue} 72% 79%)`;

export const sceneFor = (unitId: string): Scene => scenes.get(unitId) ?? fallback;
