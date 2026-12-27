// Quem está usando. O cookie de sessão é `HttpOnly`; no aparelho fica só o id, para o visitante
// não precisar perguntar nada à API e para quem tem conta continuar sendo reconhecido sem rede.
import type { User } from '@fluengo/contracts';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api/client.ts';
import { guestStore } from '../storage/guest.ts';
import type { Sync } from '../sync/index.ts';
import { accountSource, guestSource, type Source } from './source.ts';
import { deviceSync } from './sync.ts';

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
  const signIn = (next: User) => {
    carryStage(next.id);
    sync.setAccount(next.id);
    remember(next.id);
    setUserId(next.id);
    setUser(next);
  };
  const signOut = () => {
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
      (current) => (current.user ? signIn(current.user) : signOut()),
      () => {},
    );
    // Só na abertura do site.
  }, []);
  const source = useMemo(
    () => (userId ? accountSource(api, sync, userId) : guestSource(guestStore)),
    [userId, sync],
  );
  return (
    <Context.Provider value={{ source, user, sync, signIn, signOut }}>{children}</Context.Provider>
  );
}
