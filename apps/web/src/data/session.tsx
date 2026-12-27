// Quem está usando. O cookie de sessão é `HttpOnly`; no aparelho fica só o id, para o visitante
// não precisar perguntar nada à API e para quem tem conta continuar sendo reconhecido sem rede.
import type { User } from '@fluengo/contracts';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api/client.ts';
import { guestStore } from '../storage/guest.ts';
import { accountSource, guestSource, type Source } from './source.ts';

const key = 'fluengo.user';

function remember(id: string | null) {
  try {
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
  } catch {
    // Sem armazenamento, a conta vale só nesta página.
  }
}
function remembered() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

interface Session {
  source: Source;
  /** `undefined` sem conta, ou enquanto o e-mail não chegou. */
  user: User | undefined;
  signIn(user: User): void;
  signOut(): void;
}

const Context = createContext<Session>({
  source: guestSource(guestStore),
  user: undefined,
  signIn: () => {},
  signOut: () => {},
});

export const useSession = () => useContext(Context);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState(remembered);
  const [user, setUser] = useState<User>();
  const signIn = (next: User) => {
    remember(next.id);
    setUserId(next.id);
    setUser(next);
  };
  const signOut = () => {
    remember(null);
    setUserId(null);
    setUser(undefined);
  };
  useEffect(() => {
    if (!remembered()) return;
    // Sem resposta (sem rede), continua como estava.
    api.session().then(
      (current) => (current.user ? signIn(current.user) : signOut()),
      () => {},
    );
    // Só na abertura do site.
  }, []);
  const source = useMemo(
    () => (userId ? accountSource(api, guestStore, userId) : guestSource(guestStore)),
    [userId],
  );
  return <Context.Provider value={{ source, user, signIn, signOut }}>{children}</Context.Provider>;
}
