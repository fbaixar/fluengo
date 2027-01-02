// O XP do fim de uma atividade: o número vem do servidor, aqui só sobe na tela.
import { useEffect, useState } from 'react';
import { copy } from '../language/messages/lesson.ts';
import { reducedMotion } from './motion.ts';

/** O contador sobe com o quadro; o leitor de tela já recebe o total no rótulo. */
function useCount(total: number) {
  const still = reducedMotion() || typeof requestAnimationFrame !== 'function';
  const [value, setValue] = useState(still ? total : 0);
  useEffect(() => {
    if (still) return setValue(total);
    let frame = 0;
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now;
      const t = document.hidden || reducedMotion() ? 1 : Math.min(1, (now - start) / 720);
      const next = total * (1 - (1 - t) ** 2);
      setValue(Math.floor(next));
      if (next < total) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [total, still]);
  return value;
}

function Count({ total }: { total: number }) {
  const shown = useCount(total);
  return (
    <span className="tag" role="img" aria-label={copy().xpGanho(total)}>
      +{shown} XP
    </span>
  );
}

/** Nada aparece até o servidor responder; sem resposta, não se inventa número. */
export function XpTag({ xp }: { xp: Promise<number | undefined> | undefined }) {
  const [total, setTotal] = useState<number>();
  useEffect(() => {
    let current = true;
    void xp?.then((value) => current && setTotal(value));
    return () => {
      current = false;
    };
  }, [xp]);
  return total === undefined ? null : <Count total={total} />;
}
