import { useRef, useState } from 'react';
import { accountErrorMessage, failureFrom } from './errors.ts';
import { FormAlert, SecondaryButton, useFocusManager, useUniqueId } from './shared.tsx';
import './Account.css';

export interface SessionActionsProps {
  onLogout: () => Promise<void>;
  onLogoutAll: () => Promise<void>;
  onSignedOut?: (scope: 'current' | 'all') => void;
}

export function SessionActions({ onLogout, onLogoutAll, onSignedOut }: SessionActionsProps) {
  const headingId = useUniqueId('flu-account-sessions-title');
  const [busy, setBusy] = useState<'current' | 'all' | null>(null);
  const active = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const { alertRef, focus } = useFocusManager(busy !== null);

  const signOut = async (scope: 'current' | 'all') => {
    if (active.current) return;
    active.current = true;
    setBusy(scope);
    setError(null);
    setStatus(null);
    try {
      if (scope === 'current') await onLogout();
      else await onLogoutAll();
    } catch (failure) {
      setError(accountErrorMessage(failureFrom(failure), 'general'));
      focus('alert');
      return;
    } finally {
      active.current = false;
      setBusy(null);
    }
    setStatus(scope === 'current' ? 'Você saiu da conta.' : 'Você saiu de todos os aparelhos.');
    onSignedOut?.(scope);
  };

  return (
    <section className="flu-account" aria-labelledby={headingId}>
      <h1 id={headingId} className="flu-account-title">
        Sair da conta
      </h1>
      <p className="flu-account-lead">
        Sair encerra a sessão neste aparelho. Sair de todos encerra também nos outros celulares e
        computadores.
      </p>
      {error && <FormAlert alertRef={alertRef} message={error} />}
      {status && <FormAlert message={status} tone="success" />}
      <div className="flu-account-actions">
        <SecondaryButton
          pending={busy === 'current'}
          pendingLabel="Saindo..."
          disabled={busy !== null}
          onClick={() => {
            void signOut('current');
          }}
        >
          Sair
        </SecondaryButton>
        <SecondaryButton
          pending={busy === 'all'}
          pendingLabel="Saindo de todos..."
          disabled={busy !== null}
          onClick={() => {
            void signOut('all');
          }}
        >
          Sair de todos os aparelhos
        </SecondaryButton>
      </div>
    </section>
  );
}
