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
}: {
  label: string;
  submitLabel: string;
  cancelLabel?: string;
  onCancel?: () => void;
  attempt: Attempt;
  action: (body: { id: string; text: string }) => Promise<T>;
  onSuccess: (value: T) => void;
}) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const idRef = useRef<string | null>(null);
  const triedRef = useRef<string | null>(null);
  const fieldId = useId();
  const hintId = useId();
  const countId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const text = draft.trim();
    if (text.length < 3) {
      setError(copy().textoMuitoCurto);
      return;
    }
    if (!idRef.current) idRef.current = uuid();
    const id = idRef.current;
    triedRef.current = text;
    setError('');
    setSending(true);
    const result = await attempt(() => action({ id, text }), setError);
    setSending(false);
    if (!result.ok) return;
    idRef.current = null;
    triedRef.current = null;
    setDraft('');
    onSuccess(result.value);
  }

  return (
    <form className="q-form" onSubmit={submit}>
      <label htmlFor={fieldId}>{label}</label>
      <textarea
        id={fieldId}
        maxLength={600}
        rows={3}
        value={draft}
        aria-describedby={`${hintId} ${countId}`}
        onChange={(event) => {
          const value = event.target.value.slice(0, 600);
          setDraft(value);
          setError('');
          if (triedRef.current !== null && value.trim() !== triedRef.current) {
            idRef.current = null;
            triedRef.current = null;
          }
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
            type="button"
            className="link"
            onClick={() => setConfirming(false)}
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
            {reasons.map((item) => (
              <label className="q-option" key={item}>
                <input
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
        <button type="button" className="link" onClick={() => setReporting(true)}>
          {copy().denunciar}
        </button>
      )}
      {post.mine && (
        <button type="button" className="link" onClick={() => setConfirming(true)}>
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
  onQuestion: (question: QuestionPost) => void;
  onDeleted: () => void;
  onStatus: (message: string) => void;
}) {
  const [replying, setReplying] = useState(false);
  const titleId = useId();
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
                onQuestion({
                  ...question,
                  answers: question.answers.map((item) => (item.id === helped.id ? helped : item)),
                })
              }
              onDeleted={() =>
                onQuestion({
                  ...question,
                  answers: question.answers.filter((item) => item.id !== answer.id),
                })
              }
              onStatus={onStatus}
            />
          ))}
        </ul>
        {replying ? (
          <TextForm
            label={copy().suaResposta}
            submitLabel={copy().enviarResposta}
            cancelLabel={copy().cancelar}
            onCancel={() => setReplying(false)}
            attempt={attempt}
            action={(body) => communityApi.reply(question.id, body, owner)}
            onSuccess={(answer) => {
              onQuestion({ ...question, answers: [...question.answers, answer] });
              setReplying(false);
              onStatus(copy().respostaPublicada);
            }}
          />
        ) : (
          <button type="button" className="link" onClick={() => setReplying(true)}>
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
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [reload, setReload] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState('');
  const [status, setStatus] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);

  useEffect(() => {
    let live = true;
    setState('loading');
    setMoreError('');
    communityApi.questions(lessonId).then(
      (data) => {
        if (!live) return;
        setQuestions(data.questions);
        setMore(data.more);
        setState('ready');
      },
      () => {
        if (live) setState('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [lessonId, reload, source.owner]);

  const goLogin = () => {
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
    } catch {
      setMoreError(copy().naoDeuParaCarregar);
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
      <div className="q-ask">
        <TextForm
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
                onQuestion={(next) =>
                  setQuestions((list) => list.map((item) => (item.id === next.id ? next : item)))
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
