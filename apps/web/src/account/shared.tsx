import { copy } from '../language/messages/account.ts';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react';
import './Account.css';

export const requestIdLength = 43;
export const codeLength = 6;

export function useAsyncAction() {
  const [pending, setPending] = useState(false);
  const active = useRef(false);

  const run = useCallback(async (task: () => Promise<void>) => {
    if (active.current) return;
    active.current = true;
    setPending(true);
    try {
      await task();
    } finally {
      active.current = false;
      setPending(false);
    }
  }, []);

  return { pending, run };
}

export function useFocusManager(pending = false) {
  const fields = useRef<Record<string, HTMLElement | null>>({});
  const alertRef = useRef<HTMLDivElement | null>(null);
  const [request, setRequest] = useState<{ target: string; seq: number } | null>(null);
  const seq = useRef(0);
  const applied = useRef(0);

  const focus = useCallback((target: string) => {
    seq.current += 1;
    setRequest({ target, seq: seq.current });
  }, []);

  useEffect(() => {
    if (!request || pending || applied.current === request.seq) return;
    applied.current = request.seq;
    const element = request.target === 'alert' ? alertRef.current : fields.current[request.target];
    element?.focus();
  }, [pending, request]);

  return { alertRef, fields, focus };
}

export function useCountdown(deadline: number | null): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadline === null) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);

  if (deadline === null) return 0;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function formatRemaining(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export interface CodeRequestState {
  requestId: string;
  expiresInSeconds: number;
  deadline: number;
}

export function useUniqueId(prefix: string): string {
  const id = useId();
  return `${prefix}-${id.replace(/:/g, '')}`;
}

interface FieldShellProps {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
}

function FieldShell({ id, label, hint, error, children }: FieldShellProps) {
  return (
    <div className="flu-account-field">
      <label className="flu-account-label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && (
        <p className="flu-account-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="flu-account-field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

export interface TextFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'id' | 'value' | 'onChange'
> {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string | undefined;
  error?: string | undefined;
  inputRef?: Ref<HTMLInputElement> | undefined;
}

export function TextField({
  id,
  label,
  value,
  onChange,
  hint,
  error,
  inputRef,
  ...inputProps
}: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input
        {...inputProps}
        ref={inputRef}
        id={id}
        className="flu-account-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      />
    </FieldShell>
  );
}

export interface EmailFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  disabled?: boolean | undefined;
  inputRef?: Ref<HTMLInputElement> | undefined;
  hint?: string | undefined;
}

export function EmailField({ id, hint, ...props }: EmailFieldProps) {
  return (
    <TextField
      {...props}
      id={id}
      label={copy().eMail}
      type="email"
      inputMode="email"
      autoComplete="email"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      placeholder={copy().voceExemploCom}
      hint={hint}
    />
  );
}

export interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  hint?: string | undefined;
  error?: string | undefined;
  disabled?: boolean | undefined;
  inputRef?: Ref<HTMLInputElement> | undefined;
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  hint,
  error,
  disabled,
  inputRef,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <div className="flu-account-password">
        <input
          ref={inputRef}
          id={id}
          className="flu-account-input"
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={128}
          required
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
        />
        <button
          type="button"
          className="flu-account-toggle"
          aria-pressed={visible}
          aria-label={`${visible ? copy().ocultar : copy().mostrar} ${label.toLowerCase()}`}
          onClick={() => setVisible((current) => !current)}
          disabled={disabled}
        >
          {visible ? copy().ocultar : copy().mostrar}
        </button>
      </div>
    </FieldShell>
  );
}

export interface CodeFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  disabled?: boolean | undefined;
  inputRef?: Ref<HTMLInputElement> | undefined;
}

export function CodeField({ id, value, onChange, error, disabled, inputRef }: CodeFieldProps) {
  return (
    <TextField
      id={id}
      label={copy().codigoDeDigitos}
      value={value}
      onChange={(next) => onChange(next.replace(/\D/g, '').slice(0, codeLength))}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      pattern="\d{6}"
      placeholder="000000"
      disabled={disabled}
      error={error}
      hint={copy().digiteOsNumerosDoEMail}
      inputRef={inputRef}
    />
  );
}

export function FormAlert({
  alertRef,
  message,
  tone = 'error',
}: {
  alertRef?: Ref<HTMLDivElement> | undefined;
  message: string;
  tone?: 'error' | 'success' | 'info';
}) {
  return (
    <div
      ref={alertRef}
      tabIndex={tone === 'error' ? -1 : undefined}
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flu-account-alert flu-account-alert--${tone}`}
    >
      {message}
    </div>
  );
}

export function CodeValidity({ remaining }: { remaining: number }) {
  if (remaining <= 0) {
    return (
      <p className="flu-account-validity flu-account-validity--expired" role="status">
        {copy().oCodigoVenceuPecaOutroCodigo}
      </p>
    );
  }
  return (
    <p className="flu-account-validity" role="timer" aria-label={copy().validadeDoCodigo}>
      {copy().oCodigoValePor} <strong>{formatRemaining(remaining)}</strong>
    </p>
  );
}

export function PrimaryButton({
  children,
  pending,
  pendingLabel,
  disabled,
  tone = 'primary',
  ...props
}: {
  children: ReactNode;
  pending?: boolean | undefined;
  pendingLabel?: string | undefined;
  disabled?: boolean | undefined;
  tone?: 'primary' | 'danger' | undefined;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'type'>) {
  return (
    <button
      {...props}
      type="submit"
      className={`flu-account-button flu-account-button--${tone}`}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
    >
      {pending ? (pendingLabel ?? copy().aguarde) : children}
    </button>
  );
}

export function SecondaryButton({
  children,
  pending,
  pendingLabel,
  disabled,
  attention,
  ...props
}: {
  children: ReactNode;
  pending?: boolean | undefined;
  pendingLabel?: string | undefined;
  disabled?: boolean | undefined;
  attention?: boolean | undefined;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'type'>) {
  return (
    <button
      {...props}
      type="button"
      className={`flu-account-button flu-account-button--secondary${attention ? ' flu-account-button--attention' : ''}`}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
    >
      {pending ? (pendingLabel ?? copy().aguarde) : children}
    </button>
  );
}
