// Caminhos para os textos legais. Abrem em outra aba para não perder o que está preenchido.
import { copy } from '../language/messages/legal.ts';
import { legalReady } from './identity.ts';

const Terms = () => (
  <a className="link" href="/termos" target="_blank" rel="noopener">
    {copy().termos}
  </a>
);
const Policy = () => (
  <a className="link" href="/privacidade" target="_blank" rel="noopener">
    {copy().privacidade}
  </a>
);

/** Antes de mandar o e-mail que inicia o cadastro. Some enquanto os textos estiverem em preparação. */
export function LegalAcceptance({ ready = legalReady() }: { ready?: boolean }) {
  if (!ready) return null;
  return (
    <p className="flu-account-note">
      {copy().aoContinuar} <Terms /> {copy().eLeu} <Policy />
      {copy().autoriza}.
    </p>
  );
}

export function LegalLinks({ ready = legalReady() }: { ready?: boolean }) {
  if (!ready) return null;
  return (
    <p className="legal-links">
      <Terms /> · <Policy />
    </p>
  );
}
