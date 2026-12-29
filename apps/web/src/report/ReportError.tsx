import { errorReportKindSchema, type CourseId, type ErrorReportKind } from '@fluengo/contracts';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiFailure } from '../api/client.ts';
import { useSession } from '../data/session.tsx';
import { copy } from '../language/messages/report.ts';
import { communityApi } from '../questions/communityApi.ts';
import { Modal } from '../questions/Modal.tsx';
import { uuid } from '../storage/guest.ts';
import './ReportError.css';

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

function errorMessage(error: unknown) {
  if (error instanceof ApiFailure) {
    if (error.code === 'RATE_LIMITED')
      return error.retryAfterSeconds !== undefined
        ? copy().muitasTentativasEm(error.retryAfterSeconds)
        : copy().muitasTentativas;
    if (error.kind === 'offline') return copy().semConexao;
  }
  return copy().naoDeuParaEnviar;
}

export interface ReportErrorProps {
  course: CourseId;
  lessonId: string;
  lessonVersion: string;
  /** Ausente no fim da lição. */
  stepId?: string;
}

export function ReportErrorButton({ course, lessonId, lessonVersion, stepId }: ReportErrorProps) {
  const { source } = useSession();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ErrorReportKind>('answer');
  const [note, setNote] = useState('');
  const [id, setId] = useState(() => uuid());
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const headingId = useId();
  const done = useRef<HTMLButtonElement>(null);
  /** Conteúdo do último envio: mudou o conteúdo, muda o id; repetido, mantém. */
  const lastContent = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (sent) done.current?.focus();
  }, [sent]);

  const close = () => {
    setOpen(false);
    if (sent) {
      setKind('answer');
      setNote('');
      setId(uuid());
      lastContent.current = undefined;
      setSent(false);
    }
    setError('');
  };

  async function send(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError('');
    const trimmed = note.trim();
    const content = `${kind}\n${trimmed}`;
    let sendId = id;
    if (lastContent.current !== undefined && lastContent.current !== content) {
      sendId = uuid();
      setId(sendId);
    }
    lastContent.current = content;
    const body = {
      id: sendId,
      course,
      lessonId,
      lessonVersion,
      ...(stepId ? { stepId } : {}),
      kind,
      ...(trimmed ? { note: trimmed } : {}),
    };
    const post = (owner: string) => communityApi.reportError(body, owner);
    try {
      try {
        await post(source.owner);
      } catch (failure) {
        // A conta antiga não vale mais, mas o aviso vale sem conta: tenta uma vez como visitante.
        if (
          failure instanceof ApiFailure &&
          (failure.code === 'UNAUTHENTICATED' || failure.code === 'ACCOUNT_CHANGED')
        ) {
          await post('guest');
        } else {
          throw failure;
        }
      }
      setSent(true);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button type="button" className="rp-trigger" onClick={() => setOpen(true)}>
        {copy().avisarErro}
      </button>
      {open && (
        <Modal labelledBy={headingId} className="rp-dialog" onClose={close}>
          <h2 id={headingId}>{copy().titulo}</h2>
          {sent ? (
            <>
              <p role="status">{copy().obrigado}</p>
              <div className="rp-actions">
                <button ref={done} type="button" className="btn primary" onClick={close}>
                  {copy().fechar}
                </button>
              </div>
            </>
          ) : (
            <form className="rp-form" onSubmit={send}>
              <p>{copy().instrucao}</p>
              <fieldset className="rp-fieldset">
                <legend>{copy().tipo}</legend>
                {errorReportKindSchema.options.map((option) => (
                  <label className="rp-option" key={option}>
                    <input
                      type="radio"
                      name={`${id}-kind`}
                      value={option}
                      checked={kind === option}
                      disabled={sending}
                      onChange={() => setKind(option)}
                    />
                    <span>{kindLabel(option)}</span>
                  </label>
                ))}
              </fieldset>
              <label className="rp-note">
                {copy().observacao}
                <textarea
                  maxLength={500}
                  rows={4}
                  value={note}
                  disabled={sending}
                  onChange={(event) => setNote(event.target.value.slice(0, 500))}
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <div className="rp-actions">
                <button type="button" className="link" onClick={close}>
                  {copy().fechar}
                </button>
                <button type="submit" className="btn primary" disabled={sending}>
                  {sending ? copy().enviando : copy().enviar}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
