import { copy } from '../language/messages/account.ts';
import { verificationCodePolicy, type SessionResponse } from '@fluengo/contracts';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { accountErrorMessage, failureFrom, serverFieldErrors } from './errors.ts';
import {
  CodeField,
  CodeValidity,
  EmailField,
  FormAlert,
  PasswordField,
  PrimaryButton,
  SecondaryButton,
  useAsyncAction,
  useCountdown,
  useFocusManager,
  useUniqueId,
  type CodeRequestState,
} from './shared.tsx';
import './Account.css';

export type CodeRequest = { email: string };
export type CodeRequested = {
  expiresInSeconds: typeof verificationCodePolicy.ttlSeconds;
  requestId: string;
};
export type CodeConfirmation = {
  requestId: string;
  email: string;
  code: string;
  password: string;
  client: 'web' | 'android';
};

/** Pedido que o aparelho pode guardar para retomar o segundo passo. */
export interface PendingCodeRequest {
  requestId: string;
  email: string;
  /** Instante de vencimento, em milissegundos desde a época. */
  deadline: number;
}

interface SchemaIssue {
  path: readonly unknown[];
}

export interface AccountSchemaLike<T> {
  safeParse(
    input: unknown,
  ): { success: true; data: T } | { success: false; error: { issues: readonly SchemaIssue[] } };
}

export interface CodeFlowTexts {
  idPrefix: string;
  headings: { email: string; code: string; done: string };
  leads: { email: string; code: (email: string) => ReactNode };
  notes?: { code?: string | undefined };
  passwordLabel: string;
  passwordHint: string;
  buttons: {
    email: string;
    emailPending: string;
    code: string;
    codePending: string;
    resend: string;
    resendPending: string;
    back: string;
  };
  nav?: { prompt: string; action: string };
  resendStatus: string;
  fieldMessages: { email: string; code: string; password: string };
}

export interface CodeFlowProps {
  texts: CodeFlowTexts;
  requestSchema: AccountSchemaLike<CodeRequest>;
  confirmSchema: AccountSchemaLike<CodeConfirmation>;
  onRequestCode: (request: CodeRequest) => Promise<CodeRequested>;
  onConfirm: (request: CodeConfirmation) => Promise<SessionResponse>;
  onSuccess?: ((session: SessionResponse) => void) | undefined;
  onNavigateLogin?: (() => void) | undefined;
  client?: 'web' | 'android';
  initialRequest?: PendingCodeRequest | null | undefined;
  onRequestChange?: ((request: PendingCodeRequest | null) => void) | undefined;
  /** Campos extras do passo do código (por exemplo, país e comunidade no cadastro). */
  codeExtra?: ((pending: boolean) => ReactNode) | undefined;
  /** Confere os campos extras antes de gastar o código; `false` para o envio. */
  checkExtra?: (() => boolean) | undefined;
  /** Voltou para trocar o e-mail: os campos extras eram do anterior. */
  onBack?: (() => void) | undefined;
  /** Antes de enviar o e-mail: no cadastro, o aceite dos termos. */
  beforeEmail?: ReactNode;
  doneContent: ReactNode;
}

function prepareInitialRequest(
  initial: PendingCodeRequest | null | undefined,
  schema: AccountSchemaLike<CodeRequest>,
  now: number,
): { restored: PendingCodeRequest | null; expired: boolean } {
  if (!initial) return { restored: null, expired: false };
  if (initial.deadline <= now) return { restored: null, expired: true };
  const email = initial.email.trim();
  if (!initial.requestId || !email || !schema.safeParse({ email }).success) {
    return { restored: null, expired: false };
  }
  return {
    restored: { requestId: initial.requestId, email, deadline: initial.deadline },
    expired: false,
  };
}

function storedRequest(requestId: string, email: string, deadline: number): PendingCodeRequest {
  return { requestId, email, deadline };
}

export function CodeFlow({
  texts,
  requestSchema,
  confirmSchema,
  onRequestCode,
  onConfirm,
  onSuccess,
  onNavigateLogin,
  client = 'web',
  initialRequest,
  onRequestChange,
  codeExtra,
  checkExtra,
  onBack,
  beforeEmail,
  doneContent,
}: CodeFlowProps) {
  const headingId = useUniqueId(`${texts.idPrefix}-title`);
  const fieldId = useUniqueId(texts.idPrefix);
  const [initial] = useState(() =>
    prepareInitialRequest(initialRequest, requestSchema, Date.now()),
  );
  const restored = initial.restored;
  const [step, setStep] = useState<'email' | 'code' | 'done'>(restored ? 'code' : 'email');
  const [email, setEmail] = useState(restored?.email ?? '');
  const [request, setRequest] = useState<CodeRequestState | null>(() =>
    restored
      ? {
          requestId: restored.requestId,
          expiresInSeconds: verificationCodePolicy.ttlSeconds,
          deadline: restored.deadline,
        }
      : null,
  );
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const { pending, run } = useAsyncAction();
  // A trava (pending) vale para os dois botões; o texto de espera, só para o acionado.
  const [action, setAction] = useState<'confirm' | 'resend' | null>(null);
  const { alertRef, fields, focus } = useFocusManager(pending);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef<'email' | 'code' | 'done'>(restored ? 'email' : step);
  const countdown = useCountdown(request?.deadline ?? null);
  const remaining = request ? Math.min(countdown, request.expiresInSeconds) : 0;
  const onRequestChangeRef = useRef(onRequestChange);
  onRequestChangeRef.current = onRequestChange;
  const notify = useCallback((value: PendingCodeRequest | null) => {
    onRequestChangeRef.current?.(value);
  }, []);
  const expiredNotified = useRef<string | null>(null);
  const expiredInitial = useRef(initial.expired);

  useEffect(() => {
    if (!expiredInitial.current) return;
    expiredInitial.current = false;
    notify(null);
  }, [notify]);

  useEffect(() => {
    if (!request || remaining > 0) return;
    if (expiredNotified.current === request.requestId) return;
    expiredNotified.current = request.requestId;
    notify(null);
  }, [notify, remaining, request]);

  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  const submitEmail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      setAction(null);
      setStatus(null);
      setFormError(null);
      const cleanEmail = email.trim();
      const parsed = requestSchema.safeParse({ email: cleanEmail });
      if (!parsed.success) {
        setErrors({ email: texts.fieldMessages.email });
        focus('email');
        return;
      }
      setErrors({});
      let result: CodeRequested;
      try {
        result = await onRequestCode(parsed.data);
      } catch (error) {
        const failure = failureFrom(error);
        if (failure.code === 'VALIDATION_FAILED' && failure.fields) {
          const mapped = serverFieldErrors(failure.fields, texts.fieldMessages, ['email']);
          if (mapped.first) {
            setErrors(mapped.errors);
            focus(mapped.first);
            return;
          }
        }
        setFormError(accountErrorMessage(failure, 'requestCode'));
        focus('alert');
        return;
      }
      const deadline = Date.now() + result.expiresInSeconds * 1000;
      setErrors({});
      setRequest({
        requestId: result.requestId,
        expiresInSeconds: result.expiresInSeconds,
        deadline,
      });
      expiredNotified.current = null;
      setEmail(cleanEmail);
      setStep('code');
      notify(storedRequest(result.requestId, cleanEmail, deadline));
    });
  };

  const resend = () => {
    void run(async () => {
      setAction('resend');
      setStatus(null);
      setFormError(null);
      const cleanEmail = email.trim();
      const parsed = requestSchema.safeParse({ email: cleanEmail });
      if (!parsed.success) {
        setFormError(accountErrorMessage({ code: 'VALIDATION_FAILED' }, 'requestCode'));
        focus('alert');
        return;
      }
      setErrors({});
      let result: CodeRequested;
      try {
        result = await onRequestCode(parsed.data);
      } catch (error) {
        const failure = failureFrom(error);
        setFormError(accountErrorMessage(failure, 'requestCode'));
        focus('alert');
        return;
      }
      const deadline = Date.now() + result.expiresInSeconds * 1000;
      setRequest({
        requestId: result.requestId,
        expiresInSeconds: result.expiresInSeconds,
        deadline,
      });
      expiredNotified.current = null;
      setCode('');
      setPassword('');
      setStatus(texts.resendStatus);
      notify(storedRequest(result.requestId, cleanEmail, deadline));
      focus('code');
    });
  };

  const submitCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      setAction('confirm');
      setStatus(null);
      setFormError(null);
      if (!request) {
        setFormError(copy().confiraOsDadosETenteDe);
        focus('alert');
        return;
      }
      if (remaining <= 0) {
        setFormError(copy().oCodigoVenceuPecaOutroCodigo);
        focus('alert');
        return;
      }
      const cleanEmail = email.trim();
      const parsed = confirmSchema.safeParse({
        requestId: request.requestId,
        email: cleanEmail,
        code,
        password,
        client,
      });
      if (!parsed.success) {
        const next: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const field = issue.path[0];
          if (field === 'code' && !next.code) next.code = texts.fieldMessages.code;
          if (field === 'password' && !next.password) next.password = texts.fieldMessages.password;
          if (field === 'email' && !next.email) next.email = texts.fieldMessages.email;
        }
        setErrors(next);
        const first = ['email', 'code', 'password'].find((field) => next[field]);
        if (first) {
          focus(first);
        } else {
          setFormError(accountErrorMessage({ code: 'VALIDATION_FAILED' }, 'codeConfirm'));
          focus('alert');
        }
        return;
      }
      setErrors({});
      if (checkExtra?.() === false) return;
      let session: SessionResponse;
      try {
        session = await onConfirm(parsed.data);
      } catch (error) {
        const failure = failureFrom(error);
        if (failure.code === 'INVALID_CODE') {
          setErrors({ code: accountErrorMessage(failure, 'codeConfirm') });
          setFormError(null);
          focus('code');
          return;
        }
        if (failure.code === 'VALIDATION_FAILED' && failure.fields) {
          const mapped = serverFieldErrors(failure.fields, texts.fieldMessages, [
            'email',
            'code',
            'password',
          ]);
          if (mapped.first) {
            setErrors(mapped.errors);
            setFormError(null);
            focus(mapped.first);
            return;
          }
        }
        setFormError(accountErrorMessage(failure, 'codeConfirm'));
        focus('alert');
        return;
      }
      setCode('');
      setPassword('');
      setRequest(null);
      expiredNotified.current = null;
      notify(null);
      setErrors({});
      setFormError(null);
      setStatus(null);
      setStep('done');
      onSuccess?.(session);
    });
  };

  const backToEmail = () => {
    if (pending) return;
    onBack?.();
    setStep('email');
    setRequest(null);
    expiredNotified.current = null;
    notify(null);
    setCode('');
    setPassword('');
    setErrors({});
    setFormError(null);
    setStatus(null);
  };

  return (
    <section className="flu-account" aria-labelledby={headingId}>
      {step === 'email' && (
        <>
          <p className="flu-account-step">{copy().passoDe}</p>
          <h1 id={headingId} ref={headingRef} tabIndex={-1} className="flu-account-title">
            {texts.headings.email}
          </h1>
          <p className="flu-account-lead">{texts.leads.email}</p>
          {formError && <FormAlert alertRef={alertRef} message={formError} />}
          <form
            className="flu-account-form"
            onSubmit={submitEmail}
            noValidate
            aria-busy={pending || undefined}
          >
            <EmailField
              id={`${fieldId}-email`}
              value={email}
              onChange={setEmail}
              error={errors.email}
              disabled={pending}
              inputRef={(node) => {
                fields.current.email = node;
              }}
            />
            {beforeEmail}
            <PrimaryButton pending={pending} pendingLabel={texts.buttons.emailPending}>
              {texts.buttons.email}
            </PrimaryButton>
          </form>
          {onNavigateLogin && texts.nav && (
            <div className="flu-account-links">
              <p>
                {texts.nav.prompt}{' '}
                <button type="button" className="flu-account-link" onClick={onNavigateLogin}>
                  {texts.nav.action}
                </button>
              </p>
            </div>
          )}
        </>
      )}

      {step === 'code' && request && (
        <>
          <p className="flu-account-step">{copy().segundoPasso}</p>
          <h1 id={headingId} ref={headingRef} tabIndex={-1} className="flu-account-title">
            {texts.headings.code}
          </h1>
          <p className="flu-account-lead">{texts.leads.code(email)}</p>
          {texts.notes?.code && <p className="flu-account-note">{texts.notes.code}</p>}
          <CodeValidity remaining={remaining} />
          {formError && <FormAlert alertRef={alertRef} message={formError} />}
          {status && <FormAlert message={status} tone="success" />}
          <form
            className="flu-account-form"
            onSubmit={submitCode}
            noValidate
            aria-busy={pending || undefined}
          >
            <CodeField
              id={`${fieldId}-code`}
              value={code}
              onChange={setCode}
              error={errors.code}
              disabled={pending}
              inputRef={(node) => {
                fields.current.code = node;
              }}
            />
            <PasswordField
              id={`${fieldId}-password`}
              label={texts.passwordLabel}
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              hint={texts.passwordHint}
              error={errors.password}
              disabled={pending}
              inputRef={(node) => {
                fields.current.password = node;
              }}
            />
            {codeExtra?.(pending)}
            <PrimaryButton
              pending={pending && action === 'confirm'}
              pendingLabel={texts.buttons.codePending}
              disabled={pending || remaining <= 0}
            >
              {texts.buttons.code}
            </PrimaryButton>
            <SecondaryButton
              pending={pending && action === 'resend'}
              disabled={pending}
              attention={remaining <= 0}
              pendingLabel={texts.buttons.resendPending}
              onClick={resend}
            >
              {texts.buttons.resend}
            </SecondaryButton>
            <SecondaryButton onClick={backToEmail} disabled={pending}>
              {texts.buttons.back}
            </SecondaryButton>
          </form>
        </>
      )}

      {step === 'done' && (
        <>
          <h1 id={headingId} ref={headingRef} tabIndex={-1} className="flu-account-title">
            {texts.headings.done}
          </h1>
          {doneContent}
        </>
      )}
    </section>
  );
}
