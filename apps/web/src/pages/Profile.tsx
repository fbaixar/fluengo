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
import { useSession } from '../data/session.tsx';
import { useSynced, useSyncState } from '../data/useSync.ts';
import { isCourseForAudience } from '../language/language.ts';
import { useLanguage } from '../language/LanguageProvider.tsx';
import { LanguageSwitch } from '../language/LanguageSwitch.tsx';
import { codeRequest } from '../storage/codeRequest.ts';
import { guestStore } from '../storage/guest.ts';
import { Icon } from '../ui/Icon.tsx';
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
  const { source, user } = useSession();
  return source.signedIn ? (
    <>
      <p>{user ? `Você entrou como ${user.email}.` : 'Você está na sua conta.'}</p>
      <div className="list">
        <Row to="/perfil/senha" title="Trocar senha" text="Com a senha atual." />
        <Row to="/perfil/dados" title="Baixar meus dados" text="Um arquivo com tudo." />
        <Row to="/perfil/sessao" title="Sair" text="Deste aparelho ou de todos." />
        <Row to="/perfil/excluir" title="Excluir conta" text="Apaga tudo, sem volta." />
      </div>
    </>
  ) : (
    <>
      <p>Seu progresso está guardado neste aparelho.</p>
      <div className="list">
        <Row to="/criar-conta" title="Criar conta" text="Para guardar seu progresso." />
        <Row to="/entrar" title="Entrar" text="Já tenho uma conta." />
      </div>
    </>
  );
}

function ProfileWithCourse({ course, detail }: { course: CourseId; detail: CourseDetail }) {
  const { source } = useSession();
  const navigate = useNavigate();
  const { locale, setLocale } = useLanguage();
  const { resource, retry, refresh } = useResource(`profile:${source.owner}:${course}`, () =>
    source.summary(detail),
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
          <h2>Conta</h2>
        </>
      ) : resource.status === 'loading' ? (
        <Loading />
      ) : (
        <>
          <Title>Perfil</Title>
          <p role="alert">
            Não deu para carregar o progresso agora.{' '}
            <button type="button" className="link" onClick={retry}>
              Tentar de novo
            </button>
          </p>
          <LanguageSwitch current={locale ?? 'pt-BR'} onChange={changeLanguage} />
        </>
      )}
      <Account />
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
        <Title>Perfil</Title>
        <p role="alert">
          Não deu para carregar o progresso agora.{' '}
          <button type="button" className="link" onClick={access.retry}>
            Tentar de novo
          </button>
        </p>
        <Account />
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
      <Title>Perfil</Title>
      <LanguageSwitch current={locale ?? 'pt-BR'} onChange={changeLanguage} />
      <Account />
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
  return (
    <Page narrow>
      <Register
        onRequestCode={api.requestRegistration}
        onConfirm={api.confirmRegistration}
        initialRequest={initial}
        onRequestChange={pending.save}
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

const sections = ['senha', 'dados', 'sessao', 'excluir'];

export function AccountPage() {
  const section = useParams().section!;
  const { source, signOut } = useSession();
  const navigate = useNavigate();
  /** Sair troca a fonte na hora; sem isto, a tela redirecionaria antes de ir ao início. */
  const [leaving, setLeaving] = useState(false);
  if (!sections.includes(section)) return <Navigate to="/perfil" replace />;
  if (!source.signedIn && !leaving) return <Navigate to="/entrar" replace />;
  const leave = () => {
    setLeaving(true);
    signOut();
    void navigate('/perfil');
  };
  return (
    <Page narrow>
      {section === 'senha' ? (
        <ChangePassword onChangePassword={api.changePassword} />
      ) : section === 'dados' ? (
        <ExportData onExport={api.exportAccount} />
      ) : section === 'sessao' ? (
        <SessionActions onLogout={api.logout} onLogoutAll={api.logoutAll} onSignedOut={leave} />
      ) : (
        <DeleteAccount onDelete={api.deleteAccount} onDeleted={leave} />
      )}
      <Link className="link" to="/perfil">
        Voltar ao perfil
      </Link>
    </Page>
  );
}
