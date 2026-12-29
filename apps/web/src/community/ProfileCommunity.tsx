import { api as siteApi, type Api } from '../api/client.ts';
import { useSession } from '../data/session.tsx';
import { ProfileCard } from './ProfileCard.tsx';

/** Só quem tem conta tem identidade e escolhas de comunidade para mostrar no Perfil. */
export function ProfileCommunity({ api: client = siteApi }: { api?: Api } = {}) {
  const { source } = useSession();
  if (!source.signedIn) return null;
  return <ProfileCard api={client} owner={source.owner} />;
}
