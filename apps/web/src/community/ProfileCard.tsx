// Cartão da comunidade no Perfil: identidade, país, participação, ajudas e todos os selos.
import { profileRequestSchema, type ProfileResponse } from '@fluengo/contracts';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { FormAlert, PrimaryButton, useAsyncAction, useFocusManager } from '../account/shared.tsx';
import { api as siteApi, ApiFailure, type Api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { copy } from '../language/messages/community.ts';
import { BadgeIcon, badgeLabel } from './badges.tsx';
import { PersonBadge } from './Person.tsx';
import { ProfileFields } from './ProfileFields.tsx';
import '../account/Account.css';
import './community.css';

export interface ProfileCardProps {
  api?: Api;
  owner: string;
}

export function ProfileCard({ api: client = siteApi, owner }: ProfileCardProps) {
  const c = copy();
  const [expired, setExpired] = useState(false);
  const { resource, retry } = useResource(`community-profile:${owner}`, () =>
    client.profile().then(
      (data) => {
        setExpired(false);
        return data;
      },
      (error: unknown) => {
        setExpired(error instanceof ApiFailure && error.code === 'UNAUTHENTICATED');
        throw error;
      },
    ),
  );
  const [saved, setSaved] = useState<ProfileResponse | null>(null);
  const [draft, setDraft] = useState<{ country: string | null; community: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const { pending, run } = useAsyncAction();
  const { alertRef, focus } = useFocusManager(pending);

  const profile = saved ?? (resource.status === 'ready' ? resource.data : undefined);
  const country = draft ? draft.country : (profile?.country ?? null);
  const community = draft ? draft.community : (profile?.community ?? false);

  if (!profile) {
    if (resource.status === 'failed') {
      return (
        <section className="flu-account community-card" aria-labelledby="community-profile-title">
          <h2 id="community-profile-title">{c.comunidade}</h2>
          {expired ? (
            <p role="alert">
              {c.sessaoVencida}{' '}
              <Link className="link" to="/entrar">
                {c.entrarDeNovo}
              </Link>
            </p>
          ) : (
            <p role="alert">
              {c.naoDeuParaCarregarComunidade}{' '}
              <button type="button" className="link" onClick={retry}>
                {c.tentarDeNovo}
              </button>
            </p>
          )}
        </section>
      );
    }
    return (
      <section className="flu-account community-card" aria-labelledby="community-profile-title">
        <h2 id="community-profile-title">{c.comunidade}</h2>
        <p role="status">{c.carregando}</p>
      </section>
    );
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      setFailed(false);
      setSavedOk(false);
      try {
        // Só vai o que mudou aqui: outra aba pode ter mudado o resto, inclusive a participação.
        const fresh = await client.profile();
        const next = await client.setProfile(
          profileRequestSchema.parse({
            country: country === profile.country ? fresh.country : country,
            community: community === profile.community ? fresh.community : community,
          }),
          owner,
        );
        setSaved(next);
        setDraft(null);
        setExpired(false);
        setSavedOk(true);
      } catch (error) {
        setExpired(error instanceof ApiFailure && error.code === 'UNAUTHENTICATED');
        setFailed(true);
        focus('alert');
      }
    });
  };

  const dirty =
    draft !== null && (draft.country !== profile.country || draft.community !== profile.community);

  return (
    <section className="flu-account community-card" aria-labelledby="community-profile-title">
      <h2 id="community-profile-title">{c.comunidade}</h2>
      <div className="community-identity">
        <PersonBadge person={{ ...profile, badges: [] }} />
      </div>
      <p className="community-participation">
        {profile.community ? c.apareceNoRanking : c.naoApareceNoRanking}
      </p>
      {dirty && <p role="status">{c.mudancaNaoSalva}</p>}
      <div className="community-helps">
        <p>{c.ajudasFeitas(profile.helped)}</p>
        <p>{c.proximaAjuda(profile.nextHelpXp)}</p>
      </div>
      <h3>{c.meusSelos}</h3>
      {profile.badges.length > 0 ? (
        <ul className="community-badge-list">
          {profile.badges.map((badge) => (
            <li key={`${badge.kind}-${badge.language ?? 'all'}-${badge.week}`}>
              <BadgeIcon badge={badge} size={40} />
              <span>{badgeLabel(badge)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{c.semSelos}</p>
      )}
      <form
        className="flu-account-form"
        onSubmit={submit}
        noValidate
        aria-busy={pending || undefined}
      >
        <ProfileFields
          idPrefix="community-profile"
          country={country}
          community={community}
          disabled={pending}
          onChange={(nextCountry, nextCommunity) => {
            setDraft({ country: nextCountry, community: nextCommunity });
            setSavedOk(false);
            setFailed(false);
          }}
        />
        {failed && (
          <FormAlert
            alertRef={alertRef}
            message={expired ? c.sessaoVencida : c.naoDeuParaSalvarComunidade}
          />
        )}
        {failed && expired && (
          <Link className="link" to="/entrar">
            {c.entrarDeNovo}
          </Link>
        )}
        {savedOk && <p role="status">{c.escolhaSalva}</p>}
        <PrimaryButton pending={pending} pendingLabel={c.salvando}>
          {c.salvarEscolha}
        </PrimaryButton>
      </form>
    </section>
  );
}
