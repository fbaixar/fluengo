import { deleteAccountRequestSchema } from '@fluengo/contracts';
import { useState, type FormEvent } from 'react';
import { accountErrorMessage, failureFrom, serverFieldErrors } from './errors.ts';
import {
  FormAlert,
  PasswordField,
  PrimaryButton,
  useAsyncAction,
  useFocusManager,
  useUniqueId,
} from './shared.tsx';
import './Account.css';

type DeleteAccountRequest = { password: string };

export interface DeleteAccountProps {
  onDelete: (request: DeleteAccountRequest) => Promise<void>;
  onDeleted?: () => void;
}

const fieldMessages = {
  password: 'Digite sua senha para confirmar.',
};

export function DeleteAccount({ onDelete, onDeleted }: DeleteAccountProps) {
  const headingId = useUniqueId('flu-account-delete-title');
  const fieldId = useUniqueId('flu-account-delete');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const { pending, run } = useAsyncAction();
  const { alertRef, fields, focus } = useFocusManager(pending);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      setFormError(null);
      const parsed = deleteAccountRequestSchema.safeParse({ password });
      const next: Record<string, string> = {};
      if (!parsed.success) next.password = fieldMessages.password;
      if (!confirm) next.confirm = 'Marque a caixa para confirmar que quer excluir a conta.';
      if (Object.keys(next).length > 0) {
        setErrors(next);
        const first = ['password', 'confirm'].find((field) => next[field]);
        if (first) focus(first);
        else focus('alert');
        return;
      }
      setErrors({});
      try {
        await onDelete({ password });
      } catch (error) {
        const failure = failureFrom(error);
        if (failure.code === 'INVALID_CREDENTIALS') {
          setErrors({ password: accountErrorMessage(failure, 'deleteAccount') });
          setFormError(null);
          focus('password');
          return;
        }
        if (failure.code === 'VALIDATION_FAILED' && failure.fields) {
          const mapped = serverFieldErrors(failure.fields, fieldMessages, ['password']);
          if (mapped.first) {
            setErrors(mapped.errors);
            setFormError(null);
            focus(mapped.first);
            return;
          }
        }
        setFormError(accountErrorMessage(failure, 'deleteAccount'));
        focus('alert');
        return;
      }
      setPassword('');
      setConfirm(false);
      setErrors({});
      setFormError(null);
      setCompleted(true);
      onDeleted?.();
    });
  };

  if (completed) {
    return (
      <section className="flu-account" aria-labelledby={headingId}>
        <h1 id={headingId} className="flu-account-title">
          Conta excluída
        </h1>
        <FormAlert message="Sua conta e seu progresso foram excluídos." tone="success" />
      </section>
    );
  }

  return (
    <section className="flu-account flu-account--danger" aria-labelledby={headingId}>
      <h1 id={headingId} className="flu-account-title">
        Excluir conta
      </h1>
      <div className="flu-account-warning">
        <p>
          <strong>Esta ação é permanente.</strong>
        </p>
        <p>
          Seus dados de estudo, progresso, conquistas e o Flui serão apagados e não poderão ser
          recuperados.
        </p>
      </div>
      {formError && <FormAlert alertRef={alertRef} message={formError} />}
      <form
        className="flu-account-form"
        onSubmit={submit}
        noValidate
        aria-busy={pending || undefined}
      >
        <PasswordField
          id={`${fieldId}-password`}
          label="Senha atual"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          hint="Digite sua senha para confirmar a exclusão."
          error={errors.password}
          disabled={pending}
          inputRef={(node) => {
            fields.current.password = node;
          }}
        />
        <div className="flu-account-field flu-account-confirm">
          <label className="flu-account-checkbox" htmlFor={`${fieldId}-confirm`}>
            <input
              ref={(node) => {
                fields.current.confirm = node;
              }}
              id={`${fieldId}-confirm`}
              type="checkbox"
              checked={confirm}
              onChange={(event) => setConfirm(event.target.checked)}
              disabled={pending}
              aria-invalid={errors.confirm ? true : undefined}
              aria-describedby={errors.confirm ? `${fieldId}-confirm-error` : undefined}
              aria-required="true"
            />
            <span>Entendo que minha conta e meu progresso serão apagados para sempre.</span>
          </label>
          {errors.confirm && (
            <p className="flu-account-field-error" id={`${fieldId}-confirm-error`}>
              {errors.confirm}
            </p>
          )}
        </div>
        <PrimaryButton tone="danger" pending={pending} pendingLabel="Excluindo conta...">
          Excluir minha conta
        </PrimaryButton>
      </form>
    </section>
  );
}
