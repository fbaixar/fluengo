// Entrada em Praticar: só existe quando o servidor diz que a chamada está ligada.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { copy } from '../language/messages/call.ts';
import { Icon } from '../ui/Icon.tsx';
import { conversation } from './api.ts';

/** Destino e textos da entrada, para quem a desenhar de outro jeito (como um ponto de mapa). */
export const callLink = {
  to: '/conversa',
  get title() {
    return copy().entradaTitulo;
  },
  get description() {
    return copy().entradaDescricao;
  },
};

export function useCallEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let gone = false;
    void conversation.status().then((status) => {
      if (!gone) setEnabled(status.enabled);
    });
    return () => void (gone = true);
  }, []);
  return enabled;
}

export function CallEntry() {
  if (!useCallEnabled()) return null;
  return (
    <Link to={callLink.to}>
      <div className="badge">
        <Icon name="voz" />
      </div>
      <span>
        {callLink.title} <small>{copy().teste}</small>
        <p>{callLink.description}</p>
      </span>
      <Icon name="arrow" />
    </Link>
  );
}
