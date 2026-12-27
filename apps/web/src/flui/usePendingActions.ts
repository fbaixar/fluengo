import { useEffect, useRef, useState } from 'react';

export type AsyncAction = void | Promise<unknown>;

/**
 * Trava cada ação pelo seu identificador até a promessa terminar. O estado só é confirmado
 * depois de resolver; em falha, a ação é liberada para tentar de novo.
 */
export function usePendingActions() {
  const pendingRef = useRef<Set<string>>(new Set());
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  async function run(
    key: string,
    action: () => AsyncAction,
    onStart: () => void,
    onSuccess: () => void,
    onError: (error: unknown) => void,
  ) {
    if (pendingRef.current.has(key)) return;
    pendingRef.current.add(key);
    if (aliveRef.current) {
      setPending(new Set(pendingRef.current));
      onStart();
    }
    try {
      await action();
      if (aliveRef.current) onSuccess();
    } catch (error) {
      if (aliveRef.current) onError(error);
    } finally {
      pendingRef.current.delete(key);
      if (aliveRef.current) setPending(new Set(pendingRef.current));
    }
  }

  return {
    isPending: (key: string) => pending.has(key),
    run,
  };
}
