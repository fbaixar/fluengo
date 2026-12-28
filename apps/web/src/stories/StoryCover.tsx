// Capas das histórias: peças em SVG/CSS combinadas para dar um lugar e um segundo elemento a cada
// história. As camadas se mexem de leve, com transform e opacity, e param fora da tela.
import type { CSSProperties } from 'react';
import { Tree } from '../forest/Landscape.tsx';

export type CoverMotif =
  | 'cup'
  | 'cat'
  | 'house'
  | 'moon'
  | 'swim'
  | 'bowl'
  | 'lift'
  | 'jacket'
  | 'cake'
  | 'key'
  | 'folder'
  | 'clock'
  | 'sun'
  | 'camera'
  | 'basket'
  | 'bread'
  | 'curtain'
  | 'bed'
  | 'clinic'
  | 'octopus'
  | 'bus'
  | 'beach'
  | 'parcel'
  | 'car'
  | 'badge'
  | 'exam'
  | 'deadline'
  | 'juice'
  | 'book';

export type CoverPlace =
  | 'table'
  | 'counter'
  | 'desk'
  | 'street'
  | 'room'
  | 'bedroom'
  | 'field'
  | 'pool'
  | 'beach'
  | 'stage'
  | 'shelf'
  | 'clinic'
  | 'market';

export type CoverExtra =
  | 'plant'
  | 'flower'
  | 'ball'
  | 'lamp'
  | 'letter'
  | 'ticket'
  | 'backpack'
  | 'pill'
  | 'glass'
  | 'cross'
  | 'bird'
  | 'gift'
  | 'star'
  | 'book'
  | 'bread'
  | 'cup'
  | 'basket'
  | 'clock'
  | 'house';

export interface CoverScene {
  key: string;
  sky: readonly [string, string];
  hillFar: string;
  hillNear: string;
  ground: string;
  accent: string;
  motif: CoverMotif;
  place: CoverPlace;
  extra: CoverExtra;
  extraSide: 'left' | 'right';
  time: 'day' | 'dusk' | 'night';
  terrain: 'hills' | 'water' | 'city' | 'garden';
}

type Palette = Pick<
  CoverScene,
  'sky' | 'hillFar' | 'hillNear' | 'ground' | 'accent' | 'time' | 'terrain'
>;

const palettes: Record<string, Palette> = {
  gardenWarm: {
    sky: ['#ffe3a8', '#fff3d6'],
    hillFar: '#93d9a1',
    hillNear: '#4fb87a',
    ground: '#1f8a63',
    accent: '#ff8c42',
    time: 'day',
    terrain: 'garden',
  },
  cityBlue: {
    sky: ['#bde7ff', '#e9f6ff'],
    hillFar: '#8fcbe8',
    hillNear: '#4f9fbf',
    ground: '#2f7f9d',
    accent: '#e8564a',
    time: 'day',
    terrain: 'city',
  },
  nightBlue: {
    sky: ['#142b5c', '#3a5b94'],
    hillFar: '#243f70',
    hillNear: '#1b3059',
    ground: '#132445',
    accent: '#ffd76a',
    time: 'night',
    terrain: 'city',
  },
  lagoon: {
    sky: ['#9ee8ff', '#e3fbff'],
    hillFar: '#58c7d6',
    hillNear: '#1a9fb5',
    ground: '#0c7d9c',
    accent: '#ffd400',
    time: 'day',
    terrain: 'water',
  },
  cafeWarm: {
    sky: ['#ffd9a8', '#fff0d9'],
    hillFar: '#e8a36d',
    hillNear: '#bc6d42',
    ground: '#7f4a33',
    accent: '#ffd400',
    time: 'day',
    terrain: 'city',
  },
  riceTable: {
    sky: ['#ffe6b8', '#fff6e4'],
    hillFar: '#e7b777',
    hillNear: '#c68b4b',
    ground: '#8c5a35',
    accent: '#e35b3b',
    time: 'day',
    terrain: 'garden',
  },
  hallBlue: {
    sky: ['#bfdef5', '#eef8ff'],
    hillFar: '#7eb1d0',
    hillNear: '#4f83a8',
    ground: '#355f80',
    accent: '#ffcf45',
    time: 'day',
    terrain: 'city',
  },
  shopPink: {
    sky: ['#f8cfe0', '#fff0f6'],
    hillFar: '#d9a1be',
    hillNear: '#ad7196',
    ground: '#7f4f73',
    accent: '#064ef5',
    time: 'day',
    terrain: 'city',
  },
  partyDusk: {
    sky: ['#c9c4ff', '#f0edff'],
    hillFar: '#9d94e8',
    hillNear: '#6c61c9',
    ground: '#443a9a',
    accent: '#ffd400',
    time: 'dusk',
    terrain: 'garden',
  },
  keyGreen: {
    sky: ['#c7f0da', '#e9fff3'],
    hillFar: '#7bcf9d',
    hillNear: '#499f77',
    ground: '#2c725f',
    accent: '#ffd400',
    time: 'day',
    terrain: 'garden',
  },
  archiveWarm: {
    sky: ['#ffe1b5', '#fff4e0'],
    hillFar: '#e6b07e',
    hillNear: '#ba7d52',
    ground: '#7b5138',
    accent: '#064ef5',
    time: 'day',
    terrain: 'city',
  },
  waitingTeal: {
    sky: ['#b8ecf0', '#e8fbff'],
    hillFar: '#77c9ce',
    hillNear: '#419ba5',
    ground: '#2a707c',
    accent: '#ffd400',
    time: 'day',
    terrain: 'city',
  },
  sunGold: {
    sky: ['#ffe08a', '#fff5cf'],
    hillFar: '#f2b95e',
    hillNear: '#d98a3e',
    ground: '#99602d',
    accent: '#ff784a',
    time: 'day',
    terrain: 'garden',
  },
  parkBlue: {
    sky: ['#c2e4ff', '#eef9ff'],
    hillFar: '#84bfe0',
    hillNear: '#548fae',
    ground: '#386b84',
    accent: '#ffcf45',
    time: 'day',
    terrain: 'garden',
  },
  marketGold: {
    sky: ['#ffe5a3', '#fff6d9'],
    hillFar: '#e5c06f',
    hillNear: '#bb8f45',
    ground: '#7e5d30',
    accent: '#4f9a4a',
    time: 'day',
    terrain: 'garden',
  },
  bakeryPeach: {
    sky: ['#ffd6aa', '#fff0dd'],
    hillFar: '#e4a36d',
    hillNear: '#b97040',
    ground: '#7c452a',
    accent: '#ffd400',
    time: 'day',
    terrain: 'city',
  },
  takeawayDusk: {
    sky: ['#cdeeff', '#f0fbff'],
    hillFar: '#8ac7db',
    hillNear: '#4d9bb8',
    ground: '#2f7089',
    accent: '#ff8c42',
    time: 'dusk',
    terrain: 'water',
  },
  stagePurple: {
    sky: ['#e2c6ff', '#f7edff'],
    hillFar: '#b996e0',
    hillNear: '#8964b7',
    ground: '#5b3d82',
    accent: '#ffd400',
    time: 'dusk',
    terrain: 'city',
  },
  coffeeHills: {
    sky: ['#c7efcf', '#effbe9'],
    hillFar: '#73c489',
    hillNear: '#3f9460',
    ground: '#246b4c',
    accent: '#c98a4b',
    time: 'day',
    terrain: 'hills',
  },
  nightRoom: {
    sky: ['#1b2452', '#4a4f8c'],
    hillFar: '#26386b',
    hillNear: '#1c2b52',
    ground: '#101d3b',
    accent: '#ffcf6a',
    time: 'night',
    terrain: 'city',
  },
  clinicSoft: {
    sky: ['#c8f2ef', '#eefcfb'],
    hillFar: '#8ed9d2',
    hillNear: '#4fa9ad',
    ground: '#2d7f88',
    accent: '#e8564a',
    time: 'day',
    terrain: 'city',
  },
  restaurantSea: {
    sky: ['#b8ecff', '#eafcff'],
    hillFar: '#78cfe0',
    hillNear: '#3d9cb6',
    ground: '#226b84',
    accent: '#e8564a',
    time: 'day',
    terrain: 'water',
  },
  busBlue: {
    sky: ['#c4e4ff', '#eff8ff'],
    hillFar: '#8bc2e2',
    hillNear: '#4c93b8',
    ground: '#2c6d8f',
    accent: '#ffd400',
    time: 'day',
    terrain: 'city',
  },
  beachSky: {
    sky: ['#a9ecff', '#f0fdff'],
    hillFar: '#71d0dc',
    hillNear: '#2aa8b8',
    ground: '#d9b46c',
    accent: '#ff784a',
    time: 'day',
    terrain: 'water',
  },
  parcelMint: {
    sky: ['#cdf3df', '#effff7'],
    hillFar: '#86d4ae',
    hillNear: '#44a47f',
    ground: '#28795f',
    accent: '#ffcf45',
    time: 'day',
    terrain: 'city',
  },
  garageGray: {
    sky: ['#d6e3ee', '#f3f8fc'],
    hillFar: '#9ab5c9',
    hillNear: '#5f819b',
    ground: '#3e5c75',
    accent: '#e8564a',
    time: 'day',
    terrain: 'city',
  },
  officeLilac: {
    sky: ['#e3d9ff', '#f8f3ff'],
    hillFar: '#b7a6e6',
    hillNear: '#7d6cc0',
    ground: '#56488f',
    accent: '#ffd400',
    time: 'day',
    terrain: 'city',
  },
  schoolSage: {
    sky: ['#d8f0cf', '#f3fbf0'],
    hillFar: '#9ecf91',
    hillNear: '#5e9f6a',
    ground: '#39734e',
    accent: '#ffcf45',
    time: 'day',
    terrain: 'garden',
  },
  deadlinePeach: {
    sky: ['#ffd8c4', '#fff3eb'],
    hillFar: '#eeb08f',
    hillNear: '#c9795c',
    ground: '#8d4e3c',
    accent: '#e8564a',
    time: 'day',
    terrain: 'city',
  },
  juiceCitrus: {
    sky: ['#ffefad', '#fffbe6'],
    hillFar: '#efcf7f',
    hillNear: '#c99a46',
    ground: '#8f6b2c',
    accent: '#ff9f1c',
    time: 'day',
    terrain: 'garden',
  },
  gardenFresh: {
    sky: ['#d8fbf1', '#eefef9'],
    hillFar: '#7fd9b5',
    hillNear: '#3aae86',
    ground: '#1e7d61',
    accent: '#ffd400',
    time: 'day',
    terrain: 'garden',
  },
};

const make = (
  key: string,
  palette: Palette,
  motif: CoverMotif,
  place: CoverPlace,
  extra: CoverExtra,
  extraSide: 'left' | 'right' = 'right',
): CoverScene => ({ key, ...palette, motif, place, extra, extraSide });

const scenes: Record<string, CoverScene> = {
  // Inglês (10)
  'en-story-a-cat-with-three-names': make(
    'gato-no-jardim',
    palettes.gardenWarm!,
    'cat',
    'field',
    'flower',
  ),
  'en-story-across-from-the-pharmacy': make(
    'farmacia-da-esquina',
    palettes.cityBlue!,
    'house',
    'street',
    'plant',
  ),
  'en-story-good-night-samira': make(
    'noite-da-samira',
    palettes.nightBlue!,
    'moon',
    'bedroom',
    'bird',
  ),
  'en-story-i-can-swim-very-well': make('lagoa-de-nado', palettes.lagoon!, 'swim', 'pool', 'ball'),
  'en-story-just-a-coffee': make('cafe-da-manha', palettes.cafeWarm!, 'cup', 'table', 'bread'),
  'en-story-rice-beans-and-tea': make('mesa-de-arroz', palettes.riceTable!, 'bowl', 'table', 'cup'),
  'en-story-the-elevator': make(
    'corredor-do-elevador',
    palettes.hallBlue!,
    'lift',
    'room',
    'plant',
  ),
  'en-story-the-perfect-jacket': make(
    'vitrine-da-jaqueta',
    palettes.shopPink!,
    'jacket',
    'shelf',
    'ticket',
  ),
  'en-story-twelve-candles-please': make(
    'festa-das-velas',
    palettes.partyDusk!,
    'cake',
    'table',
    'gift',
  ),
  'en-story-where-is-my-key': make('porta-e-chave', palettes.keyGreen!, 'key', 'room', 'lamp'),

  // Espanhol colombiano (10)
  'es-CO-story-el-archivo': make(
    'arquivo-de-pastas',
    palettes.archiveWarm!,
    'folder',
    'desk',
    'plant',
  ),
  'es-CO-story-el-turno': make('sala-de-espera', palettes.waitingTeal!, 'clock', 'room', 'book'),
  'es-CO-story-hola-sol': make('encontro-com-o-sol', palettes.sunGold!, 'sun', 'field', 'bird'),
  'es-CO-story-la-foto': make('foto-no-parque', palettes.parkBlue!, 'camera', 'field', 'flower'),
  'es-CO-story-la-lista': make('feira-da-lista', palettes.marketGold!, 'basket', 'market', 'bread'),
  'es-CO-story-la-panaderia': make(
    'forno-da-padaria',
    palettes.bakeryPeach!,
    'bread',
    'counter',
    'cup',
  ),
  'es-CO-story-para-llevar': make(
    'janela-para-llevar',
    palettes.takeawayDusk!,
    'cup',
    'counter',
    'ticket',
  ),
  'es-CO-story-primera-fila': make(
    'primeira-fila-do-teatro',
    palettes.stagePurple!,
    'curtain',
    'stage',
    'ticket',
  ),
  'es-CO-story-un-tinto-por-favor': make(
    'cafezal-de-tinto',
    palettes.coffeeHills!,
    'cup',
    'table',
    'plant',
  ),
  'es-CO-story-una-cama-libre': make(
    'quarto-aconchegante',
    palettes.nightRoom!,
    'bed',
    'bedroom',
    'lamp',
  ),

  // Inglês para quem fala espanhol (10): mesma história, capa própria em outra luz.
  'en-es-story-a-cat-with-three-names': make(
    'en-es-gato-no-jardim',
    { ...palettes.gardenWarm!, sky: ['#ffd6c2', '#fff0e6'], accent: '#e8564a' },
    'cat',
    'field',
    'flower',
    'left',
  ),
  'en-es-story-across-from-the-pharmacy': make(
    'en-es-farmacia-da-esquina',
    { ...palettes.cityBlue!, sky: ['#b8e1ff', '#eef7ff'], hillFar: '#9ed0e8', accent: '#f2a03d' },
    'house',
    'street',
    'plant',
    'left',
  ),
  'en-es-story-good-night-samira': make(
    'en-es-noite-da-samira',
    { ...palettes.nightBlue!, sky: ['#1b2452', '#4a4f8c'] },
    'moon',
    'bedroom',
    'book',
    'left',
  ),
  'en-es-story-i-can-swim-very-well': make(
    'en-es-lagoa-de-nado',
    { ...palettes.lagoon!, sky: ['#8fe3f4', '#e3fbff'], accent: '#ff9f1c' },
    'swim',
    'pool',
    'ball',
    'left',
  ),
  'en-es-story-just-a-coffee': make(
    'en-es-cafe-da-manha',
    { ...palettes.cafeWarm!, sky: ['#ffd2b0', '#fff0e2'], accent: '#c98a4b' },
    'cup',
    'table',
    'bread',
    'left',
  ),
  'en-es-story-rice-beans-and-tea': make(
    'en-es-mesa-de-arroz',
    { ...palettes.riceTable!, sky: ['#ffe1a8', '#fff6df'], accent: '#4f9a4a' },
    'bowl',
    'table',
    'cup',
    'left',
  ),
  'en-es-story-the-elevator': make(
    'en-es-corredor-do-elevador',
    { ...palettes.hallBlue!, sky: ['#c7d9f5', '#eff5ff'], accent: '#ffd400' },
    'lift',
    'room',
    'plant',
    'left',
  ),
  'en-es-story-the-perfect-jacket': make(
    'en-es-vitrine-da-jaqueta',
    { ...palettes.shopPink!, sky: ['#f5c6da', '#fff0f6'], accent: '#7a4fd6' },
    'jacket',
    'shelf',
    'ticket',
    'left',
  ),
  'en-es-story-twelve-candles-please': make(
    'en-es-festa-das-velas',
    { ...palettes.partyDusk!, sky: ['#d3c9ff', '#fff1ff'], accent: '#ff9f1c' },
    'cake',
    'table',
    'gift',
    'left',
  ),
  'en-es-story-where-is-my-key': make(
    'en-es-porta-e-chave',
    { ...palettes.keyGreen!, sky: ['#c3ecd5', '#ecfff4'], accent: '#e8564a' },
    'key',
    'room',
    'lamp',
    'left',
  ),

  // Português para quem fala espanhol (10)
  'pt-BR-story-a-consulta-e-amanha': make(
    'pt-br-consulta',
    palettes.clinicSoft!,
    'clinic',
    'clinic',
    'plant',
  ),
  'pt-BR-story-a-conta-do-polvo': make(
    'pt-br-polvo',
    palettes.restaurantSea!,
    'octopus',
    'table',
    'glass',
  ),
  'pt-BR-story-a-linha-certa': make('pt-br-linha', palettes.busBlue!, 'bus', 'street', 'cross'),
  'pt-BR-story-a-praia-e-o-cinema': make(
    'pt-br-praia-cinema',
    palettes.beachSky!,
    'beach',
    'beach',
    'ticket',
  ),
  'pt-BR-story-a-receita-na-encomenda': make(
    'pt-br-encomenda',
    palettes.parcelMint!,
    'parcel',
    'counter',
    'pill',
  ),
  'pt-BR-story-o-barulho-do-carro': make(
    'pt-br-carro',
    palettes.garageGray!,
    'car',
    'street',
    'basket',
  ),
  'pt-BR-story-o-cracha-trocado': make(
    'pt-br-cracha',
    palettes.officeLilac!,
    'badge',
    'desk',
    'plant',
  ),
  'pt-BR-story-o-exame-na-pasta': make(
    'pt-br-exame',
    palettes.schoolSage!,
    'exam',
    'desk',
    'backpack',
  ),
  'pt-BR-story-o-prazo-e-a-prova': make(
    'pt-br-prazo',
    palettes.deadlinePeach!,
    'deadline',
    'desk',
    'backpack',
  ),
  'pt-BR-story-o-vaso-de-suco': make(
    'pt-br-suco',
    palettes.juiceCitrus!,
    'juice',
    'table',
    'flower',
  ),
};

/** Capa padrão para história nova que ainda não tem cena cadastrada. */
export const defaultCoverScene: CoverScene = make(
  'capa-padrao',
  palettes.gardenFresh!,
  'book',
  'table',
  'flower',
);

/** Cena da capa pelo id da história; sem cadastro, cai na capa padrão. */
export function coverSceneFor(storyId: string): CoverScene {
  return scenes[storyId] ?? defaultCoverScene;
}

function Motif({ motif, accent }: { motif: CoverMotif; accent: string }) {
  switch (motif) {
    case 'cup':
      return (
        <g transform="translate(160 118)">
          <ellipse cx="0" cy="22" rx="34" ry="7" fill="#001443" opacity=".22" />
          <path
            d="M-22 0h44v12q0 10-12 10h-20q-12 0-12-10Z"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path d="M22 3q12 0 12 7t-12 7" fill="none" stroke="#001443" strokeWidth="2.5" />
          <path
            d="M-14-18q-5 6 0 12M2-18q-5 6 0 12M16-16q-3 5 0 9"
            className="sc-steam"
            fill="none"
            stroke="#fff"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <rect x="-18" y="-5" width="24" height="4" rx="2" fill={accent} />
        </g>
      );
    case 'cat':
      return (
        <g transform="translate(160 118)">
          <ellipse cx="0" cy="20" rx="30" ry="6" fill="#001443" opacity=".22" />
          <path
            d="M-22 18q-3-16 8-22q-10-16 2-22q8 5 10 10q8-5 16 0q2-7 10-10q11 8 0 22q10 8 6 22Z"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path
            d="M-7 2q2-3 4 0M7 2q2-3 4 0"
            fill="none"
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M-2 8l2 2 2-2"
            fill="none"
            stroke="#001443"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M-24 12q-16-2-12-12"
            fill="none"
            stroke="#001443"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );
    case 'house':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="26" rx="40" ry="7" fill="#001443" opacity=".22" />
          <rect
            x="-28"
            y="-10"
            width="56"
            height="34"
            fill="#fff4d6"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path
            d="M-35-10L0-34L35-10Z"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <rect x="-7" y="6" width="14" height="18" rx="2" fill="#145377" />
          <rect
            x="-21"
            y="0"
            width="10"
            height="10"
            fill="#8ad9ea"
            stroke="#001443"
            strokeWidth="2"
          />
          <rect
            x="11"
            y="0"
            width="10"
            height="10"
            fill="#8ad9ea"
            stroke="#001443"
            strokeWidth="2"
          />
          <g className="sc-bob">
            <path d="M0-42v10M-5-37h10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
      );
    case 'moon':
      return (
        <g transform="translate(160 114)">
          <rect
            x="-46"
            y="-38"
            width="92"
            height="68"
            rx="10"
            fill="#0c1d3d"
            stroke="#ffd76a"
            strokeWidth="3"
          />
          <path
            d="M-32-26a20 20 0 1 0 24 26a16 16 0 0 1-24-26Z"
            fill="#ffd76a"
            className="sc-pulse"
          />
          <circle cx="26" cy="-22" r="2.5" fill="#fff" className="sc-pulse" />
          <circle cx="12" cy="-8" r="1.8" fill="#fff" className="sc-pulse" />
          <rect x="-12" y="18" width="24" height="12" rx="4" fill="#ffd76a" opacity=".8" />
        </g>
      );
    case 'swim':
      return (
        <g transform="translate(160 118)">
          <path
            d="M-54 16q14-8 28 0t28 0t28 0t24 0"
            fill="none"
            stroke="#fff"
            strokeWidth="3"
            strokeLinecap="round"
            className="sc-wave"
          />
          <path
            d="M-48 26q12-6 24 0t24 0t24 0t24 0"
            fill="none"
            stroke="#e8fbff"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity=".7"
            className="sc-wave sc-wave--late"
          />
          <circle cx="-6" cy="-22" r="11" fill="#fff4d6" stroke="#001443" strokeWidth="2.5" />
          <path
            d="M-22 0q16-12 32 0"
            fill="none"
            stroke={accent}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="32" cy="-32" r="3" fill="#fff" className="sc-pulse" />
          <circle cx="42" cy="-42" r="2" fill="#fff" className="sc-pulse" />
        </g>
      );
    case 'bowl':
      return (
        <g transform="translate(160 116)">
          <ellipse cx="0" cy="24" rx="36" ry="6" fill="#001443" opacity=".22" />
          <path
            d="M-32-4h64q-6 26-32 26t-32-26Z"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path d="M-25-4q8-14 25-14t25 14Z" fill="#fff" stroke="#001443" strokeWidth="2.5" />
          {[-14, -4, 8, 16].map((x) => (
            <circle key={x} cx={x} cy="-10" r="2.4" fill="#c98a4b" />
          ))}
          <path d="M40-4h10q7 0 7 7t-7 7h-10Z" fill="#fff" stroke="#001443" strokeWidth="2.5" />
          <path
            d="M44-10q-3 4 0 8"
            className="sc-steam"
            fill="none"
            stroke="#fff"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      );
    case 'lift':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="28" rx="42" ry="7" fill="#001443" opacity=".22" />
          <rect
            x="-34"
            y="-38"
            width="68"
            height="66"
            rx="4"
            fill="#dfeaf7"
            stroke="#001443"
            strokeWidth="3"
          />
          <path d="M0-36v62" stroke="#001443" strokeWidth="3" />
          <path
            d="M-18-18l6 6 6-6M-18-4l6 6 6-6"
            fill="none"
            stroke={accent}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="sc-pulse"
          />
          <path
            d="M12 20l6-6 6 6M12 6l6-6 6 6"
            fill="none"
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="0" cy="-36" r="5" fill={accent} stroke="#001443" strokeWidth="2" />
        </g>
      );
    case 'jacket':
      return (
        <g transform="translate(160 116)">
          <path d="M0-38v8" stroke="#001443" strokeWidth="3" strokeLinecap="round" />
          <path d="M0-30q8 0 8 6q0 5-6 6" fill="none" stroke="#001443" strokeWidth="3" />
          <path
            d="M-8-24q-18 8-22 28l12 4q3-12 8-16v32h20v-32q5 4 8 16l12-4q-4-20-22-28l-8 8Z"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M-4-12v34" stroke="#001443" strokeWidth="2" strokeDasharray="3 4" />
          <circle cx="-9" cy="2" r="1.8" fill="#fff" />
          <circle cx="-9" cy="12" r="1.8" fill="#fff" />
        </g>
      );
    case 'cake':
      return (
        <g transform="translate(160 118)">
          <ellipse cx="0" cy="26" rx="36" ry="6" fill="#001443" opacity=".22" />
          <rect
            x="-30"
            y="2"
            width="60"
            height="20"
            rx="5"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path d="M-30 8q10 8 20 0t20 0t20 0" fill="none" stroke={accent} strokeWidth="4" />
          {[-18, 0, 18].map((x) => (
            <g key={x} className="sc-flicker">
              <rect
                x={x - 2}
                y="-18"
                width="4"
                height="18"
                fill="#fff"
                stroke="#001443"
                strokeWidth="1.5"
              />
              <path
                d={`M${x} -28q6 6 0 10q-6-4 0-10Z`}
                fill="#ffd400"
                stroke="#001443"
                strokeWidth="1.5"
              />
            </g>
          ))}
        </g>
      );
    case 'key':
      return (
        <g transform="translate(160 116)">
          <rect
            x="-42"
            y="-32"
            width="34"
            height="58"
            rx="4"
            fill="#fff4d6"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <circle cx="-25" cy="0" r="4" fill="#145377" />
          <g transform="translate(14 0) rotate(-28)" className="sc-key">
            <circle cx="-12" cy="-10" r="11" fill="none" stroke={accent} strokeWidth="5" />
            <path
              d="M-4-2l24 24M12 14l6-6M19 21l5-5"
              stroke={accent}
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        </g>
      );
    case 'folder':
      return (
        <g transform="translate(160 116)">
          <ellipse cx="0" cy="24" rx="38" ry="6" fill="#001443" opacity=".22" />
          <g className="sc-bob">
            <rect
              x="-26"
              y="-28"
              width="42"
              height="48"
              rx="3"
              fill="#fff"
              stroke="#001443"
              strokeWidth="2.5"
              transform="rotate(-7)"
            />
            <rect
              x="-16"
              y="-24"
              width="42"
              height="48"
              rx="3"
              fill="#f5e5c8"
              stroke="#001443"
              strokeWidth="2.5"
              transform="rotate(4)"
            />
          </g>
          <path
            d="M-34 4h16l6 8h16l6-8h24v22q0 4-4 4h-60q-4 0-4-4Z"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'clock':
      return (
        <g transform="translate(160 114)">
          <circle cx="0" cy="-10" r="27" fill="#fff" stroke="#001443" strokeWidth="3" />
          <circle cx="0" cy="-10" r="3" fill="#001443" />
          <path
            d="M0-30v20l12 8"
            fill="none"
            stroke="#001443"
            strokeWidth="3"
            strokeLinecap="round"
            className="sc-hand"
          />
          <path d="M-34 30h68" stroke="#001443" strokeWidth="3" strokeLinecap="round" />
          <path
            d="M-21 30v-16h14v16M7 30v-16h14v16"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.2"
          />
        </g>
      );
    case 'sun':
      return (
        <g transform="translate(160 108)">
          <g className="sc-spin">
            {Array.from({ length: 8 }, (_, k) => (
              <path
                key={k}
                transform={`rotate(${k * 45})`}
                d="M0-36v-10"
                stroke={accent}
                strokeWidth="4"
                strokeLinecap="round"
              />
            ))}
          </g>
          <circle r="26" fill="#fff4a8" stroke="#001443" strokeWidth="2.5" className="sc-pulse" />
          <circle cx="-8" cy="-4" r="2.5" fill="#001443" />
          <circle cx="8" cy="-4" r="2.5" fill="#001443" />
          <path
            d="M-9 6q9 8 18 0"
            fill="none"
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M42-12l8 4-8 4M42 0l6 3-6 3"
            fill="none"
            stroke="#fff"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="sc-bob"
          />
        </g>
      );
    case 'camera':
      return (
        <g transform="translate(160 116)">
          <ellipse cx="0" cy="26" rx="36" ry="6" fill="#001443" opacity=".22" />
          <rect
            x="-34"
            y="-18"
            width="68"
            height="42"
            rx="7"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path d="M-16-18l5-9h22l5 9Z" fill="#001443" />
          <circle cx="0" cy="3" r="15" fill="#fff" stroke="#001443" strokeWidth="2.5" />
          <circle cx="0" cy="3" r="8" fill="#145377" stroke="#001443" strokeWidth="2" />
          <circle cx="23" cy="-9" r="3" fill="#fff" className="sc-pulse" />
          <g transform="translate(-48 -36) rotate(-10)" className="sc-bob">
            <rect width="20" height="16" rx="2" fill="#fff" stroke="#001443" strokeWidth="2" />
            <path d="M4 12l4-5 3 3 3-4 3 6Z" fill="#7bcf9d" />
          </g>
        </g>
      );
    case 'basket':
      return (
        <g transform="translate(160 116)">
          <ellipse cx="0" cy="26" rx="36" ry="6" fill="#001443" opacity=".22" />
          <path d="M-32-6h64l-7 30q-25 6-50 0Z" fill={accent} stroke="#001443" strokeWidth="2.5" />
          <path d="M-24 2h48M-22 12h44M-19 22h38" stroke="#001443" strokeWidth="1.8" opacity=".5" />
          <path d="M-30-6q10-30 30-30t30 30" fill="none" stroke="#001443" strokeWidth="3" />
          <ellipse
            cx="-8"
            cy="-16"
            rx="11"
            ry="8"
            fill="#3f7d3a"
            stroke="#001443"
            strokeWidth="2"
            className="sc-bob"
          />
          <circle cx="-8" cy="-14" r="3.5" fill="#8a5a2b" />
          <path
            d="M12-24q14 2 16 14q-14 2-16-14Z"
            fill="#ffd400"
            stroke="#001443"
            strokeWidth="2"
            className="sc-bob"
          />
        </g>
      );
    case 'bread':
      return (
        <g transform="translate(160 118)">
          <ellipse cx="0" cy="24" rx="40" ry="7" fill="#001443" opacity=".22" />
          <path
            d="M-40 4q0-28 28-28q22 0 28 18q18 0 18 14q0 10-12 10h-50q-12 0-12-14Z"
            fill="#f1b25e"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path
            d="M-22-14l8 12M-8-18l8 12M8-14l8 10"
            stroke="#fff4d6"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <g className="sc-steam" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
            <path d="M-22-34q-4 5 0 9M-6-38q-4 5 0 9M12-34q-4 5 0 9" />
          </g>
        </g>
      );
    case 'curtain':
      return (
        <g transform="translate(160 116)">
          <path
            d="M-44-42h14q6 28-4 46h-12q8-22 2-46ZM-24-42h10q4 26-4 44h-8q6-20 2-44ZM24-42h10q-4 24 2 44h-8q-8-18-4-44ZM44-42h-14q-6 28 4 46h12q-8-22-2-46Z"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="-48" y="-46" width="96" height="8" rx="4" fill="#001443" />
          <rect
            x="-26"
            y="-24"
            width="52"
            height="42"
            rx="5"
            fill="#fff4e6"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path
            d="M-16 16q-2-14 8-14t8 14ZM8 16q-2-14 8-14t8 14Z"
            fill="#5b3d82"
            stroke="#001443"
            strokeWidth="2"
            className="sc-pulse"
          />
        </g>
      );
    case 'bed':
      return (
        <g transform="translate(160 116)">
          <ellipse cx="0" cy="26" rx="44" ry="7" fill="#000" opacity=".28" />
          <rect
            x="-42"
            y="-2"
            width="84"
            height="24"
            rx="6"
            fill="#fff4d6"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <rect
            x="-42"
            y="-18"
            width="16"
            height="34"
            rx="4"
            fill="#c98a4b"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <rect
            x="-22"
            y="-12"
            width="28"
            height="14"
            rx="6"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path d="M6-2h34v18H6Z" fill={accent} stroke="#001443" strokeWidth="2.5" />
          <circle cx="34" cy="-24" r="2.5" fill="#ffd76a" className="sc-pulse" />
        </g>
      );
    case 'clinic':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="28" rx="38" ry="6" fill="#001443" opacity=".22" />
          <rect
            x="-26"
            y="-36"
            width="52"
            height="60"
            rx="7"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <rect
            x="-26"
            y="-36"
            width="52"
            height="14"
            rx="7"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path d="M-12-41v10M12-41v10" stroke="#001443" strokeWidth="3" strokeLinecap="round" />
          {[-16, 0, 16].map((x) => (
            <rect key={x} x={x - 5} y="-14" width="10" height="9" rx="2" fill="#d9ecf2" />
          ))}
          <g className="sc-pulse">
            <rect
              x="7"
              y="6"
              width="25"
              height="25"
              rx="5"
              fill="#fff"
              stroke="#001443"
              strokeWidth="2"
            />
            <path
              d="M19.5 11v15M12 18.5h15"
              stroke="#e8564a"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
        </g>
      );
    case 'octopus':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="28" rx="40" ry="7" fill="#001443" opacity=".22" />
          <ellipse cx="0" cy="18" rx="38" ry="10" fill="#fff" stroke="#001443" strokeWidth="2.5" />
          <path
            d="M-22 14q-8 10-2 18M-12 16q-4 12 2 18M0 16v18M12 16q4 12-2 18M22 14q8 10 2 18"
            fill="none"
            stroke={accent}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <circle cx="0" cy="-8" r="19" fill={accent} stroke="#001443" strokeWidth="2.5" />
          <circle cx="-7" cy="-12" r="2.5" fill="#001443" />
          <circle cx="7" cy="-12" r="2.5" fill="#001443" />
          <path
            d="M-4-3q4 3 8 0"
            fill="none"
            stroke="#001443"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <g className="sc-bob">
            <rect
              x="26"
              y="-18"
              width="20"
              height="28"
              rx="2"
              fill="#fff"
              stroke="#001443"
              strokeWidth="2"
              transform="rotate(8 36 -4)"
            />
            <path
              d="M31-10h9M31-5h9M31 0h6"
              stroke="#001443"
              strokeWidth="1.6"
              transform="rotate(8 36 -4)"
            />
          </g>
        </g>
      );
    case 'bus':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="28" rx="42" ry="7" fill="#001443" opacity=".22" />
          <rect
            x="-42"
            y="-24"
            width="72"
            height="44"
            rx="9"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
          />
          <rect
            x="-34"
            y="-16"
            width="18"
            height="14"
            rx="3"
            fill="#dff4ff"
            stroke="#001443"
            strokeWidth="2"
          />
          <rect
            x="-12"
            y="-16"
            width="18"
            height="14"
            rx="3"
            fill="#dff4ff"
            stroke="#001443"
            strokeWidth="2"
          />
          <rect
            x="10"
            y="-16"
            width="12"
            height="20"
            rx="3"
            fill="#dff4ff"
            stroke="#001443"
            strokeWidth="2"
          />
          <circle cx="-24" cy="22" r="8" fill="#001443" />
          <circle cx="-24" cy="22" r="3" fill="#fff" />
          <circle cx="16" cy="22" r="8" fill="#001443" />
          <circle cx="16" cy="22" r="3" fill="#fff" />
          <path d="M42 26V-30" stroke="#001443" strokeWidth="4" strokeLinecap="round" />
          <circle cx="42" cy="-31" r="11" fill="#fff" stroke="#001443" strokeWidth="3" />
          <rect
            x="37"
            y="-37"
            width="10"
            height="10"
            rx="2"
            fill={accent}
            stroke="#001443"
            strokeWidth="1.5"
          />
          <circle cx="39.5" cy="-29.5" r="1.5" fill="#001443" />
          <circle cx="44.5" cy="-29.5" r="1.5" fill="#001443" />
        </g>
      );
    case 'beach':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="26" rx="44" ry="7" fill="#001443" opacity=".2" />
          <path
            d="M-38 14q20-8 40 0t38 0"
            fill="none"
            stroke="#fff"
            strokeWidth="3"
            strokeLinecap="round"
            opacity=".8"
            className="sc-wave"
          />
          <path d="M-34 22h68" stroke={accent} strokeWidth="7" strokeLinecap="round" />
          <g className="sc-bob">
            <path d="M4 18V-26" stroke="#001443" strokeWidth="3" strokeLinecap="round" />
            <path
              d="M4-26q-26 0-34 20q16 4 34 2q18 2 34-2q-8-20-34-20Z"
              fill={accent}
              stroke="#001443"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path d="M4-26v22" stroke="#001443" strokeWidth="2" opacity=".4" />
            <path
              d="M-21-14q-8 2-11 8M25-12q7 2 10 6"
              stroke="#fff"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity=".8"
            />
          </g>
          <circle cx="-25" cy="-26" r="8" fill="#fff4a8" stroke="#001443" strokeWidth="2" />
        </g>
      );
    case 'parcel':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="26" rx="38" ry="6" fill="#001443" opacity=".22" />
          <rect
            x="-34"
            y="-18"
            width="68"
            height="44"
            rx="5"
            fill="#d9a36b"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path d="M-34-18l68 44M34-18l-68 44" stroke="#b97f52" strokeWidth="3" opacity=".8" />
          <rect
            x="-34"
            y="-18"
            width="68"
            height="12"
            fill="#c68b5b"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <rect
            x="-17"
            y="2"
            width="34"
            height="16"
            rx="2"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2"
            transform="rotate(-4)"
          />
          <path d="M-10 8h20M-10 12h12" stroke="#001443" strokeWidth="1.7" transform="rotate(-4)" />
          <g className="sc-pulse">
            <circle cx="26" cy="-2" r="7" fill={accent} stroke="#001443" strokeWidth="2" />
          </g>
        </g>
      );
    case 'car':
      return (
        <g transform="translate(160 116)">
          <ellipse cx="0" cy="24" rx="42" ry="6" fill="#001443" opacity=".22" />
          <path
            d="M-44 8q-2-16 12-18h10l8-14q4-6 12-6h14q8 0 13 6l8 14h10q12 2 11 18v4q0 4-4 4h-72q-4 0-4-4Z"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M-16-10l7-12h12v14h-19ZM8-22h12q5 0 8 4l6 8H8Z"
            fill="#dff4ff"
            stroke="#001443"
            strokeWidth="2"
          />
          <circle cx="-26" cy="12" r="9" fill="#001443" />
          <circle cx="-26" cy="12" r="3.5" fill="#fff" />
          <circle cx="26" cy="12" r="9" fill="#001443" />
          <circle cx="26" cy="12" r="3.5" fill="#fff" />
          <path
            d="M44 0h8M42 8h10"
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="sc-pulse"
          />
        </g>
      );
    case 'badge':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="28" rx="38" ry="6" fill="#001443" opacity=".22" />
          <path
            d="M-24-32q-6 14 2 28M24-32q6 14-2 28"
            fill="none"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <g className="sc-bob">
            <rect
              x="-34"
              y="-4"
              width="30"
              height="34"
              rx="5"
              fill="#fff"
              stroke="#001443"
              strokeWidth="2.4"
              transform="rotate(-8)"
            />
            <circle cx="-20" cy="8" r="5" fill={accent} />
            <path d="M-27 21h14M-27 25h9" stroke="#001443" strokeWidth="2" transform="rotate(-8)" />
          </g>
          <g className="sc-bob">
            <rect
              x="4"
              y="-10"
              width="30"
              height="34"
              rx="5"
              fill={accent}
              stroke="#001443"
              strokeWidth="2.4"
              transform="rotate(7)"
            />
            <circle cx="18" cy="3" r="5" fill="#fff" />
            <path d="M11 16h14M11 20h9" stroke="#001443" strokeWidth="2" transform="rotate(7)" />
          </g>
          <circle cx="-18" cy="-30" r="5" fill="#fff" stroke="#001443" strokeWidth="2" />
          <circle cx="18" cy="-30" r="5" fill="#fff" stroke="#001443" strokeWidth="2" />
          <path d="M-18-35v-8M18-35v-8" stroke="#001443" strokeWidth="2" />
        </g>
      );
    case 'exam':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="28" rx="38" ry="6" fill="#001443" opacity=".22" />
          <rect
            x="-36"
            y="-14"
            width="72"
            height="40"
            rx="5"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
          />
          <rect
            x="-20"
            y="-32"
            width="44"
            height="46"
            rx="3"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2.2"
            transform="rotate(-4)"
          />
          <path
            d="M-12-22h24M-12-14h24M-12-6h14"
            stroke="#001443"
            strokeWidth="2"
            transform="rotate(-4)"
          />
          <g className="sc-pulse">
            <path
              d="M14-4l5 5 9-11"
              fill="none"
              stroke="#1f8a63"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              transform="rotate(-4)"
            />
          </g>
          <path d="M18 22l20-12" stroke="#ffd400" strokeWidth="5" strokeLinecap="round" />
        </g>
      );
    case 'deadline':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="28" rx="38" ry="6" fill="#001443" opacity=".22" />
          <rect
            x="-30"
            y="-36"
            width="60"
            height="62"
            rx="6"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2.5"
          />
          <rect
            x="-30"
            y="-36"
            width="60"
            height="14"
            rx="6"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.5"
          />
          <path d="M-15-41v10M15-41v10" stroke="#001443" strokeWidth="3" strokeLinecap="round" />
          {[0, 1, 2].map((row) =>
            [0, 1, 2].map((col) => (
              <rect
                key={`${row}-${col}`}
                x={-19 + col * 14}
                y={-12 + row * 11}
                width="8"
                height="7"
                rx="1.5"
                fill={row === 0 && col === 2 ? accent : '#e3ebf5'}
                stroke="#001443"
                strokeWidth="1"
              />
            )),
          )}
          <circle
            cx="26"
            cy="18"
            r="14"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2.5"
            className="sc-pulse"
          />
          <path
            d="M26 10v8l6 4"
            fill="none"
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="sc-hand"
          />
        </g>
      );
    case 'juice':
      return (
        <g transform="translate(160 114)">
          <ellipse cx="0" cy="26" rx="38" ry="6" fill="#001443" opacity=".22" />
          <path
            d="M-24-24h36l-4 46h-28Z"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M-21-6h30l-3 26h-24Z" fill={accent} opacity=".85" />
          <path
            d="M-24-24h36l-4 46h-28Z"
            fill="none"
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M12-8q16 2 12 16q-2 7-10 8"
            fill="none"
            stroke="#001443"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="-2" cy="-10" r="7" fill="#ffd400" stroke="#001443" strokeWidth="2" />
          <path d="M-2-17v14M-9-10h14" stroke="#fff4a8" strokeWidth="2" />
          <path d="M28 20h16l-2 10H30Z" fill="#fff" stroke="#001443" strokeWidth="2.4" />
          <path d="M30 23h12" stroke={accent} strokeWidth="3" />
        </g>
      );
    case 'book':
      return (
        <g transform="translate(160 116)">
          <ellipse cx="0" cy="24" rx="42" ry="6" fill="#001443" opacity=".22" />
          <path
            d="M-40-14q20-10 40-2q20-8 40 2v32q-20-8-40 0q-20-8-40 0Z"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M0-16v34" stroke="#001443" strokeWidth="2.5" />
          <path
            d="M-30-6q12-4 22 0M-30 2q12-4 22 0M8-6q10-4 22 0M8 2q10-4 22 0"
            stroke="#bdd1ee"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M-8-18v14l5-4 5 4v-14Z"
            fill={accent}
            stroke="#001443"
            strokeWidth="2"
            strokeLinejoin="round"
            className="sc-pulse"
          />
        </g>
      );
  }
}

function City() {
  return (
    <g className="sc-city">
      <rect x="42" y="84" width="30" height="60" rx="3" fill="var(--sc-hill-near)" opacity=".8" />
      <rect x="56" y="72" width="22" height="72" rx="3" fill="var(--sc-hill-near)" />
      <rect x="248" y="88" width="26" height="56" rx="3" fill="var(--sc-hill-near)" opacity=".8" />
      <rect x="262" y="76" width="20" height="68" rx="3" fill="var(--sc-hill-near)" />
      {[64, 77, 258, 271].map((x) => (
        <rect
          key={x}
          x={x}
          y="88"
          width="6"
          height="8"
          rx="1"
          fill="#fff4a8"
          opacity=".8"
          className="sc-pulse"
        />
      ))}
    </g>
  );
}

function Water() {
  return (
    <g className="sc-water">
      <path d="M0 116q60-14 120 0t120 0t80 0v52H0Z" fill="#1a9fb5" opacity=".8" />
      <path
        d="M20 128q30-8 60 0t60 0M180 134q30-8 60 0t60 0"
        fill="none"
        stroke="#e8fbff"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".7"
        className="sc-shine"
      />
      <path
        d="M50 146q30-8 60 0t60 0M196 150q24-6 48 0"
        fill="none"
        stroke="#e8fbff"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity=".5"
        className="sc-shine"
      />
    </g>
  );
}

function GardenTrees() {
  return (
    <g className="sc-trees">
      <Tree x={22} y={148} s={0.36} palm={false} className="sc-tree" />
      <Tree x={298} y={148} s={0.4} palm={false} className="sc-tree" />
    </g>
  );
}

function PlaceShapes({ place, accent }: { place: CoverPlace; accent: string }) {
  switch (place) {
    case 'table':
      return (
        <>
          <rect x="70" y="139" width="180" height="13" rx="6" fill="var(--sc-ground)" />
          <rect x="84" y="140" width="152" height="4" rx="2" fill="#fff" opacity=".25" />
          <path
            d="M102 152v10M218 152v10"
            stroke="var(--sc-ground)"
            strokeWidth="5"
            strokeLinecap="round"
            opacity=".65"
          />
        </>
      );
    case 'counter':
      return (
        <>
          <rect x="50" y="137" width="220" height="14" rx="5" fill="var(--sc-ground)" />
          <rect x="62" y="138" width="196" height="4" rx="2" fill="#fff" opacity=".28" />
          <rect
            x="56"
            y="151"
            width="208"
            height="17"
            rx="4"
            fill="var(--sc-ground)"
            opacity=".72"
          />
        </>
      );
    case 'desk':
      return (
        <>
          <path
            d="M80 150v8M240 150v8"
            stroke="var(--sc-ground)"
            strokeWidth="5"
            strokeLinecap="round"
            opacity=".7"
          />
          <rect x="62" y="139" width="196" height="11" rx="4" fill="var(--sc-ground)" />
          <rect x="74" y="140" width="172" height="3" rx="1.5" fill="#fff" opacity=".25" />
        </>
      );
    case 'street':
      return (
        <>
          <rect x="0" y="142" width="320" height="26" fill="var(--sc-ground)" />
          <rect x="0" y="142" width="320" height="4" fill="#fff" opacity=".22" />
          <path
            d="M18 158h18M58 158h18M98 158h18M138 158h18M178 158h18M218 158h18M258 158h18M298 158h12"
            stroke="#fff"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity=".35"
          />
        </>
      );
    case 'room':
      return (
        <>
          <rect x="102" y="150" width="116" height="11" rx="5" fill={accent} opacity=".36" />
        </>
      );
    case 'bedroom':
      return (
        <>
          <rect x="98" y="150" width="124" height="11" rx="5" fill={accent} opacity=".32" />
          <rect
            x="240"
            y="120"
            width="34"
            height="25"
            rx="3"
            fill="var(--sc-ground)"
            stroke="#001443"
            strokeWidth="2"
          />
          <rect
            x="236"
            y="116"
            width="42"
            height="5"
            rx="2"
            fill="var(--sc-ground)"
            stroke="#001443"
            strokeWidth="2"
          />
        </>
      );
    case 'field':
      return (
        <>
          <path
            d="M0 150q20-8 40-2t40 0t40 2t40-2t40 0t40 2t40-2t40 0v20H0Z"
            fill="var(--sc-ground)"
            opacity=".55"
          />
          <path
            d="M36 146q2-12 7-16M48 146q-2-8-5-12M268 146q2-12 7-16M280 146q-2-8-5-12"
            stroke="var(--sc-hill-near)"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="58" cy="150" r="3" fill={accent} />
          <circle cx="256" cy="153" r="3" fill={accent} />
        </>
      );
    case 'pool':
      return (
        <>
          <rect x="0" y="132" width="320" height="36" fill="#1a9fb5" opacity=".55" />
          <path d="M0 146h320" stroke="#fff" strokeWidth="4" opacity=".35" />
          <path
            d="M20 150h280"
            strokeDasharray="2 14"
            stroke={accent}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M0 160q24-6 48 0t48 0t48 0t48 0t48 0t48 0t32 0"
            fill="none"
            stroke="#e8fbff"
            strokeWidth="2.5"
            opacity=".6"
            className="sc-wave"
          />
        </>
      );
    case 'beach':
      return (
        <>
          <path d="M0 142q60-8 120 0t120 0t80 0v26H0Z" fill="#f3d38b" opacity=".85" />
          <path
            d="M0 144q40-5 80 0t80 0t80 0t80 0"
            fill="none"
            stroke="#fff"
            strokeWidth="2.5"
            opacity=".65"
          />
          <circle cx="68" cy="153" r="2" fill={accent} />
          <circle cx="250" cy="157" r="2" fill={accent} />
        </>
      );
    case 'stage':
      return (
        <>
          <rect x="0" y="142" width="320" height="26" fill="#7b4d34" />
          <path d="M0 142h320" stroke="#fff" strokeWidth="2" opacity=".25" />
          <path
            d="M40 144v24M120 144v24M200 144v24M280 144v24"
            stroke="#5e3926"
            strokeWidth="2"
            opacity=".6"
          />
          <circle cx="40" cy="151" r="6" fill={accent} opacity=".8" className="sc-pulse" />
          <circle cx="160" cy="151" r="6" fill="#ffd400" opacity=".8" className="sc-pulse" />
          <circle cx="280" cy="151" r="6" fill={accent} opacity=".8" className="sc-pulse" />
        </>
      );
    case 'shelf':
      return (
        <>
          <rect x="56" y="139" width="208" height="8" rx="3" fill="var(--sc-ground)" />
          <path
            d="M78 147v9M242 147v9"
            stroke="#001443"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity=".5"
          />
          <rect x="58" y="120" width="14" height="19" rx="2" fill={accent} opacity=".55" />
          <rect x="76" y="124" width="12" height="15" rx="2" fill="#fff" opacity=".75" />
        </>
      );
    case 'clinic':
      return (
        <>
          <g>
            <rect
              x="238"
              y="56"
              width="40"
              height="40"
              rx="8"
              fill="#fff"
              stroke="#001443"
              strokeWidth="2"
            />
            <path d="M258 64v24M246 76h24" stroke="#e8564a" strokeWidth="6" strokeLinecap="round" />
          </g>
        </>
      );
    case 'market':
      return (
        <>
          <rect x="48" y="139" width="224" height="12" rx="5" fill="var(--sc-ground)" />
          <rect x="56" y="151" width="208" height="17" fill={accent} opacity=".6" />
          <path
            d="M80 151v17M104 151v17M128 151v17M152 151v17M176 151v17M200 151v17M224 151v17M248 151v17"
            stroke="#fff"
            strokeWidth="6"
            opacity=".55"
          />
        </>
      );
  }
}

function ExtraArt({ extra, accent }: { extra: CoverExtra; accent: string }) {
  switch (extra) {
    case 'plant':
      return (
        <>
          <path d="M-10 0h20l-3-14h-14Z" fill={accent} stroke="#001443" strokeWidth="2" />
          <path
            d="M0-14q-16-6-14-24q14 4 14 20Q4-30 16-34q2 16-16 20Z"
            fill="#2f9a68"
            stroke="#001443"
            strokeWidth="2"
          />
        </>
      );
    case 'flower':
      return (
        <>
          <path
            d="M0 0v-26M0-12q-9-2-11-10M0-16q8-2 10-9"
            fill="none"
            stroke="#2f8a5c"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {[0, 72, 144, 216, 288].map((angle) => (
            <ellipse
              key={angle}
              cx="0"
              cy="-26"
              rx="4"
              ry="7"
              transform={`rotate(${angle} 0 -29)`}
              fill={accent}
              stroke="#001443"
              strokeWidth="1.5"
            />
          ))}
          <circle cx="0" cy="-29" r="4" fill="#ffd400" stroke="#001443" strokeWidth="1.5" />
        </>
      );
    case 'ball':
      return (
        <>
          <circle cx="0" cy="-13" r="13" fill={accent} stroke="#001443" strokeWidth="2.2" />
          <path d="M-11-13q11 5 22-2M-2-26q5 13-2 26" fill="none" stroke="#fff" strokeWidth="2.4" />
          <circle cx="-5" cy="-18" r="2.2" fill="#064ef5" />
        </>
      );
    case 'lamp':
      return (
        <>
          <ellipse cx="0" cy="0" rx="11" ry="3" fill="#001443" opacity=".2" />
          <path d="M0 0v-18" stroke="#001443" strokeWidth="2.5" strokeLinecap="round" />
          <path
            d="M-10-18h20l-5-14h-10Z"
            fill="#ffd76a"
            stroke="#001443"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </>
      );
    case 'letter':
      return (
        <>
          <rect
            x="-16"
            y="-22"
            width="32"
            height="22"
            rx="3"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2"
          />
          <path d="M-16-21l16 12l16-12" fill="none" stroke="#001443" strokeWidth="2" />
          <circle cx="0" cy="-9" r="3" fill={accent} />
        </>
      );
    case 'ticket':
      return (
        <>
          <rect
            x="-17"
            y="-19"
            width="34"
            height="19"
            rx="3"
            fill={accent}
            stroke="#001443"
            strokeWidth="2"
          />
          <path d="M7-19v19" stroke="#001443" strokeWidth="1.6" strokeDasharray="2 3" />
          <path d="M-10-12h10M-10-7h7" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'backpack':
      return (
        <>
          <rect
            x="-13"
            y="-26"
            width="26"
            height="26"
            rx="7"
            fill={accent}
            stroke="#001443"
            strokeWidth="2.2"
          />
          <path d="M-7-12h14v9h-14Z" fill="#fff" opacity=".75" stroke="#001443" strokeWidth="1.6" />
          <path d="M-9-26q0-7 9-7t9 7" fill="none" stroke="#001443" strokeWidth="2.4" />
        </>
      );
    case 'pill':
      return (
        <>
          <rect
            x="-10"
            y="-20"
            width="20"
            height="20"
            rx="4"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2"
          />
          <rect
            x="-7"
            y="-26"
            width="14"
            height="6"
            rx="2"
            fill={accent}
            stroke="#001443"
            strokeWidth="1.8"
          />
          <path d="M0-15v10M-5-10h10" stroke="#e8564a" strokeWidth="2.6" strokeLinecap="round" />
        </>
      );
    case 'glass':
      return (
        <>
          <path
            d="M-9-22h18l-3 22h-12Z"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M-8-10h16l-2 10h-12Z" fill={accent} opacity=".8" />
          <path d="M2-28l4 8" stroke="#001443" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'cross':
      return (
        <>
          <path d="M0 0v-24" stroke="#001443" strokeWidth="3" strokeLinecap="round" />
          <rect
            x="-12"
            y="-42"
            width="24"
            height="22"
            rx="4"
            fill="#fff"
            stroke="#001443"
            strokeWidth="2"
          />
          <path d="M0-38v14M-7-31h14" stroke={accent} strokeWidth="4" strokeLinecap="round" />
        </>
      );
    case 'bird':
      return (
        <>
          <path d="M-9 0v-10M2 0v-10" stroke="#001443" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="0" cy="-18" rx="11" ry="9" fill={accent} stroke="#001443" strokeWidth="2" />
          <circle cx="7" cy="-23" r="7" fill={accent} stroke="#001443" strokeWidth="2" />
          <path d="M13-23l6 3l-6 3Z" fill="#ffd400" stroke="#001443" strokeWidth="1.6" />
          <circle cx="9" cy="-24" r="1.5" fill="#001443" />
          <path
            d="M-8-18q-8-4-10 2q6 5 10 2Z"
            fill="#fff"
            opacity=".7"
            stroke="#001443"
            strokeWidth="1.6"
          />
        </>
      );
    case 'gift':
      return (
        <>
          <rect
            x="-13"
            y="-16"
            width="26"
            height="16"
            rx="2"
            fill={accent}
            stroke="#001443"
            strokeWidth="2"
          />
          <path d="M0-16v16M-13-16h26" stroke="#fff" strokeWidth="3" />
          <path
            d="M0-16q-9-10-13-4q-2 5 13 4ZM0-16q9-10 13-4q2 5-13 4Z"
            fill="#fff"
            stroke="#001443"
            strokeWidth="1.8"
          />
        </>
      );
    case 'star':
      return (
        <>
          <path
            d="M0-34l5 11 12 1l-9 8l3 12l-11-6l-11 6l3-12l-9-8l12-1Z"
            fill="#fff4a8"
            stroke="#001443"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      );
    case 'book':
      return (
        <>
          <rect
            x="-15"
            y="-14"
            width="30"
            height="12"
            rx="2"
            fill={accent}
            stroke="#001443"
            strokeWidth="2"
            transform="rotate(-6 0 -8)"
          />
          <path d="M-12-11h20" stroke="#fff" strokeWidth="2" transform="rotate(-6 0 -8)" />
        </>
      );
    case 'bread':
    case 'cup':
    case 'basket':
    case 'clock':
    case 'house':
      return null;
  }
}

const motifExtras = new Set<CoverExtra>(['bread', 'cup', 'basket', 'clock', 'house']);

const closedPlaces = new Set<CoverPlace>(['room', 'bedroom', 'clinic', 'shelf', 'counter', 'desk']);

/** Lugar fechado: parede, rodapé e piso, com a paisagem só pela janela. */
function Indoor({ scene }: { scene: CoverScene }) {
  const wall = scene.time === 'night' ? scene.sky[0] : scene.sky[1];
  return (
    <g className="sc-indoor">
      <rect className="sc-wall" width="320" height="168" fill={wall} />
      <rect width="320" height="10" fill="#000" opacity=".06" />
      <path d="M0 18h320" stroke="#fff" strokeWidth="1.5" opacity=".18" />
      <rect
        className="sc-baseboard"
        x="0"
        y="136"
        width="320"
        height="8"
        fill="var(--sc-hill-near)"
      />
      <path d="M0 136h320" stroke="#fff" strokeWidth="1.5" opacity=".32" />
      <rect className="sc-floor" x="0" y="144" width="320" height="24" fill="var(--sc-ground)" />
      <path
        d="M0 154h320M40 144l-10 24M120 144l-4 24M200 144l4 24M280 144l10 24"
        stroke="#fff"
        strokeWidth="1.2"
        opacity=".14"
        fill="none"
      />
      <g className="sc-window-frame">
        <svg
          className="sc-window"
          x="22"
          y="22"
          width="82"
          height="60"
          viewBox="0 0 82 60"
          preserveAspectRatio="xMidYMid slice"
        >
          <rect width="82" height="60" fill={scene.sky[0]} />
          {scene.time === 'night' ? (
            <>
              <path d="M56 12a10 10 0 1 0 8 16a8 8 0 0 1-8-16Z" fill="#fff4b8" />
              <circle cx="18" cy="14" r="1.4" fill="#fff" />
              <circle cx="32" cy="26" r="1.1" fill="#fff" />
              <circle cx="68" cy="12" r="1.2" fill="#fff" />
            </>
          ) : (
            <>
              <circle cx="58" cy="16" r="10" fill="#fff4a8" />
              <circle cx="58" cy="16" r="6" fill="#fffbe0" opacity=".7" />
              <path d="M10 20q4-8 12-5q4-6 12-1q7 0 7 6H10Z" fill="#fff" opacity=".5" />
            </>
          )}
          <path fill={scene.hillFar} d="M0 42Q22 26 42 38T82 32V60H0Z" />
          <path fill={scene.hillNear} d="M0 50Q26 40 50 48T82 44V60H0Z" />
        </svg>
        <rect
          x="18"
          y="18"
          width="90"
          height="68"
          rx="6"
          fill="none"
          stroke="#001443"
          strokeWidth="3"
        />
        <path d="M63 22v60M22 52h82" stroke="#001443" strokeWidth="2" opacity=".7" />
        <rect
          x="16"
          y="82"
          width="94"
          height="5"
          rx="2"
          fill="var(--sc-hill-near)"
          stroke="#001443"
          strokeWidth="1.5"
        />
      </g>
    </g>
  );
}

interface Props {
  storyId: string;
  index?: number;
}

export function StoryCover({ storyId, index = 0 }: Props) {
  const scene = coverSceneFor(storyId);
  const style = {
    '--sc-sky-a': scene.sky[0],
    '--sc-sky-b': scene.sky[1],
    '--sc-hill-far': scene.hillFar,
    '--sc-hill-near': scene.hillNear,
    '--sc-ground': scene.ground,
    '--sc-accent': scene.accent,
    '--sc-delay': `${-((index * 1.7) % 6)}s`,
  } as CSSProperties;
  const closed = closedPlaces.has(scene.place);
  const onTop = ['table', 'counter', 'desk', 'shelf', 'market'].includes(scene.place);
  const baseY =
    scene.place === 'bedroom'
      ? scene.extraSide === 'right'
        ? 116
        : 146
      : onTop
        ? 141
        : scene.place === 'stage'
          ? 143
          : 146;
  const extraX = scene.extraSide === 'left' ? 74 : 246;
  const usesMotif = motifExtras.has(scene.extra);
  const extraScale = usesMotif ? 0.42 : 0.82;
  const extraTransform = usesMotif
    ? `translate(${extraX} ${baseY}) scale(${extraScale}) translate(-160 -140)`
    : `translate(${extraX} ${baseY}) scale(${extraScale})`;
  return (
    <div className="st-cover" data-scene={scene.key} style={style} aria-hidden="true">
      <svg viewBox="0 0 320 168" preserveAspectRatio="xMidYMid slice" focusable="false">
        {closed ? (
          <Indoor scene={scene} />
        ) : (
          <>
            {scene.time === 'night' && (
              <g className="sc-stars" fill="#fff">
                <circle cx="44" cy="28" r="1.6" />
                <circle cx="92" cy="48" r="1.3" />
                <circle cx="206" cy="26" r="1.4" />
                <circle cx="276" cy="40" r="1.8" />
                <circle cx="146" cy="22" r="1.2" />
              </g>
            )}
            {scene.time !== 'night' && (
              <g className="sc-orbit">
                <circle cx="262" cy="42" r="22" fill="#fff4a8" opacity=".9" />
                <circle cx="262" cy="42" r="13" fill="#fffbe0" opacity=".65" />
              </g>
            )}
            <g className="sc-clouds" fill="#fff" opacity=".55">
              <path d="M36 50q8-18 27-12q9-14 27-3q16 1 16 15H36Z" />
              <path d="M172 40q7-14 22-9q8-11 22-2q13 1 13 11H172Z" />
            </g>
            <path
              className="sc-far"
              fill="var(--sc-hill-far)"
              d="M0 112Q72 76 140 102T260 88T320 104V168H0Z"
            />
            {scene.terrain === 'water' && <Water />}
            {scene.terrain === 'city' && <City />}
            <path
              className="sc-near"
              fill="var(--sc-hill-near)"
              d="M0 132Q86 106 168 128T320 120V168H0Z"
            />
            {scene.terrain === 'garden' && <GardenTrees />}
            {scene.terrain === 'hills' && (
              <g
                className="sc-hills"
                fill="none"
                stroke="var(--sc-hill-far)"
                strokeWidth="4"
                strokeLinecap="round"
                opacity=".6"
              >
                <path d="M28 144q22-12 44 0t44 0" />
                <path d="M204 146q22-12 44 0t44 0" />
              </g>
            )}
            <path
              className="sc-ground"
              fill="var(--sc-ground)"
              d="M0 148Q100 136 190 146T320 140V168H0Z"
            />
          </>
        )}
        <g className={`sc-place sc-place--${scene.place}`}>
          <PlaceShapes place={scene.place} accent={scene.accent} />
        </g>
        <g className="sc-motif">
          <Motif motif={scene.motif} accent={scene.accent} />
        </g>
        <g className="sc-extra" data-extra={scene.extra} transform={extraTransform}>
          <g className="sc-extra__inner">
            {usesMotif ? (
              <Motif motif={scene.extra as CoverMotif} accent={scene.accent} />
            ) : (
              <ExtraArt extra={scene.extra} accent={scene.accent} />
            )}
          </g>
        </g>
        {!closed && (
          <g className="sc-fore" fill="var(--sc-ground)">
            <path d="M-8 170Q8 140 34 132Q28 154 18 164Q36 150 56 152Q38 170 14 172Z" />
            <path d="M328 170Q312 140 286 132Q292 154 302 164Q284 150 264 152Q282 170 306 172Z" />
          </g>
        )}
      </svg>
    </div>
  );
}
