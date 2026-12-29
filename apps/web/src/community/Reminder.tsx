// Lembrete diário no site: baixa um .ics montado no próprio navegador, sem push nem servidor.
import { useState, type FormEvent } from 'react';
import { copy } from '../language/messages/community.ts';
import { buildReminderIcs, downloadReminderIcs, isValidReminderTime } from './ics.ts';
import './community.css';

export interface ReminderProps {
  /** Permite trocar o download em testes. */
  download?: (content: string, filename: string) => void;
  now?: () => Date;
}

export function Reminder({
  download = downloadReminderIcs,
  now = () => new Date(),
}: ReminderProps = {}) {
  const c = copy();
  const [time, setTime] = useState('19:00');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus(null);
    setError(null);
    if (!isValidReminderTime(time)) {
      setError(c.horarioInvalido);
      return;
    }
    try {
      const content = buildReminderIcs({
        time,
        summary: c.lembreteResumo,
        description: c.lembreteDescricao,
        alarm: c.lembreteAlarme,
        now: now(),
      });
      download(content, c.lembreteArquivo);
    } catch {
      setError(c.lembreteErro);
      return;
    }
    setStatus(c.lembreteBaixado);
  };

  return (
    <section className="flu-account community-card" aria-labelledby="community-reminder-title">
      <h2 id="community-reminder-title">{c.lembreteTitulo}</h2>
      <p>{c.lembreteTexto}</p>
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      <form className="flu-account-form" onSubmit={submit} noValidate>
        <div className="flu-account-field">
          <label className="flu-account-label" htmlFor="community-reminder-time">
            {c.horario}
          </label>
          <input
            id="community-reminder-time"
            className="flu-account-input"
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </div>
        <button type="submit" className="flu-account-button flu-account-button--primary">
          {c.porNaAgenda}
        </button>
      </form>
    </section>
  );
}
