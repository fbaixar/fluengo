// Entrada em Praticar: só existe quando o servidor diz que a chamada está ligada.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '../ui/Icon.tsx';
import { conversation } from './api.ts';

export function CallEntry() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let gone = false;
    void conversation.status().then((status) => {
      if (!gone) setEnabled(status.enabled);
    });
    return () => void (gone = true);
  }, []);
  if (!enabled) return null;
  return (
    <Link to="/conversa">
      <div className="badge">
        <Icon name="voz" />
      </div>
      <span>
        Conversar com o Flui <small>Teste</small>
        <p>Uma chamada de voz, com o assunto que você quiser.</p>
      </span>
      <Icon name="arrow" />
    </Link>
  );
}
