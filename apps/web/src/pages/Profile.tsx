import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ChangePassword } from '../account/ChangePassword.tsx';
import { DeleteAccount } from '../account/DeleteAccount.tsx';
import { ExportData } from '../account/ExportData.tsx';
import { Login } from '../account/Login.tsx';
import { PasswordReset } from '../account/PasswordReset.tsx';
import { Register, type VisitorProgressState } from '../account/Register.tsx';
import { SessionActions } from '../account/SessionActions.tsx';
import { api } from '../api/client.ts';
import { sendDeviceProgress } from '../data/sendDeviceProgress.ts';
import { useSession } from '../data/session.tsx';
import { codeRequest } from '../storage/codeRequest.ts';
import { guestStore } from '../storage/guest.ts';
import { Icon } from '../ui/Icon.tsx';
import { Page } from '../ui/Page.tsx';
import { Title } from '../ui/Title.tsx';
import { UnsentNotice } from './UnsentNotice.tsx';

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

export function ProfilePage() {
  const { source, user } = useSession();
  return (
    <Page narrow>
      <Title>Perfil</Title>
      {/* A tela de progresso (tarefa 029) entra aqui. */}
      {source.signedIn ? (
        <>
          <p>{user ? `Você entrou como ${user.email}.` : 'Você está na sua conta.'}</p>
          <UnsentNotice />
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
      )}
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
  const [progress, setProgress] = useState<VisitorProgressState>();
  return (
    <Page narrow>
      <Register
        onRequestCode={api.requestRegistration}
        onConfirm={api.confirmRegistration}
        initialRequest={initial}
        onRequestChange={pending.save}
        {...(progress && { progressState: progress })}
        onSuccess={({ user }) => {
          signIn(user);
          if (!guestStore.unsent()) return;
          setProgress('sending');
          void sendDeviceProgress().then(setProgress, () => setProgress('failed'));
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
