import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiFailure, type FailureKind } from './client.ts';

export type Resource<T> =
  { status: 'loading' } | { status: 'ready'; data: T } | { status: 'failed'; kind: FailureKind };

/** Carrega de novo quando `key` muda; sem conexão, tenta sozinho quando ela volta. */
export function useResource<T>(key: string, load: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const id = `${key}#${attempt}`;
  const current = useRef(id);
  current.current = id;
  const lastRefresh = useRef(0);
  const [state, setState] = useState<{ id: string; resource: Resource<T> }>();
  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setState({ id, resource: { status: 'ready', data } }),
      (error: unknown) => {
        const kind = error instanceof ApiFailure ? error.kind : 'server';
        if (live) setState({ id, resource: { status: 'failed', kind } });
      },
    );
    return () => {
      live = false;
    };
    // `load` muda a cada desenho; quem manda é a chave.
  }, [id]);
  const resource: Resource<T> = state?.id === id ? state.resource : { status: 'loading' };
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const offline = resource.status === 'failed' && resource.kind === 'offline';
  useEffect(() => {
    if (!offline) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [offline, retry]);
  /**
   * Busca outra vez sem voltar para "carregando": a tela continua montada. Se falhar, ficam os
   * dados de antes, para uma compra feita não aparecer como recusada.
   */
  const refresh = async () => {
    const turn = ++lastRefresh.current;
    try {
      const data = await load();
      // A tela já pediu outra coisa, ou há uma busca mais nova: esta resposta não vale mais.
      if (current.current !== id || lastRefresh.current !== turn) return;
      setState({ id, resource: { status: 'ready', data } });
    } catch {
      // A próxima visita à tela busca de novo.
    }
  };
  return { resource, retry, refresh };
}
