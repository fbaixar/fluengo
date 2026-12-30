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
import { api, createApi, type Api } from '../api/client.ts';
import { thisDevice, type Device, type Kept } from '../device/registration.ts';
import { carryGuestStories, clearStories, markStoryRead } from '../stories/reading.ts';
import { guestStore } from '../storage/guest.ts';
import type { Sync } from '../sync/index.ts';
import { announceDeleted, deletedKey, forgetAccount } from './forgetAccount.ts';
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
    if (seen && !localStorage.getItem(`fluengo.stage.${owner}`))
      localStorage.setItem(`fluengo.stage.${owner}`, seen);
    localStorage.removeItem('fluengo.stage.guest');
  } catch {
    // Sem armazenamento, o momento pode se repetir.
  }
}

/** O que era do visitante não fica à vista de quem usar o aparelho depois. */
function forgetVisitor() {
  guestStore.forget();
  try {
    localStorage.removeItem('fluengo.stage.guest');
  } catch {
    // Sem armazenamento, não há o que limpar.
  }
  clearStories('guest');
}

/** A meta inicial do servidor: outra qualquer foi escolhida por alguém depois. */
const untouchedGoal = 3;

/**
 * Metas que a versão anterior guardava só no aparelho sobem uma vez, para quem é dono delas
 * (`null` é o visitante), e só saem depois de o servidor confirmar.
 */
async function sendLegacyGoals(api: Api, owner: string | null) {
  const waiting = () => guestStore.legacyGoals(owner);
  for (const { course } of waiting()) {
    try {
      const { weeklyGoal } = await api.progress(course);
      // Relida: a pessoa pode ter escolhido outra meta enquanto a resposta vinha.
      const goal = waiting().find((item) => item.course === course);
      if (!goal) continue;
      if (weeklyGoal === untouchedGoal)
        await api.weeklyGoal({ course, days: goal.days }, owner ?? 'guest');
    } catch {
      return; // Fica para a próxima vez.
    }
    guestStore.dropGoal(course, owner);
  }
}

interface Session {
  source: Source;
  /** `undefined` sem conta, ou enquanto o e-mail não chegou. */
  user: User | undefined;
  /** Envio do que foi feito, com ou sem conta. */
  sync: Sync;
  /** Se o navegador está guardando o cookie do visitante. */
  kept: Kept;
  signIn(user: User): void;
  signOut(): void;
  /** A conta foi excluída: sai dela, se ainda for a desta aba, e esquece o que era dela. */
  deleted(userId: string): void;
}

const Context = createContext<Session>({
  source: guestSource(createApi(undefined, thisDevice), deviceSync, thisDevice),
  user: undefined,
  sync: deviceSync,
  kept: 'unknown',
  signIn: () => {},
  signOut: () => {},
  deleted: () => {},
});

export const useSession = () => useContext(Context);

export function SessionProvider({
  children,
  sync = deviceSync,
  device = thisDevice,
}: {
  children: ReactNode;
  sync?: Sync;
  device?: Device;
}) {
  const [userId, setUserId] = useState(remembered);
  const [user, setUser] = useState<User>();
  const [kept, setKept] = useState<Kept>(() => device.kept?.() ?? 'unknown');
  useEffect(() => {
    const read = () => setKept(device.kept?.() ?? 'unknown');
    const stop = device.watch?.(read);
    read();
    return stop;
  }, [device]);
  /** Muda quando outra aba troca a conta: as telas são montadas de novo. */
  const [switched, setSwitched] = useState(0);
  /** A conta desta aba agora, mesmo antes de a tela redesenhar. */
  const owner = useRef(userId);
  const stored = useRef(userId !== null);
  const signIn = (next: User) => {
    const changed = owner.current !== next.id;
    if (owner.current === null) {
      carryStage(next.id);
      guestStore.adoptLessons(next.id);
    }
    guestStore.adoptGoals(next.id);
    // O servidor já dá a visita em curso a quem entrou: marcas e fila vão junto, sem esperar.
    carryGuestStories(next.id);
    if (changed) sync.adopt(next.id);
    owner.current = next.id;
    sync.setAccount(next.id);
    stored.current = remember(next.id);
    setUserId(next.id);
    setUser(next);
    if (changed) void device.renew();
    void sendLegacyGoals(api, next.id);
  };
  const signOut = () => {
    owner.current = null;
    stored.current = false;
    sync.setAccount(null);
    forgetVisitor();
    remember(null);
    setUserId(null);
    setUser(undefined);
    void device.renew();
  };
  const deleted = (id: string) => {
    // Enquanto o servidor respondia, outra aba pode ter entrado em outra conta.
    if (owner.current === id && (!stored.current || remembered() === id)) signOut();
    forgetAccount(id, sync);
    announceDeleted(id);
  };
  const latest = useRef(signIn);
  latest.current = signIn;
  /** A visita foi recusada: se há sessão neste navegador, é nela que se está. */
  const visitorApi = useMemo(
    () =>
      createApi(undefined, device, () => {
        api.session().then(
          (current) => current.user && latest.current(current.user),
          () => {},
        );
      }),
    [device],
  );
  useEffect(() => {
    const id = remembered();
    for (const { course, storyId } of guestStore.takeLegacyStories())
      markStoryRead('guest', course, storyId);
    // Já vale sem rede: o envio confere a sessão antes de cada lote.
    sync.setAccount(id);
    const register = () =>
      device.ready().then((ok) => {
        if (ok && owner.current === null) void sendLegacyGoals(visitorApi, null);
      });
    void register();
    const again = () => void register();
    window.addEventListener('online', again);
    // Sem resposta (sem rede), continua como estava.
    if (id)
      api.session().then(
        (current) => {
          if (owner.current !== id) return;
          if (current.user) latest.current(current.user);
          else signOut();
        },
        () => {},
      );
    return () => window.removeEventListener('online', again);
    // Só na abertura do site.
  }, []);
  useEffect(() => {
    function changed(event: StorageEvent) {
      if (event.key === deletedKey && event.newValue) forgetAccount(event.newValue, sync);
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
    if (!userId) {
      const visitor = () => owner.current === null && remembered() === null;
      return guestSource(visitorApi, sync, device, undefined, visitor);
    }
    // A gravação da outra aba já vale antes de o aviso chegar aqui.
    const mine = () => owner.current === userId && (!stored.current || remembered() === userId);
    return accountSource(api, sync, userId, undefined, mine);
  }, [userId, sync, device, visitorApi]);
  return (
    <Context.Provider value={{ source, user, sync, kept, signIn, signOut, deleted }}>
      <Fragment key={switched}>{children}</Fragment>
    </Context.Provider>
  );
}
