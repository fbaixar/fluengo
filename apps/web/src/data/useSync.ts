import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useSession } from './session.tsx';

export function useSyncState() {
  const { sync } = useSession();
  return useSyncExternalStore(sync.subscribe, sync.getState);
}

/** Chama `onSent` quando a fila esvazia: é a hora de buscar de novo o que veio da conta. */
export function useSynced(onSent: () => void) {
  const { sync } = useSession();
  const latest = useRef(onSent);
  latest.current = onSent;
  useEffect(() => {
    let waiting = sync.getState().pending;
    return sync.subscribe(() => {
      const { pending } = sync.getState();
      const drained = waiting > 0 && pending === 0;
      waiting = pending;
      if (drained) latest.current();
    });
  }, [sync]);
}
