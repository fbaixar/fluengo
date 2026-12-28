// Capas das histórias: um punhado de peças em SVG/CSS combinadas de um jeito próprio para cada
// história. As camadas só se mexem de leve, com transform e opacity, e param fora da tela.
import type { CSSProperties } from 'react';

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
  | 'bed';

export interface CoverScene {
  key: string;
  sky: readonly [string, string];
  hillFar: string;
  hillNear: string;
  ground: string;
  accent: string;
  motif: CoverMotif;
  time: 'day' | 'dusk' | 'night';
  terrain: 'hills' | 'water' | 'city' | 'garden';
}

const scenes: Record<string, CoverScene> = {
  'a-cat-with-three-names': {
    key: 'gato-no-jardim',
    sky: ['#ffe3a8', '#fff3d6'],
    hillFar: '#93d9a1',
    hillNear: '#4fb87a',
    ground: '#1f8a63',
    accent: '#ff8c42',
    motif: 'cat',
    time: 'day',
    terrain: 'garden',
  },
  'across-from-the-pharmacy': {
    key: 'farmacia-da-esquina',
    sky: ['#bde7ff', '#e9f6ff'],
    hillFar: '#8fcbe8',
    hillNear: '#4f9fbf',
    ground: '#2f7f9d',
    accent: '#e8564a',
    motif: 'house',
    time: 'day',
    terrain: 'city',
  },
  'good-night-samira': {
    key: 'noite-da-samira',
    sky: ['#142b5c', '#3a5b94'],
    hillFar: '#243f70',
    hillNear: '#1b3059',
    ground: '#132445',
    accent: '#ffd76a',
    motif: 'moon',
    time: 'night',
    terrain: 'city',
  },
  'i-can-swim-very-well': {
    key: 'lagoa-de-nado',
    sky: ['#9ee8ff', '#e3fbff'],
    hillFar: '#58c7d6',
    hillNear: '#1a9fb5',
    ground: '#0c7d9c',
    accent: '#ffd400',
    motif: 'swim',
    time: 'day',
    terrain: 'water',
  },
  'just-a-coffee': {
    key: 'cafe-da-manha',
    sky: ['#ffd9a8', '#fff0d9'],
    hillFar: '#e8a36d',
    hillNear: '#bc6d42',
    ground: '#7f4a33',
    accent: '#ffd400',
    motif: 'cup',
    time: 'day',
    terrain: 'city',
  },
  'rice-beans-and-tea': {
    key: 'mesa-de-arroz',
    sky: ['#ffe6b8', '#fff6e4'],
    hillFar: '#e7b777',
    hillNear: '#c68b4b',
    ground: '#8c5a35',
    accent: '#e35b3b',
    motif: 'bowl',
    time: 'day',
    terrain: 'garden',
  },
  'the-elevator': {
    key: 'corredor-do-elevador',
    sky: ['#bfdef5', '#eef8ff'],
    hillFar: '#7eb1d0',
    hillNear: '#4f83a8',
    ground: '#355f80',
    accent: '#ffcf45',
    motif: 'lift',
    time: 'day',
    terrain: 'city',
  },
  'the-perfect-jacket': {
    key: 'vitrine-da-jaqueta',
    sky: ['#f8cfe0', '#fff0f6'],
    hillFar: '#d9a1be',
    hillNear: '#ad7196',
    ground: '#7f4f73',
    accent: '#064ef5',
    motif: 'jacket',
    time: 'day',
    terrain: 'city',
  },
  'twelve-candles-please': {
    key: 'festa-das-velas',
    sky: ['#c9c4ff', '#f0edff'],
    hillFar: '#9d94e8',
    hillNear: '#6c61c9',
    ground: '#443a9a',
    accent: '#ffd400',
    motif: 'cake',
    time: 'dusk',
    terrain: 'garden',
  },
  'where-is-my-key': {
    key: 'porta-e-chave',
    sky: ['#c7f0da', '#e9fff3'],
    hillFar: '#7bcf9d',
    hillNear: '#499f77',
    ground: '#2c725f',
    accent: '#ffd400',
    motif: 'key',
    time: 'day',
    terrain: 'garden',
  },
  'el-archivo': {
    key: 'arquivo-de-pastas',
    sky: ['#ffe1b5', '#fff4e0'],
    hillFar: '#e6b07e',
    hillNear: '#ba7d52',
    ground: '#7b5138',
    accent: '#064ef5',
    motif: 'folder',
    time: 'day',
    terrain: 'city',
  },
  'el-turno': {
    key: 'sala-de-espera',
    sky: ['#b8ecf0', '#e8fbff'],
    hillFar: '#77c9ce',
    hillNear: '#419ba5',
    ground: '#2a707c',
    accent: '#ffd400',
    motif: 'clock',
    time: 'day',
    terrain: 'city',
  },
  'hola-sol': {
    key: 'encontro-com-o-sol',
    sky: ['#ffe08a', '#fff5cf'],
    hillFar: '#f2b95e',
    hillNear: '#d98a3e',
    ground: '#99602d',
    accent: '#ff784a',
    motif: 'sun',
    time: 'day',
    terrain: 'garden',
  },
  'la-foto': {
    key: 'foto-no-parque',
    sky: ['#c2e4ff', '#eef9ff'],
    hillFar: '#84bfe0',
    hillNear: '#548fae',
    ground: '#386b84',
    accent: '#ffcf45',
    motif: 'camera',
    time: 'day',
    terrain: 'garden',
  },
  'la-lista': {
    key: 'feira-da-lista',
    sky: ['#ffe5a3', '#fff6d9'],
    hillFar: '#e5c06f',
    hillNear: '#bb8f45',
    ground: '#7e5d30',
    accent: '#4f9a4a',
    motif: 'basket',
    time: 'day',
    terrain: 'garden',
  },
  'la-panaderia': {
    key: 'forno-da-padaria',
    sky: ['#ffd6aa', '#fff0dd'],
    hillFar: '#e4a36d',
    hillNear: '#b97040',
    ground: '#7c452a',
    accent: '#ffd400',
    motif: 'bread',
    time: 'day',
    terrain: 'city',
  },
  'para-llevar': {
    key: 'janela-para-llevar',
    sky: ['#cdeeff', '#f0fbff'],
    hillFar: '#8ac7db',
    hillNear: '#4d9bb8',
    ground: '#2f7089',
    accent: '#ff8c42',
    motif: 'cup',
    time: 'dusk',
    terrain: 'water',
  },
  'primera-fila': {
    key: 'primeira-fila-do-teatro',
    sky: ['#e2c6ff', '#f7edff'],
    hillFar: '#b996e0',
    hillNear: '#8964b7',
    ground: '#5b3d82',
    accent: '#ffd400',
    motif: 'curtain',
    time: 'dusk',
    terrain: 'city',
  },
  'un-tinto-por-favor': {
    key: 'cafezal-de-tinto',
    sky: ['#c7efcf', '#effbe9'],
    hillFar: '#73c489',
    hillNear: '#3f9460',
    ground: '#246b4c',
    accent: '#c98a4b',
    motif: 'cup',
    time: 'day',
    terrain: 'hills',
  },
  'una-cama-libre': {
    key: 'quarto-aconchegante',
    sky: ['#152a58', '#36528c'],
    hillFar: '#233e6f',
    hillNear: '#1a2f56',
    ground: '#11223f',
    accent: '#ffd76a',
    motif: 'bed',
    time: 'night',
    terrain: 'city',
  },
};

const fallbackMotifs: CoverMotif[] = [
  'cup',
  'cat',
  'house',
  'moon',
  'swim',
  'bowl',
  'lift',
  'jacket',
  'cake',
  'key',
  'folder',
  'clock',
  'sun',
  'camera',
  'basket',
  'bread',
  'curtain',
  'bed',
];

const fallbackPalettes: Omit<CoverScene, 'key' | 'motif'>[] = [
  {
    sky: ['#d8fbf1', '#eefef9'],
    hillFar: '#7fd9b5',
    hillNear: '#3aae86',
    ground: '#1e7d61',
    accent: '#ffd400',
    time: 'day',
    terrain: 'garden',
  },
  {
    sky: ['#ffe3c4', '#fff5e9'],
    hillFar: '#e8b083',
    hillNear: '#bd7b50',
    ground: '#804f36',
    accent: '#064ef5',
    time: 'dusk',
    terrain: 'hills',
  },
  {
    sky: ['#152c5e', '#3e5d97'],
    hillFar: '#243f70',
    hillNear: '#1a2f56',
    ground: '#10203f',
    accent: '#ffd76a',
    time: 'night',
    terrain: 'water',
  },
];

/** Cena da capa pelo id da história; história nova recebe uma combinação estável. */
export function coverSceneFor(storyId: string): CoverScene {
  const slug = storyId.replace(/^.+?-story-/, '');
  const known = scenes[slug];
  if (known) return known;
  let hash = 0;
  for (const char of storyId) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  const palette = fallbackPalettes[hash % fallbackPalettes.length]!;
  return {
    ...palette,
    key: `cena-${hash.toString(36)}`,
    motif: fallbackMotifs[(hash >>> 3) % fallbackMotifs.length]!,
  };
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
  }
}

function Trees() {
  return (
    <g className="sc-trees">
      <g transform="translate(34 144) scale(.55)">
        <path d="M-8 0Q2-52-6-112H5Q14-40 8 0" fill="#6b422e" />
        <path
          d="M0-108Q26-86 36-38L24-40Q50-16 50 10Q2 54-50 10Q-46-16-24-40L-36-38Q-26-86 0-108Z"
          fill="var(--sc-tree-1)"
        />
        <path d="M0-108Q22-88 29-44Q4-24-33-38Q-24-82 0-108Z" fill="var(--sc-tree-2)" />
      </g>
      <g transform="translate(288 146) scale(.62)">
        <path d="M-8 0Q2-52-6-112H5Q14-40 8 0" fill="#6b422e" />
        <path
          d="M0-108Q26-86 36-38L24-40Q50-16 50 10Q2 54-50 10Q-46-16-24-40L-36-38Q-26-86 0-108Z"
          fill="var(--sc-tree-1)"
        />
        <path d="M0-108Q22-88 29-44Q4-24-33-38Q-24-82 0-108Z" fill="var(--sc-tree-2)" />
      </g>
    </g>
  );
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
    '--sc-tree-1': scene.hillNear,
    '--sc-tree-2': scene.hillFar,
    '--sc-delay': `${-((index * 1.7) % 6)}s`,
  } as CSSProperties;
  return (
    <div className="st-cover" data-scene={scene.key} style={style} aria-hidden="true">
      <svg viewBox="0 0 320 168" preserveAspectRatio="xMidYMid slice" focusable="false">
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
        {scene.terrain === 'garden' && <Trees />}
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
        <g className="sc-motif">
          <Motif motif={scene.motif} accent={scene.accent} />
        </g>
        <g className="sc-fore" fill="var(--sc-ground)">
          <path d="M-8 170Q8 140 34 132Q28 154 18 164Q36 150 56 152Q38 170 14 172Z" />
          <path d="M328 170Q312 140 286 132Q292 154 302 164Q284 150 264 152Q282 170 306 172Z" />
        </g>
      </svg>
    </div>
  );
}
