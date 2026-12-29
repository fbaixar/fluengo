// Painel: avisos de erro para fechar e mensagens denunciadas para manter ou remover.
import type { AdminQueueResponse, ErrorReportKind, PostReportReason } from '@fluengo/contracts';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiFailure } from '../api/client.ts';
import { useSession } from '../data/session.tsx';
import { formatDate } from '../language/locale.ts';
import { copy } from '../language/messages/admin.ts';
import { communityApi } from '../questions/communityApi.ts';
import '../questions/QuestionsDialog.css';
import { Page } from '../ui/Page.tsx';
import { Failure } from '../ui/States.tsx';
import { Title } from '../ui/Title.tsx';

function kindLabel(kind: ErrorReportKind) {
  const text = copy();
  switch (kind) {
    case 'answer':
      return text.tipoResposta;
    case 'translation':
      return text.tipoTraducao;
    case 'audio':
      return text.tipoAudio;
    case 'text':
      return text.tipoTexto;
    case 'other':
      return text.tipoOutro;
  }
}

function reasonLabel(reason: PostReportReason) {
  const text = copy();
  switch (reason) {
    case 'offensive':
      return text.motivoOfensiva;
    case 'personal-data':
      return text.motivoDadosPessoais;
    case 'spam':
      return text.motivoSpam;
    case 'wrong':
      return text.motivoErrada;
    case 'other':
      return text.motivoOutro;
  }
}

function actionError(error: unknown, fallback: string) {
  if (error instanceof ApiFailure) {
    if (error.kind === 'offline') return copy().semConexao;
    if (error.code === 'RATE_LIMITED') return copy().muitasTentativas;
  }
  return fallback;
}

function AdminQueue({ owner }: { owner: string }) {
  const [queue, setQueue] = useState<AdminQueueResponse>();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [reload, setReload] = useState(0);
  const [expired, setExpired] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [closing, setClosing] = useState<string>();
  const [busyPost, setBusyPost] = useState<string>();
  const [confirmRemove, setConfirmRemove] = useState<string>();
  const busy = closing !== undefined || busyPost !== undefined;

  useEffect(() => {
    let live = true;
    setState('loading');
    communityApi.adminQueue().then(
      (data) => {
        if (!live) return;
        setExpired(false);
        setQueue(data);
        setState('ready');
      },
      (failure: unknown) => {
        if (!live) return;
        setExpired(failure instanceof ApiFailure && failure.code === 'UNAUTHENTICATED');
        setState('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [reload]);

  function unauthenticated(failure: unknown) {
    if (failure instanceof ApiFailure && failure.code === 'UNAUTHENTICATED') {
      setNeedsLogin(true);
      setError(copy().sessaoVencida);
      return true;
    }
    return false;
  }

  async function closeError(id: string) {
    if (busy) return;
    setClosing(id);
    setStatus('');
    setError('');
    setNeedsLogin(false);
    try {
      await communityApi.adminCloseError(id, owner);
      setQueue((current) =>
        current ? { ...current, errors: current.errors.filter((item) => item.id !== id) } : current,
      );
      setStatus(copy().avisoFechado);
    } catch (failure) {
      if (unauthenticated(failure)) return;
      setError(actionError(failure, copy().naoDeuParaFechar));
    } finally {
      setClosing(undefined);
    }
  }

  async function actPost(post: AdminQueueResponse['posts'][number], action: 'keep' | 'remove') {
    const { id } = post;
    if (busy) return;
    setBusyPost(id);
    setStatus('');
    setError('');
    setNeedsLogin(false);
    try {
      await communityApi.adminPost(post, action, owner);
      setQueue((current) =>
        current ? { ...current, posts: current.posts.filter((item) => item.id !== id) } : current,
      );
      setStatus(action === 'keep' ? copy().mantida : copy().removida);
      setConfirmRemove(undefined);
    } catch (failure) {
      if (unauthenticated(failure)) return;
      setError(actionError(failure, copy().naoDeuParaAplicar));
    } finally {
      setBusyPost(undefined);
    }
  }

  if (state === 'loading') {
    return (
      <Page narrow>
        <Title>{copy().titulo}</Title>
        <p role="status">{copy().carregando}</p>
      </Page>
    );
  }

  if (state === 'failed' || !queue) {
    return (
      <Page narrow>
        <Title>{copy().titulo}</Title>
        {expired ? (
          <p role="alert">
            {copy().sessaoVencida}{' '}
            <Link className="link" to="/entrar">
              {copy().entrarDeNovo}
            </Link>
          </p>
        ) : (
          <div role="alert">
            <p>{copy().naoDeuParaCarregar}</p>
            <button type="button" className="link" onClick={() => setReload((n) => n + 1)}>
              {copy().tentarDeNovo}
            </button>
          </div>
        )}
      </Page>
    );
  }

  return (
    <Page narrow>
      <Title>{copy().titulo}</Title>
      {status && <p role="status">{status}</p>}
      {error && (
        <p role="alert">
          {error}
          {needsLogin && (
            <>
              {' '}
              <Link className="link" to="/entrar">
                {copy().entrarDeNovo}
              </Link>
            </>
          )}
        </p>
      )}
      <section aria-labelledby="admin-errors">
        <h2 id="admin-errors">{copy().avisos}</h2>
        {queue.errors.length === 0 ? (
          <p className="q-muted">{copy().semAvisos}</p>
        ) : (
          <ul className="q-list">
            {queue.errors.map((item) => (
              <li className="q-item" key={item.id}>
                <div className="q-head">
                  <span>
                    {item.course} · {item.lessonId}
                    {item.stepId ? ` · ${item.stepId}` : ''}
                  </span>
                  <time dateTime={item.createdAt}>{formatDate(new Date(item.createdAt))}</time>
                </div>
                <p className="q-text">
                  <strong>{kindLabel(item.kind)}</strong>
                  {item.outdated && <span> · {copy().desatualizada}</span>}
                </p>
                {item.note && <p className="q-text">{item.note}</p>}
                <div className="q-actions">
                  <Link className="link" to={`/curso/${item.course}/licao/${item.lessonId}`}>
                    {copy().abrirLicao}
                  </Link>
                  <button
                    type="button"
                    className="link"
                    onClick={() => void closeError(item.id)}
                    disabled={busy}
                  >
                    {copy().fecharAviso}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="admin-posts">
        <h2 id="admin-posts">{copy().mensagens}</h2>
        {queue.posts.length === 0 ? (
          <p className="q-muted">{copy().semMensagens}</p>
        ) : (
          <ul className="q-list">
            {queue.posts.map((item) => (
              <li className="q-item" key={item.id}>
                <div className="q-head">
                  <span>{item.lessonId}</span>
                  <time dateTime={item.createdAt}>{formatDate(new Date(item.createdAt))}</time>
                </div>
                <p className="q-text">{item.text}</p>
                {item.reasons.length > 0 && (
                  <p className="q-muted">
                    {copy().denuncias(item.reasons.length)}:{' '}
                    {item.reasons.map((reason) => reasonLabel(reason)).join(', ')}
                  </p>
                )}
                {item.hidden && <p className="q-muted">{copy().oculta}</p>}
                {confirmRemove === item.id ? (
                  <div className="q-confirm" role="group">
                    <p>{copy().confirmarRemover}</p>
                    <button
                      type="button"
                      className="link"
                      onClick={() => setConfirmRemove(undefined)}
                      disabled={busy}
                    >
                      {copy().cancelar}
                    </button>
                    <button
                      type="button"
                      className="btn q-danger"
                      onClick={() => void actPost(item, 'remove')}
                      disabled={busy}
                    >
                      {copy().remover}
                    </button>
                  </div>
                ) : (
                  <div className="q-actions">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => void actPost(item, 'keep')}
                      disabled={busy}
                    >
                      {copy().manter}
                    </button>
                    <button
                      type="button"
                      className="link"
                      onClick={() => setConfirmRemove(item.id)}
                      disabled={busy}
                    >
                      {copy().remover}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Page>
  );
}

export function AdminPage() {
  const { user, source } = useSession();
  if (user?.role !== 'admin') {
    return (
      <Page narrow nav={false}>
        <Failure kind="not-found" />
      </Page>
    );
  }
  return <AdminQueue owner={source.owner} />;
}
