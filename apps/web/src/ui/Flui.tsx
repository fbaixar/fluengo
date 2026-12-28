import { copy } from '../language/messages/ui.ts';
import { useEffect, useState } from 'react';
import acenando from '../assets/flui-acenando.webp';
import comemorando from '../assets/flui-comemorando.webp';
import lendo from '../assets/flui-lendo.webp';
import pensando from '../assets/flui-pensando.webp';
import { gesture } from './motion.ts';

const poses = { acenando, comemorando, lendo, pensando };
export type Pose = keyof typeof poses;

interface Props {
  pose: Pose;
  greeting?: string;
  /** Imagem já embutida, para a tela que não pode depender da rede. */
  src?: string;
}

export function Flui({ pose, greeting = copy().oi, src = poses[pose] }: Props) {
  const [hello, setHello] = useState(false);
  useEffect(() => {
    if (!hello) return;
    const timer = setTimeout(() => setHello(false), 1100);
    return () => clearTimeout(timer);
  }, [hello]);
  const sprite = <img alt="" src={src} />;
  return (
    <button
      type="button"
      className={`flui ${pose}`}
      aria-label={copy().interagirComOFlui}
      onClick={(event) => {
        setHello(true);
        if (event.currentTarget.closest('.still')) return;
        gesture(
          event.currentTarget,
          [
            { transform: 'none' },
            { transform: 'translateY(-9%) rotate(-7deg)' },
            { transform: 'rotate(5deg)' },
            { transform: 'none' },
          ],
          420,
        );
      }}
    >
      <span className="sprite">
        {sprite}
        {pose === 'acenando' && (
          <>
            <span className="wing">{sprite}</span>
            <span className="blink" />
          </>
        )}
      </span>
      {hello && <span className="hello">{greeting}</span>}
    </button>
  );
}
