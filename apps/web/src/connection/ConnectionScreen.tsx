// Telas inteiras da falta de conexão: ao abrir sem internet e ao tentar começar algo novo.
import { Link } from 'react-router';
import { Flui } from '../ui/Flui.tsx';
import { copy } from '../language/messages/connection.ts';
import { useConnection, useConnectionText } from './ConnectionProvider.tsx';

type CopyKey = keyof ReturnType<typeof copy>;

function ConnectionScreen({
  title,
  body,
  hint,
  home,
}: {
  title: CopyKey;
  body: CopyKey;
  hint?: CopyKey;
  home?: boolean;
}) {
  const { probing, check } = useConnection();
  const { locale, text } = useConnectionText();
  return (
    <main className="conn-screen" lang={locale}>
      <section className="conn-card" aria-labelledby="conn-title">
        <Flui pose="pensando" />
        <h1 id="conn-title">{text[title]}</h1>
        <p>{text[body]}</p>
        {hint && <p className="conn-hint">{text[hint]}</p>}
        <button
          type="button"
          className="btn primary"
          disabled={probing}
          onClick={() => void check(true)}
        >
          {probing ? text.retrying : text.retry}
        </button>
        {home && (
          <Link className="link" to="/">
            {text.home}
          </Link>
        )}
      </section>
    </main>
  );
}

export function ConnectingScreen() {
  const { locale, text } = useConnectionText();
  return (
    <main className="conn-screen" lang={locale}>
      <p role="status">{text.connecting}</p>
    </main>
  );
}

export function OfflineScreen() {
  const { status } = useConnection();
  const server = status === 'server';
  return (
    <ConnectionScreen
      title={server ? 'serverTitle' : 'offlineTitle'}
      body={server ? 'serverBody' : 'offlineBody'}
      hint={server ? 'serverAuto' : 'offlineAuto'}
    />
  );
}

export function ConnectionRequired() {
  const { status } = useConnection();
  const server = status === 'server';
  return (
    <ConnectionScreen
      title={server ? 'serverTitle' : 'requiredTitle'}
      body={server ? 'serverRequiredBody' : 'requiredBody'}
      hint={server ? 'serverAuto' : 'offlineAuto'}
      home
    />
  );
}
