import { copy } from '../language/messages/account.ts';
import { loginRequestSchema, type LoginRequest, type SessionResponse } from '@fluengo/contracts';
import { useState, type FormEvent } from 'react';
import {
  accountErrorMessage,
  failureFrom,
  serverFieldErrors,
  type AccountMessageContext,
} from './errors.ts';
import {
  EmailField,
  FormAlert,
  PasswordField,
  PrimaryButton,
  useAsyncAction,
  useFocusManager,
  useUniqueId,
} from './shared.tsx';
import './Account.css';

export interface LoginProps {
  onLogin: (request: LoginRequest) => Promise<SessionResponse>;
  onSuccess?: (session: SessionResponse) => void;
  onNavigateRegister?: () => void;
  onNavigateReset?: () => void;
  /** A web usa cookie; o app Android recebe token na resposta. */
  client?: 'web' | 'android';
}

const fieldMessages = {
  get email() {
    return copy().digiteUmEMailValido;
  },
  get password() {
    return copy().digiteSuaSenha;
  },
};

export function Login({
  onLogin,
  onSuccess,
  onNavigateRegister,
  onNavigateReset,
  client = 'web',
}: LoginProps) {
  const headingId = useUniqueId('flu-account-login-title');
  const fieldId = useUniqueId('flu-account-login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const { pending, run } = useAsyncAction();
  const { alertRef, fields, focus } = useFocusManager(pending);

  const context: AccountMessageContext = 'login';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      setStatus(null);
      setFormError(null);
      const cleanEmail = email.trim();
      const parsed = loginRequestSchema.safeParse({ email: cleanEmail, password, client });
      if (!parsed.success) {
        const next: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const field = issue.path[0];
          if (field === 'email' && !next.email) next.email = fieldMessages.email;
          if (field === 'password' && !next.password) next.password = fieldMessages.password;
        }
        setErrors(next);
        const first = ['email', 'password'].find((field) => next[field]);
        if (first) focus(first);
        else focus('alert');
        return;
      }
      setErrors({});
      let session: SessionResponse;
      try {
        session = await onLogin(parsed.data);
      } catch (error) {
        const failure = failureFrom(error);
        if (failure.code === 'VALIDATION_FAILED' && failure.fields) {
          const mapped = serverFieldErrors(failure.fields, fieldMessages, ['email', 'password']);
          if (mapped.first) {
            setErrors(mapped.errors);
            focus(mapped.first);
            return;
          }
        }
        setFormError(accountErrorMessage(failure, context));
        focus('alert');
        return;
      }
      setPassword('');
      setStatus(copy().voceEntrouNaSuaConta);
      onSuccess?.(session);
    });
  };

  return (
    <section className="flu-account" aria-labelledby={headingId}>
      <h1 id={headingId} className="flu-account-title">
        {copy().entrar}
      </h1>
      <p className="flu-account-lead">{copy().useSeuEMailESua}</p>
      {formError && <FormAlert alertRef={alertRef} message={formError} />}
      {status && <FormAlert message={status} tone="success" />}
      <form
        className="flu-account-form"
        onSubmit={submit}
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
        <PasswordField
          id={`${fieldId}-password`}
          label={copy().senha}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          error={errors.password}
          disabled={pending}
          inputRef={(node) => {
            fields.current.password = node;
          }}
        />
        <PrimaryButton pending={pending} pendingLabel={copy().entrando}>
          {copy().entrar}
        </PrimaryButton>
      </form>
      <div className="flu-account-links">
        {onNavigateReset && (
          <button type="button" className="flu-account-link" onClick={onNavigateReset}>
            {copy().esqueciMinhaSenha}
          </button>
        )}
        {onNavigateRegister && (
          <p>
            {copy().aindaNaoTemConta}{' '}
            <button type="button" className="flu-account-link" onClick={onNavigateRegister}>
              {copy().criarConta}
            </button>
          </p>
        )}
      </div>
    </section>
  );
}
