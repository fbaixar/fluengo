// Estado único de conexão do site: o servidor confirma, e as telas só observam.
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { LearnerLocale } from '@fluengo/contracts';
import { applyLocale, uiLocale } from '../language/locale.ts';
import { useLanguage } from '../language/LanguageProvider.tsx';
import { copy, type ConnectionText } from '../language/messages/connection.ts';
import {
  createConnection,
  pingServer,
  type Connection,
  type ConnectionState,
} from './connection.ts';
import './connection.css';

export interface ConnectionValue {
  status: ConnectionState['status'];
  online: boolean;
  probing: boolean;
  check: (force?: boolean) => Promise<boolean>;
}

const fallback: ConnectionValue = {
  status: 'online',
  online: true,
  probing: false,
  check: async () => true,
};

const Context = createContext<ConnectionValue>(fallback);

/** Lição, nivelamento, prática e história abertas: é onde a queda precisa aparecer logo. */
const activityPath = /\/(licao|nivel|praticar|historias)\/[^/]/;

export function useConnection(): ConnectionValue {
  return useContext(Context);
}

export function useConnectionText(): { locale: LearnerLocale; text: ConnectionText } {
  const { locale, suggested } = useLanguage();
  const resolved: LearnerLocale = locale ?? suggested ?? uiLocale();
  applyLocale(resolved);
  return { locale: resolved, text: copy() };
}

export function ConnectionProvider({
  children,
  connection,
}: {
  children: ReactNode;
  /** Injetável nos testes; no site fica a instância com o health check real. */
  connection?: Connection;
}) {
  const [store] = useState<Connection>(
    () =>
      connection ??
      createConnection({
        probe: () => pingServer(),
        probeOnStart: import.meta.env.PROD,
        activity: () => activityPath.test(window.location.pathname),
      }),
  );
  useEffect(() => {
    store.start();
    return () => store.dispose();
  }, [store]);
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const value = useMemo<ConnectionValue>(
    () => ({
      status: state.status,
      online: state.status === 'online',
      probing: state.probing,
      check: (force = true) => store.check(force),
    }),
    [state, store],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
