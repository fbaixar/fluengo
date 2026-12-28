import { copy } from '../language/messages/ui.ts';
// O que ainda não chegou à conta, dito sem alarde e sem prometer o que não aconteceu.
import { Link } from 'react-router';
import { useSession } from '../data/session.tsx';
import { useSyncState } from '../data/useSync.ts';
import type { SyncState } from '../sync/index.ts';
import { useOnline } from './useOnline.ts';

function message({ status, pending, failure }: SyncState, online: boolean) {
  if (failure === 'account-changed' || failure === 'auth')
    return copy().aContaDesteNavegadorMudouOu(pending);
  if (!online) return copy().semConexaoFaltaEnviarGuardadoNeste(pending);
  if (status === 'failed') return copy().naoDeuParaEnviarAgoraFalta(pending);
  if (status === 'sending') return copy().enviando(pending);
  return copy().esperandoEnvio(pending);
}

export function SyncNotice({ done }: { done?: string }) {
  const { source, sync } = useSession();
  const state = useSyncState();
  const online = useOnline();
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
      {!saved && <p>{copy().oAparelhoNaoDeixouGuardarO}</p>}
      {rejected > 0 && (
        <p>{source.signedIn ? copy().contaRecusou(rejected) : copy().servidorRecusou(rejected)}</p>
      )}
      {session ? (
        <Link className="link" to="/entrar">
          {copy().entrarDeNovo}
        </Link>
      ) : (
        state.status === 'failed' &&
        failure !== 'rate-limit' && (
          <button type="button" className="link" onClick={() => void sync.flush()}>
            {copy().tentarEnviarDeNovo}
          </button>
        )
      )}
    </div>
  );
}
