import { copy } from '../language/messages/pages.ts';
// Apresentação, fiel ao protótipo: miniaula, saudações e folhas que acompanham o ponteiro.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Flui, type Pose } from '../ui/Flui.tsx';
import { Icon } from '../ui/Icon.tsx';
import { reducedMotion } from '../ui/motion.ts';
import { Page } from '../ui/Page.tsx';
import { playEffect } from '../ui/preferences.ts';
import { Title } from '../ui/Title.tsx';

/** As folhas se movem em sentidos opostos, uma vez por quadro. */
function useLeaves(paused: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    let frame = 0;
    const move = (x: number, y: number) => {
      if (paused || reducedMotion() || frame) return;
      frame = requestAnimationFrame(() => {
        ref.current?.style.setProperty('--dx', `${x}px`);
        ref.current?.style.setProperty('--dy', `${y}px`);
        frame = 0;
      });
    };
    const scroll = () => move(0, Math.min(28, window.scrollY * 0.12));
    const pointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) return;
      move((event.clientX / innerWidth - 0.5) * 24, (event.clientY / innerHeight - 0.5) * 20);
    };
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('pointermove', pointer);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('pointermove', pointer);
    };
  }, [paused]);
  return ref;
}

export function Home() {
  const [answer, setAnswer] = useState<boolean>();
  const [paused, setPaused] = useState(false);
  const scene = useLeaves(paused);
  const pose: Pose = answer === undefined ? 'acenando' : answer ? 'comemorando' : 'pensando';
  const reply = (ok: boolean) => {
    setAnswer(ok);
    playEffect(ok ? 'win' : 'soft');
  };
  const greetings = answer
    ? [
        ['Yes!', 'Yes!'],
        ['¡Sí!', '¡Sí!'],
      ]
    : [
        ['Hello!', 'Hi!'],
        ['¡Hola!', '¡Buenas!'],
      ];
  return (
    <Page nav={false}>
      <section ref={scene} className={`scene${paused ? ' still' : ''}`}>
        <button
          type="button"
          className="pause"
          aria-pressed={paused}
          onClick={() => setPaused(!paused)}
        >
          {copy().pausarAnimacoes}
        </button>
        <div className="copy">
          <span className="tag">{copy().gratuito}</span>
          <Title>{copy().umNovoIdiomaComecaComUm}</Title>
          <p>{copy().inglesEEspanholColombianoEmLicoes}</p>
          <div className="mini">
            <strong aria-live="polite">
              {answer === undefined
                ? copy().comoDarUmOiEmIngles
                : answer
                  ? copy().issoHelloEUmOi
                  : copy().byeETchauTenteDizerOi}
            </strong>
            <div className="row">
              <button type="button" className="quick" lang="en" onClick={() => reply(true)}>
                Hello!
              </button>
              <button type="button" className="quick" lang="en" onClick={() => reply(false)}>
                Bye!
              </button>
            </div>
          </div>
          <Link className="btn primary" to="/idiomas">
            {copy().comecarSemConta} <Icon name="arrow" />
          </Link>
        </div>
        <div className="art">
          <Flui key={pose} pose={pose} />
          {greetings.map(([first, second], index) => (
            <b key={index} lang={index ? 'es-CO' : 'en'}>
              <span>{first}</span>
              <span>{second}</span>
            </b>
          ))}
        </div>
      </section>
      <div className="list">
        <Link to="/idiomas">
          <div className="badge">
            <Icon name="voz" />
          </div>
          <span>
            {copy().oucaEConverse}
            <p>{copy().daPrimeiraPalavraAoDialogo}</p>
          </span>
          <Icon name="arrow" />
        </Link>
      </div>
    </Page>
  );
}
