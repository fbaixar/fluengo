// Ranking da semana por idioma: abas, semana atual e passada, convite para participar e própria linha.
import { languageOf } from '@fluengo/learning';
import {
  profileRequestSchema,
  type CommunityLanguage,
  type CourseId,
  type LearnerLocale,
} from '@fluengo/contracts';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { api as siteApi, ApiFailure, type Api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { PersonBadge } from '../community/Person.tsx';
import { useSession } from '../data/session.tsx';
import { keys } from '../keyboard.ts';
import { uiLocale } from '../language/locale.ts';
import { italianEnabled } from '../language/device.ts';
import { copy } from '../language/messages/community.ts';
import { guestStore } from '../storage/guest.ts';
import { Page } from '../ui/Page.tsx';
import { Title } from '../ui/Title.tsx';
import '../community/community.css';

const languagesFor = (italian: boolean): CommunityLanguage[] =>
  italian ? ['en', 'es', 'pt', 'it'] : ['en', 'es', 'pt'];

/** O curso de cada idioma para quem usa o site em português ou em espanhol. */
const courseFor: Record<LearnerLocale, Partial<Record<CommunityLanguage, CourseId>>> = {
  'pt-BR': { en: 'en', es: 'es-CO', it: 'it' },
  'es-CO': { en: 'en-es', pt: 'pt-BR', it: 'it-es' },
  'it-IT': { en: 'en-it', es: 'es-it', pt: 'pt-it' },
  'en-US': { es: 'es-en', pt: 'pt-en', it: 'it-en' },
};

function LanguageTabs({
  languages,
  value,
  onChange,
}: {
  languages: readonly CommunityLanguage[];
  value: CommunityLanguage;
  onChange: (language: CommunityLanguage) => void;
}) {
  const c = copy();
  const refs = useRef<Partial<Record<CommunityLanguage, HTMLButtonElement | null>>>({});
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number | undefined;
    if (event.key === keys.right) next = (index + 1) % languages.length;
    else if (event.key === keys.left) next = (index + languages.length - 1) % languages.length;
    else if (event.key === keys.first) next = 0;
    else if (event.key === keys.last) next = languages.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    const language = languages[next]!;
    onChange(language);
    refs.current[language]?.focus();
  };
  return (
    <div className="ranking-tabs" role="tablist" aria-label={c.idiomasDoRanking}>
      {languages.map((language, index) => (
        <button
          key={language}
          ref={(node) => {
            refs.current[language] = node;
          }}
          type="button"
          role="tab"
          id={`ranking-tab-${language}`}
          className="ranking-tab"
          aria-selected={value === language}
          aria-controls="ranking-panel"
          tabIndex={value === language ? 0 : -1}
          onClick={() => onChange(language)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >
          {c.idioma[language]}
        </button>
      ))}
    </div>
  );
}

function Countdown({ endsAt, now = Date.now }: { endsAt: string; now?: () => number }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const remaining = Date.parse(endsAt) - now();
  if (!(remaining > 0)) return <>{copy().semanaEncerrada}</>;
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return <>{copy().viraEm(copy().tempoRestante(days, hours, minutes))}</>;
}

export interface RankingScreenProps {
  api?: Api;
  owner: string;
  initialLanguage?: CommunityLanguage;
  now?: () => number;
}

export function RankingScreen({
  api: client = siteApi,
  owner,
  initialLanguage = 'en',
  now,
}: RankingScreenProps) {
  const c = copy();
  const italian = italianEnabled();
  const languages = languagesFor(italian);
  const [language, setLanguage] = useState<CommunityLanguage>(
    initialLanguage === 'it' && !italian ? 'en' : initialLanguage,
  );
  const [week, setWeek] = useState<'current' | 'last'>('current');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<'error' | 'session' | null>(null);
  const [joined, setJoined] = useState(false);
  const [expired, setExpired] = useState(false);
  const { resource, retry } = useResource(`ranking:${owner}:${language}:${week}`, () =>
    Promise.all([client.profile(), client.ranking({ language, week })]).then(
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
  const profile = resource.status === 'ready' ? resource.data[0] : undefined;
  const data = resource.status === 'ready' ? resource.data[1] : undefined;

  const join = async () => {
    if (joining) return;
    setJoining(true);
    setJoinError(null);
    try {
      // O país pode ter mudado em outra aba: vale o que está salvo agora.
      const { country } = await client.profile();
      await client.setProfile(profileRequestSchema.parse({ country, community: true }), owner);
      setJoined(true);
      retry();
    } catch (error) {
      setJoinError(
        error instanceof ApiFailure && error.code === 'UNAUTHENTICATED' ? 'session' : 'error',
      );
    } finally {
      setJoining(false);
    }
  };

  const current = guestStore.course();
  const course =
    current && languageOf(current) === language ? current : courseFor[uiLocale()][language];
  const lessonPath = course ? `/curso/${course}` : '/idiomas';
  const meOutside = data?.me && !data.entries.some((entry) => entry.me) ? data.me : null;

  return (
    <section className="ranking">
      <LanguageTabs
        languages={languages}
        value={language}
        onChange={(next) => {
          setJoinError(null);
          setLanguage(next);
        }}
      />
      <div className="ranking-weeks" role="group" aria-label={c.semana}>
        <button
          type="button"
          className="ranking-week-button"
          aria-pressed={week === 'current'}
          onClick={() => setWeek('current')}
        >
          {c.estaSemana}
        </button>
        <button
          type="button"
          className="ranking-week-button"
          aria-pressed={week === 'last'}
          onClick={() => setWeek('last')}
        >
          {c.semanaPassada}
        </button>
      </div>
      {joined && (
        <p className="ranking-status" role="status">
          {c.agoraNoRanking}
        </p>
      )}
      <div
        id="ranking-panel"
        role="tabpanel"
        aria-labelledby={`ranking-tab-${language}`}
        className="ranking-panel"
      >
        {resource.status === 'loading' && <p role="status">{c.carregando}</p>}
        {resource.status === 'failed' &&
          (expired ? (
            <p role="alert">
              {c.sessaoVencida}{' '}
              <Link className="link" to="/entrar">
                {c.entrarDeNovo}
              </Link>
            </p>
          ) : (
            <p role="alert">
              {c.naoDeuParaCarregarRanking}{' '}
              <button type="button" className="link" onClick={retry}>
                {c.tentarDeNovo}
              </button>
            </p>
          ))}
        {data && (
          <>
            <p className="ranking-week">
              <span>{c.semanaNumero(data.weekNumber)}</span>
              <span aria-hidden="true"> · </span>
              <Countdown endsAt={data.endsAt} {...(now && { now })} />
            </p>
            {!data.participating && (
              <section className="ranking-invite" aria-labelledby="ranking-invite-title">
                <h2 id="ranking-invite-title">{c.conviteTitulo}</h2>
                <p>{c.conviteTexto}</p>
                {joinError === 'session' && (
                  <p role="alert">
                    {c.sessaoVencida}{' '}
                    <Link className="link" to="/entrar">
                      {c.entrarDeNovo}
                    </Link>
                  </p>
                )}
                {joinError === 'error' && <p role="alert">{c.erroNoRanking}</p>}
                <button
                  type="button"
                  className="flu-account-button flu-account-button--primary"
                  disabled={joining}
                  aria-busy={joining || undefined}
                  onClick={() => void join()}
                >
                  {joining ? c.entrandoNoRanking : c.conviteBotao}
                </button>
              </section>
            )}
            {data.entries.length === 0 ? (
              <div className="ranking-empty">
                <p>{week === 'last' ? c.listaVaziaEncerrada : c.listaVazia}</p>
                {week === 'current' && (
                  <Link className="btn primary" to={lessonPath}>
                    {c.fazerLicao}
                  </Link>
                )}
              </div>
            ) : (
              <ol className="ranking-list" aria-label={c.listaDoRanking(c.idioma[language])}>
                {data.entries.map((entry) => (
                  <li
                    key={entry.person.publicId}
                    className={entry.me ? 'ranking-row ranking-row--me' : 'ranking-row'}
                    aria-current={entry.me ? 'true' : undefined}
                  >
                    <span className="rank-position" aria-label={c.lugar(entry.position)}>
                      {c.posicao(entry.position)}
                    </span>
                    <PersonBadge person={entry.person} />
                    <span className="rank-score">
                      {entry.me && <span className="rank-you">{c.voce}</span>}
                      <span className="rank-xp">{c.xp(entry.xp)}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {meOutside && (
              <div className="ranking-sticky" role="group" aria-label={c.suaPosicao}>
                <span className="rank-position" aria-label={c.lugar(meOutside.position)}>
                  {c.posicao(meOutside.position)}
                </span>
                <PersonBadge
                  person={profile ? { ...profile, badges: profile.badges.slice(0, 3) } : null}
                />
                <span className="rank-score">
                  <span className="rank-you">{c.voce}</span>
                  <span className="rank-xp">{c.xp(meOutside.xp)}</span>
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function RankingPage() {
  const c = copy();
  const { source } = useSession();
  const course = guestStore.course();
  const initialLanguage: CommunityLanguage = course ? languageOf(course) : 'en';
  const enabled = italianEnabled();
  return (
    <Page>
      <Title>{c.ranking}</Title>
      {source.signedIn ? (
        <RankingScreen
          owner={source.owner}
          initialLanguage={initialLanguage === 'it' && !enabled ? 'en' : initialLanguage}
        />
      ) : (
        <section
          className="flu-account community-card ranking-guest"
          aria-labelledby="ranking-guest-title"
        >
          <h2 id="ranking-guest-title">{c.semContaTitulo}</h2>
          <p>{c.semContaTexto}</p>
          <div className="community-actions">
            <Link className="btn primary" to="/entrar">
              {c.entrar}
            </Link>
            <Link className="btn" to="/criar-conta">
              {c.criarConta}
            </Link>
          </div>
        </section>
      )}
    </Page>
  );
}

export default RankingPage;
