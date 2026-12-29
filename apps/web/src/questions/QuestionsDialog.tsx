// Dúvidas da lição: lista, pergunta, resposta, "Me ajudou", apagar e denunciar.
import type { AnswerPost, PostReportReason, QuestionPost } from '@fluengo/contracts';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiFailure } from '../api/client.ts';
import { PersonBadge } from '../community/Person.tsx';
import { useSession } from '../data/session.tsx';
import { formatDate } from '../language/locale.ts';
import { copy } from '../language/messages/questions.ts';
import { uuid } from '../storage/guest.ts';
import { communityApi } from './communityApi.ts';
import { Modal } from './Modal.tsx';
import './QuestionsDialog.css';

type Outcome<T> = { ok: true; value: T } | { ok: false };
type Attempt = <T>(
  action: () => Promise<T>,
  onError: (message: string) => void,
) => Promise<Outcome<T>>;

const reasons: PostReportReason[] = ['offensive', 'personal-data', 'spam', 'wrong', 'other'];

const draftPrefix = 'fluengo.questions.draft.v1';
function draftKey(owner: string, kind: 'question' | 'answer', target: string) {
  return `${draftPrefix}.${encodeURIComponent(owner)}.${kind}.${encodeURIComponent(target)}`;
}
function readDraft(key: string) {
  try {
    return sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function saveDraft(key: string, value: string) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    // Sem armazenamento, o rascunho fica só enquanto a tela estiver aberta.
  }
}

/**
 * Envios sem resposta, por texto: o mesmo texto vai sempre com o mesmo id, mesmo depois de mudar
 * e desfazer a mudança ou de fechar e reabrir o diálogo.
 */
const sentKey = (key: string) => `${key}.sent`;
function readSent(key: string): Map<string, string> {
  try {
    const saved: unknown = JSON.parse(readDraft(sentKey(key)) || '[]');
    if (!Array.isArray(saved)) return new Map();
    return new Map(
      saved.filter(
        (item): item is [string, string] =>
          Array.isArray(item) &&
          item.length === 2 &&
          item.every((part) => typeof part === 'string'),
      ),
    );
  } catch {
    return new Map();
  }
}
function saveSent(key: string, sent: Map<string, string>) {
  saveDraft(sentKey(key), sent.size > 0 ? JSON.stringify([...sent]) : '');
}
/** Publicado: limpa só o que foi enviado; o que já foi reescrito em outra abertura fica. */
function clearSent(key: string, text: string) {
  const sent = readSent(key);
  sent.delete(text);
  saveSent(key, sent);
  if (readDraft(key).trim() === text) saveDraft(key, '');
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

function failureMessage(error: unknown) {
  if (error instanceof ApiFailure) {
    if (error.code === 'POST_REFUSED') return error.message;
    if (error.code === 'RATE_LIMITED')
      return error.retryAfterSeconds !== undefined
        ? copy().muitasTentativasEm(error.retryAfterSeconds)
        : copy().muitasTentativas;
    if (error.kind === 'offline') return copy().semConexao;
  }
  return copy().naoDeuParaEnviar;
}

function TextForm<T>({
  label,
  submitLabel,
  cancelLabel,
  onCancel,
  attempt,
  action,
  onSuccess,
  draftKey,
  focusOnMount = false,
}: {
  label: string;
  submitLabel: string;
  cancelLabel?: string;
  onCancel?: () => void;
  attempt: Attempt;
  action: (body: { id: string; text: string }) => Promise<T>;
  onSuccess: (value: T) => void;
  draftKey: string;
  focusOnMount?: boolean;
}) {
  const [draft, setDraft] = useState(() => readDraft(draftKey));
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent] = useState(() => readSent(draftKey));
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const hintId = useId();
  const countId = useId();

  useEffect(() => {
    if (focusOnMount) fieldRef.current?.focus();
  }, [focusOnMount]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const text = draft.trim();
    if (text.length < 3) {
      setError(copy().textoMuitoCurto);
      return;
    }
    const id = sent.get(text) ?? uuid();
    sent.set(text, id);
    saveSent(draftKey, sent);
    setError('');
    setSending(true);
    const result = await attempt(() => action({ id, text }), setError);
    setSending(false);
    if (!result.ok) return;
    sent.delete(text);
    clearSent(draftKey, text);
    setDraft('');
    onSuccess(result.value);
  }

  return (
    <form className="q-form" onSubmit={submit}>
      <label htmlFor={fieldId}>{label}</label>
      <textarea
        ref={fieldRef}
        id={fieldId}
        maxLength={600}
        rows={3}
        value={draft}
        disabled={sending}
        aria-describedby={`${hintId} ${countId}`}
        onChange={(event) => {
          const value = event.target.value.slice(0, 600);
          setDraft(value);
          saveDraft(draftKey, value);
          setError('');
        }}
      />
      <div className="q-hint">
        <span id={hintId}>{copy().avisoTexto}</span>
        <span id={countId} aria-live="polite">
          {copy().contador(draft.length)}
        </span>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="q-form-actions">
        {onCancel && (
          <button type="button" className="link" onClick={onCancel} disabled={sending}>
            {cancelLabel ?? copy().cancelar}
          </button>
        )}
        <button type="submit" className="btn primary" disabled={sending}>
          {sending ? copy().enviando : submitLabel}
        </button>
      </div>
    </form>
  );
}

function PostControls({
  post,
  kind,
  owner,
  attempt,
  onDeleted,
  onStatus,
}: {
  post: { id: string; mine: boolean };
  kind: 'question' | 'answer';
  owner: string;
  attempt: Attempt;
  onDeleted: () => void;
  onStatus: (message: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<PostReportReason | ''>('');
  const [reportError, setReportError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [busy, setBusy] = useState(false);
  const reasonName = useId();
  const reportButton = useRef<HTMLButtonElement>(null);
  const firstReason = useRef<HTMLInputElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (reporting) firstReason.current?.focus();
  }, [reporting]);

  useEffect(() => {
    if (confirming) keepButton.current?.focus();
  }, [confirming]);

  useEffect(() => {
    if (!reporting && !confirming && returnFocus.current) {
      returnFocus.current = false;
      (reportButton.current ?? deleteButton.current)?.focus();
    }
  }, [reporting, confirming]);

  async function remove() {
    if (busy) return;
    setBusy(true);
    setDeleteError('');
    const result = await attempt(() => communityApi.deletePost(post.id, owner), setDeleteError);
    if (result.ok) {
      onStatus(kind === 'question' ? copy().duvidaApagada : copy().respostaApagada);
      onDeleted();
    }
    setBusy(false);
  }

  async function report(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!reason) {
      setReportError(copy().escolhaMotivo);
      return;
    }
    setBusy(true);
    setReportError('');
    const result = await attempt(
      () => communityApi.reportPost(post.id, reason, owner),
      setReportError,
    );
    setBusy(false);
    if (!result.ok) return;
    returnFocus.current = true;
    setReporting(false);
    setReason('');
    onStatus(copy().denunciaEnviada);
  }

  if (confirming) {
    return (
      <div className="q-actions">
        <div className="q-confirm" role="group">
          <p>
            {kind === 'question' ? copy().confirmarApagarDuvida : copy().confirmarApagarResposta}
          </p>
          {deleteError && <p role="alert">{deleteError}</p>}
          <button
            ref={keepButton}
            type="button"
            className="link"
            onClick={() => {
              returnFocus.current = true;
              setConfirming(false);
            }}
            disabled={busy}
          >
            {copy().cancelar}
          </button>
          <button type="button" className="btn q-danger" onClick={remove} disabled={busy}>
            {copy().apagar}
          </button>
        </div>
      </div>
    );
  }

  if (reporting) {
    return (
      <div className="q-actions">
        <form className="q-report" onSubmit={report}>
          <fieldset className="q-fieldset">
            <legend>{copy().motivo}</legend>
            {reasons.map((item, index) => (
              <label className="q-option" key={item}>
                <input
                  ref={index === 0 ? firstReason : undefined}
                  type="radio"
                  name={reasonName}
                  value={item}
                  checked={reason === item}
                  onChange={() => {
                    setReason(item);
                    setReportError('');
                  }}
                />
                <span>{reasonLabel(item)}</span>
              </label>
            ))}
          </fieldset>
          {reportError && <p role="alert">{reportError}</p>}
          <div className="q-form-actions">
            <button
              type="button"
              className="link"
              onClick={() => {
                returnFocus.current = true;
                setReporting(false);
                setReportError('');
              }}
              disabled={busy}
            >
              {copy().cancelar}
            </button>
            <button type="submit" className="btn" disabled={busy}>
              {copy().enviarDenuncia}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="q-actions">
      {deleteError && <p role="alert">{deleteError}</p>}
      {!post.mine && (
        <button
          ref={reportButton}
          type="button"
          className="link"
          onClick={() => setReporting(true)}
        >
          {copy().denunciar}
        </button>
      )}
      {post.mine && (
        <button
          ref={deleteButton}
          type="button"
          className="link"
          onClick={() => setConfirming(true)}
        >
          {copy().apagar}
        </button>
      )}
    </div>
  );
}

function AnswerItem({
  question,
  answer,
  owner,
  attempt,
  onHelped,
  onDeleted,
  onStatus,
}: {
  question: QuestionPost;
  answer: AnswerPost;
  owner: string;
  attempt: Attempt;
  onHelped: (answer: AnswerPost) => void;
  onDeleted: () => void;
  onStatus: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function help() {
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await attempt(() => communityApi.markHelped(answer.id, owner), setError);
    setBusy(false);
    if (!result.ok) return;
    onHelped(result.value.answer);
    onStatus(copy().ajudouRegistrado);
  }

  return (
    <li className="q-answer">
      <div className="q-head">
        <PersonBadge person={answer.author} />
        <time dateTime={answer.createdAt}>{formatDate(new Date(answer.createdAt))}</time>
      </div>
      <p className="q-text">{answer.text}</p>
      <div className="q-answer-actions">
        {answer.helped && <span className="q-helped">{copy().ajudou}</span>}
        {question.mine && !answer.mine && !answer.helped && (
          <button type="button" className="link" onClick={help} disabled={busy}>
            {copy().meAjudou}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <PostControls
        post={answer}
        kind="answer"
        owner={owner}
        attempt={attempt}
        onDeleted={onDeleted}
        onStatus={onStatus}
      />
    </li>
  );
}

function QuestionCard({
  question,
  owner,
  attempt,
  onQuestion,
  onDeleted,
  onStatus,
}: {
  question: QuestionPost;
  owner: string;
  attempt: Attempt;
  onQuestion: (change: (question: QuestionPost) => QuestionPost) => void;
  onDeleted: () => void;
  onStatus: (message: string) => void;
}) {
  const [replying, setReplying] = useState(false);
  const titleId = useId();
  const replyButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const answerDraftKey = draftKey(owner, 'answer', question.id);

  useEffect(() => {
    if (!replying && returnFocus.current) {
      returnFocus.current = false;
      replyButton.current?.focus();
    }
  }, [replying]);

  return (
    <li className="q-item" aria-labelledby={titleId}>
      <div className="q-head">
        <PersonBadge person={question.author} />
        <time dateTime={question.createdAt}>{formatDate(new Date(question.createdAt))}</time>
      </div>
      <p className="q-text" id={titleId}>
        {question.text}
      </p>
      <PostControls
        post={question}
        kind="question"
        owner={owner}
        attempt={attempt}
        onDeleted={onDeleted}
        onStatus={onStatus}
      />
      <div className="q-answers">
        <h3>{copy().respostas(question.answers.length)}</h3>
        {question.answers.length === 0 && <p className="q-muted">{copy().nenhumaResposta}</p>}
        <ul className="q-answer-list">
          {question.answers.map((answer) => (
            <AnswerItem
              key={answer.id}
              question={question}
              answer={answer}
              owner={owner}
              attempt={attempt}
              onHelped={(helped) =>
                onQuestion((current) => ({
                  ...current,
                  answers: current.answers.map((item) => (item.id === helped.id ? helped : item)),
                }))
              }
              onDeleted={() =>
                onQuestion((current) => ({
                  ...current,
                  answers: current.answers.filter((item) => item.id !== answer.id),
                }))
              }
              onStatus={onStatus}
            />
          ))}
        </ul>
        {replying ? (
          <TextForm
            key={answerDraftKey}
            draftKey={answerDraftKey}
            focusOnMount
            label={copy().suaResposta}
            submitLabel={copy().enviarResposta}
            cancelLabel={copy().cancelar}
            onCancel={() => {
              returnFocus.current = true;
              setReplying(false);
            }}
            attempt={attempt}
            action={(body) => communityApi.reply(question.id, body, owner)}
            onSuccess={(answer) => {
              onQuestion((current) => ({
                ...current,
                answers: [...current.answers.filter((item) => item.id !== answer.id), answer],
              }));
              returnFocus.current = true;
              setReplying(false);
              onStatus(copy().respostaPublicada);
            }}
          />
        ) : (
          <button
            ref={replyButton}
            type="button"
            className="link"
            onClick={() => setReplying(true)}
          >
            {copy().responder}
          </button>
        )}
      </div>
    </li>
  );
}

function CommunityInvite({
  owner,
  onClose,
  onDone,
  onUnauthenticated,
}: {
  owner: string;
  onClose: () => void;
  onDone: () => void;
  onUnauthenticated: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const headingId = useId();

  async function accept() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const profile = await communityApi.profile();
      await communityApi.setProfile({ country: profile.country, community: true }, owner);
      onDone();
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.code === 'UNAUTHENTICATED') {
        onUnauthenticated();
        return;
      }
      if (failure instanceof ApiFailure && failure.code === 'RATE_LIMITED')
        setError(
          failure.retryAfterSeconds !== undefined
            ? copy().muitasTentativasEm(failure.retryAfterSeconds)
            : copy().muitasTentativas,
        );
      else if (failure instanceof ApiFailure && failure.kind === 'offline')
        setError(copy().semConexao);
      else setError(copy().comunidadeErro);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal labelledBy={headingId} className="q-invite" onClose={onClose}>
      <h2 id={headingId}>{copy().comunidadeTitulo}</h2>
      <p>{copy().comunidadeTexto}</p>
      {error && <p role="alert">{error}</p>}
      <div className="q-form-actions">
        <button type="button" className="link" onClick={onClose} disabled={busy}>
          {copy().comunidadeAgoraNao}
        </button>
        <button type="button" className="btn primary" onClick={accept} disabled={busy}>
          {busy ? copy().salvando : copy().comunidadeAceitar}
        </button>
      </div>
    </Modal>
  );
}

export function QuestionsDialog({
  lessonId,
  lessonTitle,
  onClose,
}: {
  lessonId: string;
  lessonTitle?: string;
  onClose: () => void;
}) {
  const { source } = useSession();
  const navigate = useNavigate();
  const headingId = useId();
  const [questions, setQuestions] = useState<QuestionPost[]>([]);
  const [more, setMore] = useState(false);
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'auth'>('loading');
  const [reload, setReload] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState('');
  const [status, setStatus] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const shown = useRef('');
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    const wanted = JSON.stringify([source.owner, lessonId]);
    if (shown.current !== wanted) setQuestions([]);
    shown.current = wanted;
    setState('loading');
    setMoreError('');
    communityApi.questions(lessonId).then(
      (data) => {
        if (!live) return;
        // O que foi publicado enquanto a lista vinha continua no topo.
        setQuestions((list) => {
          const known = new Set(data.questions.map((item) => item.id));
          return [...list.filter((item) => !known.has(item.id)), ...data.questions];
        });
        setMore(data.more);
        setState('ready');
      },
      (error) => {
        if (!live) return;
        setState(
          error instanceof ApiFailure && error.code === 'UNAUTHENTICATED' ? 'auth' : 'failed',
        );
      },
    );
    return () => {
      live = false;
    };
  }, [lessonId, reload, source.owner]);

  const goLogin = () => {
    // Fechado antes da resposta: a pessoa já está em outra coisa.
    if (!open.current) return;
    onClose();
    void navigate('/entrar');
  };

  async function attempt<T>(
    action: () => Promise<T>,
    onError: (message: string) => void,
  ): Promise<Outcome<T>> {
    try {
      return { ok: true, value: await action() };
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'UNAUTHENTICATED') {
        goLogin();
        return { ok: false };
      }
      if (error instanceof ApiFailure && error.code === 'COMMUNITY_REQUIRED') {
        setInviteOpen(true);
        return { ok: false };
      }
      onError(failureMessage(error));
      return { ok: false };
    }
  }

  async function loadMore() {
    const last = questions[questions.length - 1];
    if (loadingMore || !last) return;
    setLoadingMore(true);
    setMoreError('');
    try {
      const data = await communityApi.questions(lessonId, last.id);
      setQuestions((list) => {
        const seen = new Set(list.map((item) => item.id));
        return [...list, ...data.questions.filter((item) => !seen.has(item.id))];
      });
      setMore(data.more);
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'UNAUTHENTICATED') setState('auth');
      else setMoreError(copy().naoDeuParaCarregar);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <Modal labelledBy={headingId} className="q-dialog" onClose={onClose}>
      <div className="q-header">
        <div>
          <h2 id={headingId}>{copy().duvidasDaLicao}</h2>
          {lessonTitle && <p className="q-lesson">{lessonTitle}</p>}
        </div>
        <button type="button" className="link" onClick={onClose}>
          {copy().fechar}
        </button>
      </div>
      <p className="q-xp">{copy().quemAjudaGanhaXp}</p>
      {status && <p role="status">{status}</p>}
      {state === 'auth' ? (
        <div className="q-auth">
          <h3>{copy().semContaTitulo}</h3>
          <p>{copy().semContaTexto}</p>
          <button type="button" className="btn primary" onClick={goLogin}>
            {copy().entrar}
          </button>
        </div>
      ) : (
        <div className="q-ask">
          <TextForm
            key={draftKey(source.owner, 'question', lessonId)}
            draftKey={draftKey(source.owner, 'question', lessonId)}
            label={copy().suaDuvida}
            submitLabel={copy().perguntar}
            attempt={attempt}
            action={(body) => communityApi.askQuestion(lessonId, body, source.owner)}
            onSuccess={(created) => {
              setQuestions((list) => [created, ...list.filter((item) => item.id !== created.id)]);
              setStatus(copy().duvidaPublicada);
            }}
          />
        </div>
      )}
      {state === 'loading' && <p role="status">{copy().carregando}</p>}
      {state === 'failed' && (
        <div role="alert">
          <p>{copy().naoDeuParaCarregar}</p>
          <button type="button" className="link" onClick={() => setReload((n) => n + 1)}>
            {copy().tentarDeNovo}
          </button>
        </div>
      )}
      {state === 'ready' &&
        (questions.length === 0 ? (
          <p className="q-muted">{copy().semDuvidas}</p>
        ) : (
          <ul className="q-list">
            {questions.map((question) => (
              <QuestionCard
                key={question.id}
                question={question}
                owner={source.owner}
                attempt={attempt}
                onQuestion={(change) =>
                  setQuestions((list) =>
                    list.map((item) => (item.id === question.id ? change(item) : item)),
                  )
                }
                onDeleted={() =>
                  setQuestions((list) => list.filter((item) => item.id !== question.id))
                }
                onStatus={(message) => setStatus(message)}
              />
            ))}
          </ul>
        ))}
      {state === 'ready' && more && (
        <button
          type="button"
          className="btn"
          onClick={() => void loadMore()}
          disabled={loadingMore}
        >
          {loadingMore ? copy().carregando : copy().verMais}
        </button>
      )}
      {moreError && <p role="alert">{moreError}</p>}
      {inviteOpen && (
        <CommunityInvite
          owner={source.owner}
          onClose={() => setInviteOpen(false)}
          onDone={() => {
            setInviteOpen(false);
            setStatus(copy().comunidadeAtivada);
          }}
          onUnauthenticated={goLogin}
        />
      )}
    </Modal>
  );
}
