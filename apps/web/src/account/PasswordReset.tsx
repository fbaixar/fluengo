import {
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  verificationCodePolicy,
  type SessionResponse,
} from '@fluengo/contracts';
import { useEffect, useRef, useState, type FormEvent } from 'react';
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

type PasswordResetRequest = { email: string };
type PasswordResetConfirm = {
  requestId: string;
  email: string;
  code: string;
  password: string;
  client: 'web' | 'android';
};
type CodeRequested = {
  expiresInSeconds: typeof verificationCodePolicy.ttlSeconds;
  requestId: string;
};

export interface PasswordResetProps {
  onRequestCode: (request: PasswordResetRequest) => Promise<CodeRequested>;
  onConfirm: (request: PasswordResetConfirm) => Promise<SessionResponse>;
  onSuccess?: (session: SessionResponse) => void;
  onNavigateLogin?: () => void;
  client?: 'web' | 'android';
}

const fieldMessages = {
  email: 'Digite um e-mail válido.',
  code: 'Digite os 6 dígitos do código.',
  password: 'Use de 8 a 128 caracteres.',
};

export function PasswordReset({
  onRequestCode,
  onConfirm,
  onSuccess,
  onNavigateLogin,
  client = 'web',
}: PasswordResetProps) {
  const headingId = useUniqueId('flu-account-reset-title');
  const fieldId = useUniqueId('flu-account-reset');
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [request, setRequest] = useState<CodeRequestState | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const { pending, run } = useAsyncAction();
  const { alertRef, fields, focus } = useFocusManager(pending);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  const countdown = useCountdown(request?.deadline ?? null);
  const remaining = request ? Math.min(countdown, request.expiresInSeconds) : 0;

  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  const submitEmail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      setStatus(null);
      setFormError(null);
      const cleanEmail = email.trim();
      const parsed = passwordResetRequestSchema.safeParse({ email: cleanEmail });
      if (!parsed.success) {
        setErrors({ email: fieldMessages.email });
        focus('email');
        return;
      }
      setErrors({});
      let result: CodeRequested;
      try {
        result = await onRequestCode({ email: cleanEmail });
      } catch (error) {
        const failure = failureFrom(error);
        if (failure.code === 'VALIDATION_FAILED' && failure.fields) {
          const mapped = serverFieldErrors(failure.fields, fieldMessages, ['email']);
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
      setErrors({});
      setRequest({
        requestId: result.requestId,
        expiresInSeconds: result.expiresInSeconds,
        deadline: Date.now() + result.expiresInSeconds * 1000,
      });
      setEmail(cleanEmail);
      setStep('code');
    });
  };

  const resend = () => {
    void run(async () => {
      setStatus(null);
      setFormError(null);
      const cleanEmail = email.trim();
      const parsed = passwordResetRequestSchema.safeParse({ email: cleanEmail });
      if (!parsed.success) {
        setFormError(accountErrorMessage({ code: 'VALIDATION_FAILED' }, 'requestCode'));
        focus('alert');
        return;
      }
      let result: CodeRequested;
      try {
        result = await onRequestCode({ email: cleanEmail });
      } catch (error) {
        const failure = failureFrom(error);
        setFormError(accountErrorMessage(failure, 'requestCode'));
        focus('alert');
        return;
      }
      setErrors({});
      setRequest({
        requestId: result.requestId,
        expiresInSeconds: result.expiresInSeconds,
        deadline: Date.now() + result.expiresInSeconds * 1000,
      });
      setCode('');
      setPassword('');
      setStatus('Se esse e-mail tiver conta, enviamos outro código.');
      focus('code');
    });
  };

  const submitCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      setStatus(null);
      setFormError(null);
      if (!request) {
        setFormError('Confira os dados e tente de novo.');
        focus('alert');
        return;
      }
      const cleanEmail = email.trim();
      const parsed = passwordResetConfirmSchema.safeParse({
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
          if (field === 'code' && !next.code) next.code = fieldMessages.code;
          if (field === 'password' && !next.password) next.password = fieldMessages.password;
          if (field === 'email' && !next.email) next.email = fieldMessages.email;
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
          const mapped = serverFieldErrors(failure.fields, fieldMessages, [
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
      setErrors({});
      setFormError(null);
      setStatus(null);
      setStep('done');
      onSuccess?.(session);
    });
  };

  const backToEmail = () => {
    if (pending) return;
    setStep('email');
    setRequest(null);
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
          <p className="flu-account-step">Passo 1 de 2</p>
          <h1 id={headingId} ref={headingRef} tabIndex={-1} className="flu-account-title">
            Recuperar senha
          </h1>
          <p className="flu-account-lead">
            Se esse e-mail tiver uma conta, enviaremos um código de 6 dígitos para criar uma nova
            senha.
          </p>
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
            <PrimaryButton pending={pending} pendingLabel="Enviando...">
              Enviar código
            </PrimaryButton>
          </form>
          {onNavigateLogin && (
            <div className="flu-account-links">
              <p>
                Lembrou a senha?{' '}
                <button type="button" className="flu-account-link" onClick={onNavigateLogin}>
                  Entrar
                </button>
              </p>
            </div>
          )}
        </>
      )}

      {step === 'code' && request && (
        <>
          <p className="flu-account-step">Passo 2 de 2</p>
          <h1 id={headingId} ref={headingRef} tabIndex={-1} className="flu-account-title">
            Confirme o código
          </h1>
          <p className="flu-account-lead">
            Se esse e-mail tiver uma conta, a mensagem com o código de 6 dígitos chegará em
            instantes em {email}. Digite o código e a nova senha.
          </p>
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
              label="Nova senha"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              hint="Use de 8 a 128 caracteres."
              error={errors.password}
              disabled={pending}
              inputRef={(node) => {
                fields.current.password = node;
              }}
            />
            <PrimaryButton pending={pending} pendingLabel="Alterando senha...">
              Alterar senha
            </PrimaryButton>
            <SecondaryButton pending={pending} pendingLabel="Enviando..." onClick={resend}>
              Pedir outro código
            </SecondaryButton>
            <SecondaryButton onClick={backToEmail} disabled={pending}>
              Usar outro e-mail
            </SecondaryButton>
          </form>
        </>
      )}

      {step === 'done' && (
        <>
          <h1 id={headingId} ref={headingRef} tabIndex={-1} className="flu-account-title">
            Senha alterada
          </h1>
          <FormAlert message="Senha alterada. Você já está entrando na sua conta." tone="success" />
        </>
      )}
    </section>
  );
}
