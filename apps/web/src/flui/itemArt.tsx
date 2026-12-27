import { Fragment, type ReactNode } from 'react';

const path = (fill: string, d: string) => <path fill={fill} d={d} />;
const dot = (x: number, y: number, r: number, color: string) => (
  <circle cx={x} cy={y} r={r} fill={color} />
);
const both = (shape: ReactNode) => (
  <>
    {shape}
    <g transform="scale(-1 1)">{shape}</g>
  </>
);

const wood = '#824330';
const sun = '#ffbf36';
const red = '#d53445';
const ink = '#001443';
const fruit = path('#097751', 'M0 -12Q-9 -44 26 -35Q27 -10 0 -12');

const glasses = (stroke: string, rx: number, opacity: number) =>
  both(
    <>
      <rect
        x="2"
        y="-21"
        width="46"
        height="43"
        rx={rx}
        stroke={stroke}
        strokeWidth="4"
        fill="#269df1"
        fillOpacity={opacity}
      />
      {path(stroke, 'M0 -4H5V1H0ZM48 -6H59V0H48Z')}
    </>,
  );

const feather = (color: string) =>
  both(
    <>
      {path(color, 'M43 -20Q72 -22 58 23L53 6L46 21Q34 3 43 -20')}
      {path('#fff5a8', 'M43 -13L54 4L46 -2Z')}
    </>,
  );

/** Cada arte é associada ao ID do item do catálogo, nunca à posição no array. */
export const itemArtById: Readonly<Record<string, ReactNode>> = {
  mirtilos: (
    <>
      {fruit}
      {dot(0, -8, 17, '#5362ed')}
      {both(
        <>
          {dot(15, 10, 15, '#323fb7')}
          {dot(18, 5, 4, '#afceff')}
        </>,
      )}
    </>
  ),
  lulo: (
    <>
      {fruit}
      {dot(0, 4, 26, '#f57a18')}
      {dot(-9, -6, 6, '#ffda70')}
    </>
  ),
  'panqueca-aveia': (
    <>
      {[-1, 0, 1].map((i) => (
        <ellipse
          key={i}
          cy={-12 * i}
          rx="38"
          ry="14"
          stroke="#994622"
          strokeWidth="4"
          fill="#ffa844"
        />
      ))}
      {path('#fff99c', 'M-12 -14L2 -21L17 -15L3 -8Z')}
    </>
  ),
  'arepa-queijo': (
    <>
      {path('#c37026', 'M-36 0A36 29 0 1 1 36 0Q0 40 -36 0')}
      {path('#fff4ad', 'M-36 0Q0 -12 36 0L28 15L15 10L0 20L-30 11')}
      {path(sun, 'M-36 0Q0 8 36 0Q0 -46 -36 0')}
    </>
  ),
  'bone-caminhada': (
    <>
      {path(red, 'M-52 5Q-39 -57 12 -34Q45 -27 49 5Z')}
      {path(sun, 'M-48 1Q26 -3 73 9Q56 22 -48 9Z')}
      {dot(-3, -16, 9, 'white')}
    </>
  ),
  'gorro-la': (
    <>
      {path('#96349c', 'M-49 0Q-38 -45 0 -41Q44 -39 49 0')}
      {dot(0, -39, 12, '#ffe8ff')}
      {path('#ee7fba', 'M-54 -6H54V10H-54Z')}
    </>
  ),
  'chapeu-explorador': (
    <>
      {path(wood, 'M-42 0L-30 -38H29L43 0')}
      {path(sun, 'M-42 0H42L39 -13H-39Z')}
      <ellipse rx="69" ry="9" fill="#e6a045" />
    </>
  ),
  'coroa-orquideas': (
    <>
      {[-40, -20, 0, 20, 40].map((x) => (
        <Fragment key={x}>
          {dot(x, Math.abs(x) * 0.23, 14, '#b836a8')}
          {dot(x, Math.abs(x) * 0.23 - 7, 9, '#ffabe0')}
          {dot(x, Math.abs(x) * 0.23, 5, sun)}
        </Fragment>
      ))}
    </>
  ),
  'oculos-leitura': glasses('#873239', 9, 0.03),
  'oculos-redondos': glasses('#b22664', 21, 0.03),
  'oculos-sol': glasses('#15244d', 14, 0.27),
  'oculos-aviador': glasses('#945820', 19, 0.03),
  'cachecol-listrado': (
    <>
      {path(red, 'M16 0H34L48 31L26 35Z')}
      {path('#e74134', 'M-44 -6Q0 4 44 -6V9Q0 19 -44 9Z')}
      {both(path(sun, 'M14 -2H24L19 13H10Z'))}
    </>
  ),
  'gravata-borboleta': (
    <>
      {both(path(red, 'M0 0L27 -12Q36 3 29 15Z'))}
      {dot(0, 1, 9, sun)}
    </>
  ),
  'lenco-viagem': (
    <>
      {path('#09dfc0', 'M-42 -6Q0 4 42 -6L0 30Z')}
      {dot(0, 10, 5, ink)}
    </>
  ),
  'colar-sementes': (
    <>
      {Array.from({ length: 11 }, (_, j) => (
        <Fragment key={j}>
          {dot(j * 8 - 40, 13 - (j - 5) ** 2 * 0.65, 5, j % 2 ? red : sun)}
        </Fragment>
      ))}
    </>
  ),
  'penas-turquesa': feather('#11ebd0'),
  'penas-ipe': feather('#ffe351'),
  'penas-colibri': feather('#ae63ff'),
  'penas-outono': feather('#f06723'),
  'lanterna-ninho': (
    <>
      {path(wood, 'M-24 -20L0 -40L24 -20L17 23H-17Z')}
      {path(sun, 'M-14 -16H14L10 16H-10Z')}
      {dot(0, 6, 7, 'white')}
    </>
  ),
  'estante-livros': (
    <>
      {path(wood, 'M-30 -24H30V28H-30Z')}
      {['#ffc32d', '#49cfc0', '#fa7474', '#9ed9ff'].map((color, i) => (
        <Fragment key={color}>{path(color, `M${-24 + 12 * i} 18v-34h9v34Z`)}</Fragment>
      ))}
    </>
  ),
  'rede-descanso': (
    <>
      {both(path(wood, 'M30 -32H36V24H30Z'))}
      {path('#ea464d', 'M-36 -27Q0 12 36 -27Q0 59 -36 -27')}
    </>
  ),
  'placa-trilha': (
    <>
      {path(wood, 'M-5 -20H5V26H-5Z')}
      {path('#cb7430', 'M-30 -27H18L35 -10L18 7H-30Z')}
      {path('white', 'M-16 -13H5V-21L18 -10L5 1V-7H-16Z')}
    </>
  ),
};

export const hasItemArt = (itemId: string) => Object.hasOwn(itemArtById, itemId);

/** Ícone do item na prateleira da loja. */
export function ItemArt({ itemId }: { itemId: string }) {
  return (
    <svg className="flui-item-art" viewBox="-74 -54 148 102" aria-hidden="true" focusable="false">
      {itemArtById[itemId]}
    </svg>
  );
}
