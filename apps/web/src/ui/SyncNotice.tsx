// O que ainda não chegou à conta, dito sem alarde e sem prometer o que não aconteceu.
import { Link } from 'react-router';
import { useSession } from '../data/session.tsx';
import { useSyncState } from '../data/useSync.ts';
import type { SyncState } from '../sync/index.ts';
import { useOnline } from './useOnline.ts';

const count = (n: number) => (n === 1 ? '1 registro' : `${n} registros`);

function message({ status, pending, failure }: SyncState, online: boolean) {
  if (failure === 'account-changed' || failure === 'auth')
    return `A conta deste navegador mudou ou a sessão terminou. Falta enviar ${count(pending)}, guardado neste aparelho.`;
  if (!online) return `Sem conexão. Falta enviar ${count(pending)}, guardado neste aparelho.`;
  if (status === 'failed') return `Não deu para enviar agora. Falta enviar ${count(pending)}.`;
  if (status === 'sending') return `Enviando ${count(pending)}…`;
  return `${count(pending)} esperando envio.`;
}

export function SyncNotice({ done }: { done?: string }) {
  const { source, sync } = useSession();
  const state = useSyncState();
  const online = useOnline();
  if (!source.signedIn) return null;
  const { pending, rejected, saved, failure } = state;
  const session = failure === 'account-changed' || failure === 'auth';
  if (!pending && !rejected && saved)
    return done ? (
      <p className="note sync" role="status">
        {done}
      </p>
    ) : null;
  return (
    <div className="note sync" role="status">
      {pending > 0 && <p>{message(state, online)}</p>}
      {!saved && (
        <p>O aparelho não deixou guardar: o que falta enviar se perde se você fechar a página.</p>
      )}
      {rejected > 0 && <p>A conta recusou {count(rejected)}.</p>}
      {session ? (
        <Link className="link" to="/entrar">
          Entrar de novo
        </Link>
      ) : (
        state.status === 'failed' &&
        failure !== 'rate-limit' && (
          <button type="button" className="link" onClick={() => void sync.flush()}>
            Tentar enviar de novo
          </button>
        )
      )}
    </div>
  );
}
