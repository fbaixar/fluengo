import { uiLocale } from '../language/locale.ts';
import type { FluiStage, ShopCategory } from '@fluengo/contracts';
import { shopCatalogFor } from '@fluengo/learning';
import type { ReactNode } from 'react';
import './flui.css';
import { itemArtById } from './itemArt.tsx';
import { stageIndex } from './labels.ts';

export interface CompanionProps {
  stage: FluiStage;
  /** Itens em uso, por categoria. O valor é sempre o ID do catálogo. */
  wearing?: Partial<Record<ShopCategory, string>>;
  /** Comida apresentada no chão do ninho, pelo ID do catálogo. */
  food?: string | null;
  className?: string;
}

const catalogItem = (id: string) => shopCatalogFor(uiLocale()).find((item) => item.id === id);

/** Encaixes do SVG de 230 × 206, iguais aos do protótipo aprovado. */
const anchors: Record<ShopCategory, readonly [number, number]> = {
  chapeu: [0, 52],
  oculos: [0, 88],
  pescoco: [0, 132],
  asas: [0, 119],
  comida: [-78, 164],
  ninho: [79, 163],
};

/**
 * Ovo, Filhote, Jovem, Adulto e Guardião da Floresta no mesmo desenho do protótipo.
 * O Flui adulto oficial das lições continua sendo a arte WebP da marca, sem alteração.
 */
export function Companion({ stage, wearing = {}, food = null, className }: CompanionProps) {
  const age = stageIndex(stage);
  const h = [0, 25, 35, 43, 44][age] ?? 0;

  const placed: Partial<Record<ShopCategory, string>> = {};
  for (const itemId of Object.values(wearing)) {
    if (!itemId) continue;
    const item = catalogItem(itemId);
    if (item) placed[item.category] = itemId;
  }
  if (food) {
    const item = catalogItem(food);
    if (item?.category === 'comida') placed.comida = food;
  }

  const layer = (category: ShopCategory): ReactNode => {
    const itemId = placed[category];
    if (!itemId) return null;
    const art = itemArtById[itemId];
    if (!art) return null;
    const [x, y] = anchors[category];
    return (
      <g
        key={category}
        data-slot={category}
        data-item={itemId}
        transform={`translate(${x} ${y}) scale(${x ? 0.82 : 1})`}
      >
        {art}
      </g>
    );
  };

  const crown =
    age > 1 ? (
      <path
        fill="#06dccc"
        d={`M-25 68Q-18 ${51 - age * 9} ${age * 13} ${52 - age * 10}Q35 40 10 53L40 37Q29 63 0 65`}
      />
    ) : (
      <path fill="#0acabb" d="M-9 55Q-24 26 11 39L4 46L23 42L12 56" />
    );

  const plumage =
    age === 4
      ? [-1, 1].map((d) => (
          <g key={d} transform={`scale(${d} 1)`}>
            <path fill="#064ef5" d="M15 140Q99 111 102 50Q111 132 82 138L98 127Q95 172 20 166Z" />
            <path fill="#0cf3cf" d="M48 141Q80 124 98 87Q96 131 48 141" />
            <path fill="#ffd400" d="M70 33L75 46L85 51L75 54L70 66L66 54L55 51L66 46Z" />
          </g>
        ))
      : null;

  return (
    <svg
      className={className ? `flui-companion ${className}` : 'flui-companion'}
      viewBox="-115 0 230 206"
      aria-hidden="true"
      focusable="false"
      data-stage={stage}
    >
      <ellipse cy="185" rx="90" ry="15" fill="#001443" opacity=".18" />
      {age === 0 ? (
        <>
          <path
            fill="#ffe5a0"
            stroke="#8c4c32"
            strokeWidth="4"
            d="M0 30C-47 30 -105 186 0 186S47 30 0 30"
          />
          <path fill="#fff5d9" d="M-35 154Q-74 115 -15 45Q28 11 45 112Q33 189 -35 154" />
          <g fill="#0cbcaf">
            <circle cx="-18" cy="89" r="16" />
            <circle cx="26" cy="116" r="11" />
            <circle cx="-23" cy="151" r="9" />
          </g>
        </>
      ) : (
        <>
          {plumage}
          {age === 3 && (
            <>
              <path d="M-19 132L-58 183L-28 171L-30 192L15 145Z" fill="#053bb7" />
              <path d="M-19 158L-25 182L5 150Z" fill="#0cf3cf" />
            </>
          )}
          <g fill="#ffa12d">
            <ellipse cx="-19" cy="166" rx="16" ry="9" />
            <ellipse cx="19" cy="166" rx="16" ry="9" />
          </g>
          <g transform={`translate(0 ${43 - h})`}>
            <ellipse cy={129 - h / 2} rx={42 + age} ry={1.5 * h - 5} fill="#053bb7" />
            <ellipse cy={143 - h / 2} rx="28" ry={1.5 * h - 22} fill="#2785ff" />
            {[-1, 1].map((d) => (
              <g key={d} transform={`scale(${d} 1)`}>
                <path
                  fill="#075bf9"
                  d={`M30 93Q${66 + age * 6} 88 ${50 + age * 5} ${108 + h}Q30 148 30 93`}
                />
              </g>
            ))}
            {layer('asas')}
            {crown}
            <path fill="#064ef5" d="M0 45C-79 42 -74 126 -40 128Q0 143 40 128C74 126 79 42 0 45" />
            {[-1, 1].map((d) => (
              <g key={d} transform={`scale(${d} 1)`}>
                <ellipse cx="25" cy="90" rx="26" ry="31" fill="#effcff" />
                <ellipse cx="22" cy="88" rx="13" ry="18" fill="#001443" />
                <circle cx="18" cy="81" r="5" fill="white" />
                <ellipse cx="43" cy="109" rx="9" ry="4" fill="#ffaf94" />
              </g>
            ))}
            <path fill="#ef7a19" d="M-17 110Q0 145 17 110Z" />
            <path fill="#ffd400" d="M-18 112Q-14 84 10 99Q24 107 9 124Q6 110 -18 112" />
            {layer('chapeu')}
            {layer('oculos')}
            {layer('pescoco')}
          </g>
          {layer('ninho')}
          {layer('comida')}
        </>
      )}
    </svg>
  );
}
