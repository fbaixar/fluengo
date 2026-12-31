// Convite para criar conta no lugar do que o visitante não alcança. A regra é de learning
// (`guestLessonIds`), e o servidor recusa o mesmo que estas telas.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client.ts';
import { useSession } from '../data/session.tsx';
import { copy } from '../language/messages/invite.ts';
import { Flui } from '../ui/Flui.tsx';
import waving from '../assets/flui-acenando.webp';
import { Icon } from '../ui/Icon.tsx';
import { Page } from '../ui/Page.tsx';
import { Title } from '../ui/Title.tsx';

const dismissedKey = 'fluengo.invite.dismissed';

export function GuestInvite() {
  const { source, signIn } = useSession();
  // So convida depois de confirmar que nao ha sessao guardada so no cookie.
  const [visitor, setVisitor] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(dismissedKey) === '1';
    } catch {
      return false;
    }
  });
  const hidden = source.signedIn || dismissed;
  useEffect(() => {
    if (hidden) return;
    let gone = false;
    api.session().then(
      ({ user }) => {
        if (gone) return;
        if (user) signIn(user);
        else setVisitor(true);
      },
      // Sem resposta nao da para saber quem e (nem criar conta): nao convida.
      () => {},
    );
    return () => void (gone = true);
  }, [hidden]);
  if (hidden || !visitor) return null;

  function dismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(dismissedKey, '1');
    } catch {
      // Sem armazenamento, vale enquanto a tela estiver aberta.
    }
  }

  return (
    <aside className="guest-invite" aria-label={copy().conviteGratis}>
      <img src={waving} alt="" />
      <div>
        <p>{copy().beneficio}</p>
        <Link className="btn primary" to="/criar-conta">
          {copy().conviteGratis}
        </Link>
      </div>
      <button type="button" aria-label={copy().fecharConvite} onClick={dismiss}>
        <Icon name="close" />
      </button>
    </aside>
  );
}

const invites = {
  lesson: () => [copy().licaoTitulo, copy().licaoTexto, copy().voltarTrilha],
  story: () => [copy().historiaTitulo, copy().historiaTexto, copy().voltarHistorias],
  review: () => [copy().revisaoTitulo, copy().revisaoTexto, copy().voltarPraticar],
  call: () => [copy().conversaTitulo, copy().conversaTexto, copy().voltarPraticar],
} as const;

export function Invite({ to, back }: { to: keyof typeof invites; back: string }) {
  const [title, text, backLabel] = invites[to]();
  const { signIn } = useSession();
  useEffect(() => {
    // O navegador pode ter perdido a lembrança da conta e guardado a sessão: aí não há convite.
    let gone = false;
    api.session().then(
      ({ user }) => {
        if (user && !gone) signIn(user);
      },
      () => {},
    );
    return () => void (gone = true);
    // Só ao abrir o convite.
  }, []);
  return (
    <Page narrow nav={false}>
      <Title>{title}</Title>
      <div className="speech">
        <Flui pose="acenando" />
        <div className="bubble">{text}</div>
      </div>
      <Link className="btn primary" to="/criar-conta">
        {copy().criarConta}
      </Link>
      <Link className="btn" to="/entrar">
        {copy().jaTenho}
      </Link>
      <Link className="link" to={back}>
        {backLabel}
      </Link>
    </Page>
  );
}
