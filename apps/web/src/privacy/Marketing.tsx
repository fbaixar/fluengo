// Novidades por e-mail: a escolha é da conta, e desmarcar vale na hora.
import { useState } from 'react';
import { MarketingBox, marketingTextVersion } from '../account/AccountChoices.tsx';
import { api as siteApi, type Api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { copy as legalCopy } from '../language/messages/legal.ts';
import { copy } from '../language/messages/privacy.ts';
import '../account/Account.css';

export function Marketing({ owner, api = siteApi }: { owner: string; api?: Api }) {
  const { resource, retry } = useResource(`marketing:${owner}`, () => api.marketing(owner));
  const [changed, setChanged] = useState<boolean>();
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const granted = changed ?? (resource.status === 'ready' && resource.data.granted);

  const choose = async (next: boolean) => {
    setState('saving');
    try {
      const saved = await api.setMarketing(
        { granted: next, textVersion: marketingTextVersion },
        owner,
      );
      setChanged(saved.granted);
      setState('saved');
    } catch {
      setState('failed');
    }
  };

  return (
    <section className="flu-account" aria-labelledby="marketing-title">
      <h2 id="marketing-title">{legalCopy().novidades}</h2>
      {resource.status === 'loading' ? (
        <p>{copy().carregando}</p>
      ) : resource.status === 'failed' ? (
        <p role="alert">
          {legalCopy().naoCarregouNovidades}{' '}
          <button type="button" className="link" onClick={retry}>
            {copy().tentarDeNovo}
          </button>
        </p>
      ) : (
        <>
          <MarketingBox
            checked={granted}
            disabled={state === 'saving'}
            onChange={(next) => void choose(next)}
          />
          {state === 'saved' && <p role="status">{copy().escolhasSalvas}</p>}
          {state === 'failed' && <p role="alert">{copy().naoDeuParaSalvar}</p>}
        </>
      )}
    </section>
  );
}
