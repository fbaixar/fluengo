import { copy } from '../language/messages/account.ts';
import { changePasswordRequestSchema } from '@fluengo/contracts';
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

type ChangePasswordRequest = { currentPassword: string; newPassword: string };

export interface ChangePasswordProps {
  onChangePassword: (request: ChangePasswordRequest) => Promise<void>;
  onSuccess?: () => void;
}

const fieldMessages = {
  get currentPassword() {
    return copy().digiteSuaSenhaAtual;
  },
  get newPassword() {
    return copy().useDeACaracteres;
  },
};

export function ChangePassword({ onChangePassword, onSuccess }: ChangePasswordProps) {
  const headingId = useUniqueId('flu-account-change-title');
  const fieldId = useUniqueId('flu-account-change');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const { pending, run } = useAsyncAction();
  const { alertRef, fields, focus } = useFocusManager(pending);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      setStatus(null);
      setFormError(null);
      const parsed = changePasswordRequestSchema.safeParse({ currentPassword, newPassword });
      if (!parsed.success) {
        const next: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const field = issue.path[0];
          if (field === 'currentPassword' && !next.currentPassword) {
            next.currentPassword = fieldMessages.currentPassword;
          }
          if (field === 'newPassword' && !next.newPassword) {
            next.newPassword = fieldMessages.newPassword;
          }
        }
        setErrors(next);
        const first = ['currentPassword', 'newPassword'].find((field) => next[field]);
        if (first) {
          focus(first);
        } else {
          setFormError(accountErrorMessage({ code: 'VALIDATION_FAILED' }, 'changePassword'));
          focus('alert');
        }
        return;
      }
      setErrors({});
      try {
        await onChangePassword(parsed.data);
      } catch (error) {
        const failure = failureFrom(error);
        if (failure.code === 'INVALID_CREDENTIALS') {
          setErrors({ currentPassword: accountErrorMessage(failure, 'changePassword') });
          setFormError(null);
          focus('currentPassword');
          return;
        }
        if (failure.code === 'VALIDATION_FAILED' && failure.fields) {
          const mapped = serverFieldErrors(failure.fields, fieldMessages, [
            'currentPassword',
            'newPassword',
          ]);
          if (mapped.first) {
            setErrors(mapped.errors);
            setFormError(null);
            focus(mapped.first);
            return;
          }
        }
        setFormError(accountErrorMessage(failure, 'changePassword'));
        focus('alert');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setErrors({});
      setStatus(copy().senhaAlteradaSeusOutrosAparelhosForam);
      onSuccess?.();
    });
  };

  return (
    <section className="flu-account" aria-labelledby={headingId}>
      <h1 id={headingId} className="flu-account-title">
        {copy().trocarSenha}
      </h1>
      <p className="flu-account-lead">{copy().aoTrocarASenhaOsOutros}</p>
      {formError && <FormAlert alertRef={alertRef} message={formError} />}
      {status && <FormAlert message={status} tone="success" />}
      <form
        className="flu-account-form"
        onSubmit={submit}
        noValidate
        aria-busy={pending || undefined}
      >
        <PasswordField
          id={`${fieldId}-current`}
          label={copy().senhaAtual}
          value={currentPassword}
          onChange={setCurrentPassword}
          autoComplete="current-password"
          error={errors.currentPassword}
          disabled={pending}
          inputRef={(node) => {
            fields.current.currentPassword = node;
          }}
        />
        <PasswordField
          id={`${fieldId}-new`}
          label={copy().novaSenha}
          value={newPassword}
          onChange={setNewPassword}
          autoComplete="new-password"
          hint={copy().useDeACaracteres}
          error={errors.newPassword}
          disabled={pending}
          inputRef={(node) => {
            fields.current.newPassword = node;
          }}
        />
        <PrimaryButton pending={pending} pendingLabel={copy().trocandoSenha}>
          {copy().trocarSenha}
        </PrimaryButton>
      </form>
    </section>
  );
}
