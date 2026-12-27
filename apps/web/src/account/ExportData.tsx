import type { AccountExport } from '@fluengo/contracts';
import { useState, type FormEvent } from 'react';
import { accountErrorMessage, failureFrom } from './errors.ts';
import {
  FormAlert,
  PrimaryButton,
  useAsyncAction,
  useFocusManager,
  useUniqueId,
} from './shared.tsx';
import './Account.css';

const jsonType = 'application/json';

export function downloadAccountExport(data: AccountExport) {
  const date = data.exportedAt.slice(0, 10).replace(/[^0-9-]/g, '');
  const filename = date ? `fluengo-dados-${date}.json` : 'fluengo-dados.json';
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: jsonType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(url);
  }
}

export interface ExportDataProps {
  onExport: () => Promise<AccountExport>;
  /** Permite trocar o download em testes ou em um contêiner nativo. */
  download?: (data: AccountExport) => void;
}

export function ExportData({ onExport, download = downloadAccountExport }: ExportDataProps) {
  const headingId = useUniqueId('flu-account-export-title');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const { pending, run } = useAsyncAction();
  const { alertRef, focus } = useFocusManager(pending);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      setError(null);
      setStatus(null);
      let data: AccountExport;
      try {
        data = await onExport();
      } catch (failure) {
        setError(accountErrorMessage(failureFrom(failure), 'general'));
        focus('alert');
        return;
      }
      try {
        download(data);
      } catch {
        setError('Não foi possível preparar o download. Tente de novo.');
        focus('alert');
        return;
      }
      setStatus('Seus dados foram preparados e o download começou.');
    });
  };

  return (
    <section className="flu-account" aria-labelledby={headingId}>
      <h1 id={headingId} className="flu-account-title">
        Baixar meus dados
      </h1>
      <p className="flu-account-lead">
        Baixe um arquivo com seus dados de conta, progresso, revisão e metas semanais.
      </p>
      {error && <FormAlert alertRef={alertRef} message={error} />}
      {status && <FormAlert message={status} tone="success" />}
      <form
        className="flu-account-form"
        onSubmit={submit}
        noValidate
        aria-busy={pending || undefined}
      >
        <PrimaryButton pending={pending} pendingLabel="Preparando download...">
          Baixar meus dados
        </PrimaryButton>
      </form>
    </section>
  );
}
