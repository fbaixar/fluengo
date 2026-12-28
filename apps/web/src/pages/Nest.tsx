// Ninho e loja: mesma tela para visitante e conta; quem muda é a fonte dos dados.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import { useSynced } from '../data/useSync.ts';
import { Nest } from '../flui/Nest.tsx';
import { Shop } from '../flui/Shop.tsx';
import { uiLocale } from '../language/locale.ts';
import { guestStore } from '../storage/guest.ts';
import { Page } from '../ui/Page.tsx';
import { useOnline } from '../ui/useOnline.ts';
import { Loaded } from './Loaded.tsx';
import { OptionalCourseGate } from './useCourse.tsx';

function NestInner() {
  const { source } = useSession();
  const navigate = useNavigate();
  const { resource, retry, refresh } = useResource(`nest:${source.owner}:${uiLocale()}`, () =>
    source.flui(),
  );
  useSynced(() => void refresh());
  const then = async (action: Promise<void>) => {
    try {
      await action;
    } catch (error) {
      // Sem resposta, pode ter valido: busca o estado antes de a pessoa tentar de novo.
      void refresh();
      throw error;
    }
    await refresh();
  };
  const course = guestStore.course();
  return (
    <Page narrow onNamed={() => void refresh()}>
      <Loaded resource={resource} retry={retry}>
        {(flui) => (
          <Nest
            flui={flui}
            // O carinho é só o gesto: não há o que guardar.
            onPat={() => {}}
            onFeed={(id) => then(source.feed(id))}
            onWear={(category, id) => then(source.wear(category, id))}
            onRename={(name) => then(source.rename(name))}
            onOpenShop={() => void navigate('/ninho/loja')}
            onStart={() => void navigate(course ? `/curso/${course}` : '/idiomas')}
          />
        )}
      </Loaded>
    </Page>
  );
}

export function NestPage() {
  const course = guestStore.course();
  return (
    <OptionalCourseGate course={course}>
      <NestInner />
    </OptionalCourseGate>
  );
}

function ShopInner() {
  const { source } = useSession();
  const navigate = useNavigate();
  const online = useOnline();
  const load = () => Promise.all([source.flui(), source.shop()]);
  const { resource, retry, refresh } = useResource(`shop:${source.owner}:${uiLocale()}`, load);
  useSynced(() => void refresh());
  const [, setNamed] = useState(0);
  const then = async (action: Promise<void>) => {
    try {
      await action;
    } catch (error) {
      // Sem resposta, pode ter valido: busca o estado antes de a pessoa tentar de novo.
      void refresh();
      throw error;
    }
    await refresh();
  };
  return (
    <Page onNamed={() => setNamed((n) => n + 1)}>
      <Loaded resource={resource} retry={retry}>
        {([flui, shop]) => (
          <Shop
            flui={flui}
            shop={shop}
            offline={source.signedIn && !online}
            onBuy={(id) => then(source.buy(id))}
            onFeed={(id) => then(source.feed(id))}
            onWear={(category, id) => then(source.wear(category, id))}
            onOpenNest={() => void navigate('/ninho')}
          />
        )}
      </Loaded>
    </Page>
  );
}

export function ShopPage() {
  const course = guestStore.course();
  return (
    <OptionalCourseGate course={course}>
      <ShopInner />
    </OptionalCourseGate>
  );
}
