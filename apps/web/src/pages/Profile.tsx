import { copy } from '../language/messages/pages.ts';
import { copy as accountCopy } from '../language/messages/account.ts';
import { copy as privacyCopy } from '../language/messages/privacy.ts';
import type { CourseDetail, CourseId, LearnerLocale } from '@fluengo/contracts';
import { useState } from 'react';
import { useResource } from '../api/useResource.ts';
import { ProgressScreen } from '../progress/ProgressScreen.tsx';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ChangePassword } from '../account/ChangePassword.tsx';
import { DeleteAccount } from '../account/DeleteAccount.tsx';
import { ExportData } from '../account/ExportData.tsx';
import { Login } from '../account/Login.tsx';
import { PasswordReset } from '../account/PasswordReset.tsx';
import { Register, type VisitorProgressState } from '../account/Register.tsx';
import { SessionActions } from '../account/SessionActions.tsx';
import { api } from '../api/client.ts';
import { ProfileCommunity } from '../community/ProfileCommunity.tsx';
import { Reminder } from '../community/Reminder.tsx';
import { useSession } from '../data/session.tsx';
import { useSynced, useSyncState } from '../data/useSync.ts';
import { isCourseForAudience } from '../language/language.ts';
import { useLanguage } from '../language/LanguageProvider.tsx';
import { LanguageSwitch } from '../language/LanguageSwitch.tsx';
import { codeRequest } from '../storage/codeRequest.ts';
import { PrivacyScreen } from '../privacy/Consent.tsx';
import { Marketing } from '../privacy/Marketing.tsx';
import { DevicesScreen } from '../privacy/Devices.tsx';
import { guestStore } from '../storage/guest.ts';
import { Icon } from '../ui/Icon.tsx';
import { LegalLinks } from '../legal/LegalLinks.tsx';
import { Page } from '../ui/Page.tsx';
import { Loading } from '../ui/States.tsx';
import { Title } from '../ui/Title.tsx';
import { useOnline } from '../ui/useOnline.ts';
import { useCourseAccess, WrongAudienceNotice } from './useCourse.tsx';

function Row({ to, title, text }: { to: string; title: string; text: string }) {
  return (
    <Link to={to}>
      <span>
        {title}
        <p>{text}</p>
      </span>
      <Icon name="arrow" />
    </Link>
  );
}

function Account() {
  const { source, user, kept } = useSession();
  const privacy = (
    <Row
      to="/perfil/privacidade"
      title={privacyCopy().privacidade}
      text={privacyCopy().privacidadeResumo}
    />
  );
  return source.signedIn ? (
    <>
      <p>{user ? copy().voceEntrouComo(user.email) : copy().voceEstaNaSuaConta}</p>
      <div className="list">
        <Row to="/perfil/senha" title={copy().trocarSenha} text={copy().comASenhaAtual} />
        <Row to="/perfil/dados" title={copy().baixarMeusDados} text={copy().umArquivoComTudo} />
        <Row to="/perfil/sessao" title={copy().sair} text={copy().desteAparelhoOuDeTodos} />
        <Row
          to="/perfil/aparelhos"
          title={privacyCopy().aparelhos}
          text={privacyCopy().aparelhosResumo}
        />
        {privacy}
        <Row to="/perfil/excluir" title={copy().excluirConta} text={copy().apagaTudoSemVolta} />
      </div>
    </>
  ) : (
    <>
      <p>
        {kept === 'kept' ? copy().seuProgressoEstaGuardadoNesteAparelho : copy().voceEstaSemConta}
      </p>
      <div className="list">
        <Row to="/criar-conta" title={copy().criarConta} text={copy().paraGuardarSeuProgresso} />
        <Row to="/entrar" title={copy().entrar} text={copy().jaTenhoUmaConta} />
        {privacy}
      </div>
    </>
  );
}

function ProfileWithCourse({ course, detail }: { course: CourseId; detail: CourseDetail }) {
  const { source } = useSession();
  const navigate = useNavigate();
  const { locale, setLocale } = useLanguage();
  const { resource, retry, refresh } = useResource(
    `profile:${source.owner}:${course}:${locale ?? 'pt-BR'}`,
    () => source.summary(detail),
  );
  useSynced(() => void refresh());

  const chooseCourseForNewAudience = async (next: LearnerLocale) => {
    if (!isCourseForAudience(detail.course, next)) {
      try {
        const { courses } = await api.courses(next);
        const mine = courses.filter((item) => isCourseForAudience(item, next));
        for (const item of mine) {
          try {
            const done = await source.completedLessonIds(item.id);
            if (done.length > 0) {
              guestStore.setCourse(item.id);
              break;
            }
          } catch {
            // Sem resposta de um curso, tenta o próximo.
          }
        }
      } catch {
        // Sem a lista nova, fica o caminho para /idiomas.
      }
    }
  };

  const changeLanguage = (next: LearnerLocale) => {
    setLocale(next);
    void chooseCourseForNewAudience(next);
    void navigate('/idiomas');
  };

  const data = resource.status === 'ready' ? resource.data : undefined;
  return (
    <Page onNamed={() => void refresh()}>
      {data ? (
        <>
          <ProgressScreen
            summary={data}
            course={course}
            detail={detail}
            guest={!source.signedIn}
            onSaveWeeklyGoal={async (target, days) => {
              await source.saveWeeklyGoal(target, days);
              await refresh();
            }}
            onCreateAccount={() => void navigate('/criar-conta')}
          />
          <LanguageSwitch current={locale ?? 'pt-BR'} onChange={changeLanguage} />
          <ProfileCommunity />
          <Reminder />
          <h2>{copy().conta}</h2>
        </>
      ) : resource.status === 'loading' ? (
        <Loading />
      ) : (
        <>
          <Title>{copy().perfil}</Title>
          <p role="alert">
            {copy().naoDeuParaCarregarOProgresso}{' '}
            <button type="button" className="link" onClick={retry}>
              {copy().tentarDeNovo}
            </button>
          </p>
          <LanguageSwitch current={locale ?? 'pt-BR'} onChange={changeLanguage} />
          <ProfileCommunity />
          <Reminder />
        </>
      )}
      <Account />
      <LegalLinks />
    </Page>
  );
}

/** O progresso do curso escolhido (tarefa 029); a conta fica abaixo. */
export function ProfilePage() {
  const { locale, setLocale } = useLanguage();
  const course = guestStore.course();
  const access = useCourseAccess(course);
  const navigate = useNavigate();

  const changeLanguage = (next: LearnerLocale) => {
    setLocale(next);
    void navigate('/idiomas');
  };

  if (course && access.status === 'loading') {
    return (
      <Page>
        <Loading />
      </Page>
    );
  }
  if (course && access.status === 'failed') {
    return (
      <Page>
        <Title>{copy().perfil}</Title>
        <p role="alert">
          {copy().naoDeuParaCarregarOProgresso}{' '}
          <button type="button" className="link" onClick={access.retry}>
            {copy().tentarDeNovo}
          </button>
        </p>
        <Account />
        <LegalLinks />
      </Page>
    );
  }
  if (course && access.status === 'wrong') {
    return (
      <Page>
        <WrongAudienceNotice access={access} />
      </Page>
    );
  }
  if (course && access.status === 'ready') {
    return <ProfileWithCourse course={course} detail={access.detail} />;
  }
  return (
    <Page>
      <Title>{copy().perfil}</Title>
      <LanguageSwitch current={locale ?? 'pt-BR'} onChange={changeLanguage} />
      <ProfileCommunity />
      <Reminder />
      <Account />
      <LegalLinks />
    </Page>
  );
}

export function LoginPage() {
  const { signIn } = useSession();
  const navigate = useNavigate();
  return (
    <Page narrow>
      <Login
        onLogin={api.login}
        onSuccess={({ user }) => {
          signIn(user);
          void navigate('/perfil');
        }}
        onNavigateRegister={() => void navigate('/criar-conta')}
        onNavigateReset={() => void navigate('/recuperar-senha')}
      />
    </Page>
  );
}

export function RegisterPage() {
  const { signIn } = useSession();
  const navigate = useNavigate();
  const pending = codeRequest('register');
  const [initial] = useState(pending.read);
  // O estado real do envio do que foi feito como visitante; sem nada feito, a tela não fala disso.
  const [carried, setCarried] = useState(false);
  const sync = useSyncState();
  const online = useOnline();
  const progress: VisitorProgressState =
    sync.status === 'failed' || sync.rejected > 0 || (sync.pending > 0 && !online)
      ? 'failed'
      : sync.pending > 0
        ? 'sending'
        : 'sent';
  const course = guestStore.course();
  return (
    <Page narrow>
      <Register
        onRequestCode={api.requestRegistration}
        onConfirm={api.confirmRegistration}
        initialRequest={initial}
        onRequestChange={pending.save}
        onSaveProfile={api.setProfile}
        onContinue={
          course
            ? { href: `/curso/${course}`, label: accountCopy().continuarMinhaLicao }
            : { href: '/', label: accountCopy().comecarPrimeiraLicao }
        }
        {...(carried && { progressState: progress })}
        onSuccess={({ user }) => {
          setCarried(guestStore.unsent() > 0);
          signIn(user);
        }}
        onNavigateLogin={() => void navigate('/entrar')}
      />
    </Page>
  );
}

export function ResetPage() {
  const { signIn } = useSession();
  const navigate = useNavigate();
  const pending = codeRequest('reset');
  const [initial] = useState(pending.read);
  return (
    <Page narrow>
      <PasswordReset
        onRequestCode={api.requestPasswordReset}
        onConfirm={api.confirmPasswordReset}
        initialRequest={initial}
        onRequestChange={pending.save}
        onSuccess={({ user }) => signIn(user)}
        onNavigateLogin={() => void navigate('/entrar')}
      />
    </Page>
  );
}

const sections = ['senha', 'dados', 'sessao', 'excluir', 'aparelhos'];

export function AccountPage() {
  const section = useParams().section!;
  const { source, signOut, deleted } = useSession();
  const navigate = useNavigate();
  /** Sair troca a fonte na hora; sem isto, a tela redirecionaria antes de ir ao início. */
  const [leaving, setLeaving] = useState(false);
  const back = (
    <Link className="link" to="/perfil">
      {copy().voltarAoPerfil}
    </Link>
  );
  // A privacidade vale por navegador: com ou sem conta.
  if (section === 'privacidade')
    return (
      <Page narrow>
        <PrivacyScreen />
        {source.signedIn && <Marketing key={source.owner} owner={source.owner} />}
        <LegalLinks />
        {back}
      </Page>
    );
  if (!sections.includes(section)) return <Navigate to="/perfil" replace />;
  if (!source.signedIn && !leaving) return <Navigate to="/entrar" replace />;
  const leave = (out = signOut) => {
    setLeaving(true);
    out();
    void navigate('/perfil');
  };
  return (
    <Page narrow>
      {section === 'senha' ? (
        <ChangePassword onChangePassword={api.changePassword} />
      ) : section === 'dados' ? (
        <ExportData onExport={api.exportAccount} />
      ) : section === 'aparelhos' ? (
        <DevicesScreen onLeft={() => leave()} />
      ) : section === 'sessao' ? (
        <SessionActions
          onLogout={api.logout}
          onLogoutAll={api.logoutAll}
          onSignedOut={() => leave()}
        />
      ) : (
        <DeleteAccount
          onDelete={(body) => api.deleteAccount(body, source.owner)}
          onDeleted={() => leave(() => deleted(source.owner))}
        />
      )}
      {back}
    </Page>
  );
}
