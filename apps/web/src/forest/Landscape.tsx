import type { Landmark, Scene } from './scenes.ts';

const road = 'M300 -10C300 76 197 108 238 187S408 274 354 340S164 423 238 479S300 548 300 610';

/** Árvore da trilha, com o tronco na base (y = 0) e a copa inteira para cima. */
export function Tree({
  x,
  y,
  s,
  palm,
  className,
}: {
  x: number;
  y: number;
  s: number;
  palm: boolean;
  className?: string;
}) {
  return (
    <g className={className} transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse rx="43" ry="12" fill="#073b55" opacity=".22" />
      <path d="M-9 0Q3-50-6-115H5Q15-36 8 0" fill="#885137" />
      {palm ? (
        <g transform="translate(0 -113)">
          {[-75, -34, 0, 46, 86].map((angle) => (
            <path
              key={angle}
              transform={`rotate(${angle})`}
              fill={angle < 0 ? '#087563' : '#2bbb79'}
              d="M0 4Q-20-48 13-66Q6-55 13-37L6-38L13-30Q14-9 0 4"
            />
          ))}
        </g>
      ) : (
        <g transform="translate(0 -65)">
          <path
            fill="#08695e"
            d="M0-84Q20-72 32-34L23-36Q44-16 46 6L34 4Q47 14 52 31Q0 61-52 31Q-50 16-31 5L-45 7Q-45-13-24-35L-33-33Q-26-66 0-84"
          />
          <path
            fill="#29af73"
            d="M0-84Q20-72 32-34Q4-20-33-33Q-26-66 0-84M-28-28Q-10-19 16-24Q-9 6-45 7Q-42-10-28-28"
          />
          <path fill="#93dc73" d="M0-84Q-7-75-9-60L-23-55Q-16-77 0-84" />
        </g>
      )}
    </g>
  );
}

const landmarks: Record<Landmark, React.ReactNode> = {
  grove: (
    <>
      <Tree x={0} y={0} s={0.84} palm={false} />
      <Tree x={33} y={12} s={0.48} palm={false} />
    </>
  ),
  market: (
    <>
      <path fill="#965031" d="M-32 0v-62h6V0M26 0v-62h6V0" />
      <path fill="#ffd28a" d="M-39-30H39V0H-39Z" />
      <path fill="#fff5cb" d="M-44-52L-31-77H31L44-52Z" />
      <path fill="#ef5942" d="M-12-77H12L14-52q-14 14-28 0Z" />
      {[-22, 0, 22].map((x) => (
        <circle key={x} cx={x} cy="-32" r="9" fill="#ff8034" />
      ))}
    </>
  ),
  house: (
    <>
      <path fill="#ffce72" d="M-35 0v-58h70V0" />
      <path fill="#ba4946" d="M-47-54L0-93L47-54Z" />
      <path fill="#145377" d="M-9 0v-32a9 9 0 0 1 18 0V0M-29-37h12v16h-12M17-37h12v16H17" />
      <circle cy="-64" r="8" fill="#ffedaa" />
    </>
  ),
  tower: (
    <>
      <path fill="#fff1cc" d="M-24 0L-14-92H14L24 0" />
      <path fill="#e65839" d="M-23-92L0-120L23-92M-18-56H18L20-38H-20" />
      <circle cy="-76" r="12" fill="#073658" />
      <path fill="none" stroke="#fff" strokeWidth="3" d="M0-86v10h8" />
    </>
  ),
  bloom: (
    <>
      {Array.from({ length: 11 }, (_, k) => (
        <path
          key={k}
          transform={`rotate(${k * 26 - 130} 0 -32)`}
          d="M0-30Q-23-57 0-94Q20-54 0-30"
          fill={k % 2 ? '#79bd83' : '#237969'}
        />
      ))}
      <circle cy="-36" r="16" fill="#ffcf45" />
    </>
  ),
  boat: (
    <>
      <path fill="#ff784a" d="M-46-16H46L30 0H-27Z" />
      <path fill="#fff4cc" d="M0-106L-40-22H0M6-86L40-22H6" />
    </>
  ),
};

function Far() {
  return (
    <>
      <circle cx="160" cy="150" r="56" fill="#fff7b0" opacity=".8" />
      <path
        fill="#107488"
        opacity=".45"
        d="M0 197L100 60L171 123L275 52L429 172L502 77L600 145V302H0Z"
      />
      <path fill="#267c74" d="M0 95Q155 218 340 152T600 110V320H0Z" />
    </>
  );
}

function Ground({ scene: { hue, water } }: { scene: Scene }) {
  return (
    <>
      <path fill={`hsl(${hue} 51% 65%)`} d="M0 128Q118 134 225 205T600 142V600H0Z" />
      <path
        fill={water ? '#20bad0' : '#0a8176'}
        opacity={water ? 1 : 0.32}
        d="M0 315Q90 220 313 314T600 253V600H0Z"
      />
      <path fill="#0f6754" opacity=".32" d="M0 430Q157 370 320 491T600 390V600H0Z" />
    </>
  );
}

/** Cópias espelhadas, só visíveis nas telas largas. */
function Mirrored({ children }: { children: React.ReactNode }) {
  return (
    <g className="ff-wide">
      <g transform="scale(-1 1)">{children}</g>
      <g transform="translate(1200 0) scale(-1 1)">{children}</g>
    </g>
  );
}

function Layer({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <svg
      className={className}
      viewBox="0 0 600 600"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/**
 * Cenário de um trecho. Fundo, chão, fauna e folhagem são SVGs separados: o que se move vira
 * uma camada própria no navegador e não repinta o resto.
 */
export function Landscape({ scene }: { scene: Scene }) {
  const palm = scene.palm ?? false;
  return (
    <>
      <Layer className="ff-land ff-far">
        <Mirrored>
          <Far />
        </Mirrored>
        <Far />
      </Layer>
      <Layer className="ff-land">
        <Mirrored>
          <Ground scene={scene} />
        </Mirrored>
        <Ground scene={scene} />
        {/* Árvores só depois de todo o chão: nenhuma encosta as fatia. */}
        <g className="ff-wide">
          {[-145, 755, -54, 661].map((x, k) => (
            <Tree key={x} x={x} y={420 + k * 55} s={2.35} palm={palm} />
          ))}
        </g>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
          <Tree
            key={k}
            x={k % 2 ? 558 : 33}
            y={203 + Math.floor(k / 2) * 128}
            s={0.9 + (k % 3) * 0.28}
            palm={palm}
          />
        ))}
        {/* Acima da pedra mais alta, onde não há lição nem filhote. */}
        <g className="ff-landmark" transform="translate(432 138) scale(0.84)">
          {landmarks[scene.landmark]}
        </g>
        <Tree x={96} y={372} s={0.85} palm={palm} />
        <Tree x={512} y={526} s={1.09} palm={palm} />
        <g className="ff-sprout">
          <Tree x={88} y={548} s={0.68} palm={palm} />
        </g>
        <g className="ff-sprout">
          <Tree x={508} y={368} s={0.59} palm={palm} />
        </g>
      </Layer>
      <svg className="ff-butterfly" viewBox="-36 -26 72 52" aria-hidden="true" focusable="false">
        <path fill="#f98037" d="M0 0Q-40-36-28-2Q-29 30 0 6Q31 27 28-4Q40-34 0 0" />
        <path stroke="#00204a" strokeWidth="4" d="M0-7v22" />
      </svg>
      <Layer className="ff-land ff-fore">
        {[28, 572, 62, 540].map((x, k) => (
          <path
            key={x}
            transform={`translate(${x} ${k < 2 ? 520 : 150}) scale(${x < 300 ? 1 : -1} 1)`}
            fill="#054f45"
            opacity=".75"
            d="M-40 40Q-30-30 10-44Q4-14-6 2Q22-20 48-14Q28 14 2 20Q28 18 40 34Q4 52-40 40Z"
          />
        ))}
      </Layer>
    </>
  );
}
/** Pinheiros que atravessam a divisa, sempre fora da coluna das lições. */
const seamTrees = [-430, -300, -190, -60, 30, 98, 506, 572, 660, 790, 900, 1030];

/**
 * Terreno em cima da divisa. O trecho de baixo desenha a mesma peça no topo e o de cima na base:
 * cada metade completa a outra, e a mata continua de um para o outro.
 */
export function Seam({ edge }: { edge: 'top' | 'bottom' }) {
  return (
    <svg
      className={`ff-seam ff-seam-${edge}`}
      viewBox="-660 -130 1920 260"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#17806a"
        opacity=".42"
        d="M-660-18Q-510-78-360-18T-60-18T240-18T540-18T840-18T1140-18T1440-18V22Q1290 82 1140 22T840 22T540 22T240 22T-60 22T-360 22T-660 22Z"
      />
      {seamTrees.map((x, k) => (
        <Tree key={x} x={x} y={36 + (k % 3) * 18} s={0.62 + (k % 4) * 0.12} palm={false} />
      ))}
    </svg>
  );
}

/**
 * Beija-flor da faixa de céu. Fica depois da estrada para voar à frente dela e segue um caminho
 * próprio, só com transform.
 */
export function Hummingbird() {
  return (
    <svg className="ff-bird" viewBox="-40 -34 90 56" aria-hidden="true" focusable="false">
      <g className="ff-bird__body">
        <path fill="#064260" d="M-35 19L-14 0Q-39-43-5-20L4-11Q16-27 21-12L45-9L21-7Q18 16-7 8Z" />
        <path className="ff-bird__wing" fill="#07f9cd" d="M-9 3L21-7Q12 17-9 3" />
        <circle cx="12" cy="-12" r="3" fill="#fff" />
      </g>
    </svg>
  );
}

/** Caminho do trecho. Começa e termina no meio, então os trechos se emendam. */
export function Road() {
  return (
    <svg
      className="ff-road"
      viewBox="0 0 600 600"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke">
        <path d={road} stroke="#935a39" strokeWidth="45" />
        <path d={road} stroke="#ffdb94" strokeWidth="38" />
        <path d={road} stroke="#c38959" strokeWidth="4" strokeDasharray="5 13" />
      </g>
    </svg>
  );
}
