// Quem está usando. O cookie de sessão é `HttpOnly`; no aparelho fica só o id, para o visitante
// não precisar perguntar nada à API e para quem tem conta continuar sendo reconhecido sem rede.
import type { User } from '@fluengo/contracts';
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../api/client.ts';
import { carryGuestStories, clearGuestStories } from '../stories/reading.ts';
import { guestStore } from '../storage/guest.ts';
import type { Sync } from '../sync/index.ts';
import { accountSource, guestSource, type Source } from './source.ts';
import { deviceSync } from './sync.ts';

const key = 'fluengo.user';

/** `true` quando ficou gravado: é o que as outras abas passam a ver. */
function remember(id: string | null) {
  try {
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
    return true;
  } catch {
    // Sem armazenamento, a conta vale só nesta página.
    return false;
  }
}
function remembered() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Quem já viu o ovo abrir como visitante não vê de novo na conta que recebe esse progresso. */
function carryStage(owner: string) {
  try {
    const seen = localStorage.getItem('fluengo.stage.guest');
    if (seen && guestStore.unsent() && !localStorage.getItem(`fluengo.stage.${owner}`))
      localStorage.setItem(`fluengo.stage.${owner}`, seen);
  } catch {
    // Sem armazenamento, o momento pode se repetir.
  }
}

/** O que já subiu para uma conta não fica à vista de quem usar o aparelho depois. */
function forgetSent() {
  if (guestStore.unsent()) return;
  guestStore.forget();
  try {
    localStorage.removeItem('fluengo.stage.guest');
  } catch {
    // Sem armazenamento, não há o que limpar.
  }
  clearGuestStories();
}

interface Session {
  source: Source;
  /** `undefined` sem conta, ou enquanto o e-mail não chegou. */
  user: User | undefined;
  /** Envio do que foi feito com conta, ou antes dela. */
  sync: Sync;
  signIn(user: User): void;
  signOut(): void;
}

const Context = createContext<Session>({
  source: guestSource(guestStore),
  user: undefined,
  sync: deviceSync,
  signIn: () => {},
  signOut: () => {},
});

export const useSession = () => useContext(Context);

export function SessionProvider({
  children,
  sync = deviceSync,
}: {
  children: ReactNode;
  sync?: Sync;
}) {
  const [userId, setUserId] = useState(remembered);
  const [user, setUser] = useState<User>();
  /** Muda quando outra aba troca a conta: as telas são montadas de novo. */
  const [switched, setSwitched] = useState(0);
  /** A conta desta aba agora, mesmo antes de a tela redesenhar. */
  const owner = useRef(userId);
  const stored = useRef(userId !== null);
  const signIn = (next: User) => {
    carryStage(next.id);
    // Com progresso do visitante ainda sem dono, as marcas seguem a posse do envio.
    if (guestStore.unsent() === 0) carryGuestStories(next.id);
    if (owner.current === null) guestStore.adoptLessons(next.id);
    owner.current = next.id;
    sync.setAccount(next.id);
    stored.current = remember(next.id);
    setUserId(next.id);
    setUser(next);
  };
  const signOut = () => {
    owner.current = null;
    sync.setAccount(null);
    forgetSent();
    remember(null);
    setUserId(null);
    setUser(undefined);
  };
  useEffect(() => {
    const id = remembered();
    // Já vale sem rede: o envio confere a sessão antes de cada lote.
    sync.setAccount(id);
    if (!id) return;
    // Sem resposta (sem rede), continua como estava.
    api.session().then(
      (current) => {
        if (owner.current !== id) return;
        if (current.user) signIn(current.user);
        else signOut();
      },
      () => {},
    );
    // Só na abertura do site.
  }, []);
  useEffect(() => {
    function changed(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return;
      const next = remembered();
      if (next === owner.current) return;
      owner.current = next;
      stored.current = next !== null;
      sync.setAccount(next);
      setUserId(next);
      setUser(undefined);
      setSwitched((n) => n + 1);
      if (next) {
        api.session().then(
          (current) => {
            if (current.user && current.user.id === owner.current) setUser(current.user);
          },
          () => {},
        );
      }
    }
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [sync]);
  const source = useMemo(() => {
    if (!userId) return guestSource(guestStore);
    // A gravação da outra aba já vale antes de o aviso chegar aqui.
    const mine = () => owner.current === userId && (!stored.current || remembered() === userId);
    return accountSource(api, sync, userId, undefined, mine);
  }, [userId, sync]);
  return (
    <Context.Provider value={{ source, user, sync, signIn, signOut }}>
      <Fragment key={switched}>{children}</Fragment>
    </Context.Provider>
  );
}
