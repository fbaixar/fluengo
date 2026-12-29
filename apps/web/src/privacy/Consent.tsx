// Consentimento deste aparelho (`docs/dispositivos.md`): desmarcado até a pessoa aceitar, e nada
// depende dele. O cartão aparece na trilha depois da primeira lição; em Perfil dá para mudar.
import type { DeviceConsent } from '@fluengo/contracts';
import { useEffect, useState } from 'react';
import { ApiFailure, api as siteApi, type Api } from '../api/client.ts';
import { thisDevice, type Device } from '../device/registration.ts';
import { copy } from '../language/messages/privacy.ts';
import { SecondaryButton } from '../account/shared.tsx';
import '../account/Account.css';
import './privacy.css';

export const consentTextVersion = '2026-12-28';
/** As opções da tela. Para tirar uma, basta tirá-la daqui: ela deixa de ser mostrada e enviada. */
const options = ['statistics', 'ads'] as const;
type Option = (typeof options)[number];
type Choice = Record<Option, boolean>;

const text = (option: Option) =>
  option === 'statistics'
    ? { title: copy().estatistica, detail: copy().estatisticaTexto }
    : { title: copy().publicidade, detail: copy().publicidadeTexto };

const nothing: Choice = { statistics: false, ads: false };
const chosen = (consent: DeviceConsent): Choice => ({
  statistics: consent.statistics.granted,
  ads: consent.ads.granted,
});

/** Lembra que este navegador já respondeu, para não perguntar ao servidor a cada visita. */
const decidedKey = 'fluengo.consent';
function alreadyDecided() {
  try {
    return localStorage.getItem(decidedKey) !== null;
  } catch {
    return false;
  }
}
function rememberDecision() {
  try {
    localStorage.setItem(decidedKey, consentTextVersion);
  } catch {
    // Sem armazenamento, o servidor responde da próxima vez.
  }
}

interface Props {
  api?: Api;
  device?: Pick<Device, 'ready' | 'recover'>;
}

async function onDevice<T>(device: NonNullable<Props['device']>, call: () => Promise<T>) {
  await device.ready();
  try {
    return await call();
  } catch (error) {
    if (!(error instanceof ApiFailure) || error.code !== 'UNAUTHENTICATED') throw error;
    await device.recover();
    return call();
  }
}

const save = (api: Api, device: NonNullable<Props['device']>, choice: Choice) =>
  onDevice(device, () =>
    api.setDeviceConsent(
      Object.fromEntries(
        options.map((option) => [
          option,
          { granted: choice[option], textVersion: consentTextVersion },
        ]),
      ),
    ),
  );

function Choices({ choice, onChange }: { choice: Choice; onChange: (next: Choice) => void }) {
  return (
    <div className="consent-options">
      {options.map((option) => (
        <label key={option} className="flu-account-checkbox">
          <input
            type="checkbox"
            checked={choice[option]}
            onChange={(event) => onChange({ ...choice, [option]: event.target.checked })}
          />
          <span>
            <strong>{text(option).title}</strong>
            <span className="consent-detail">{text(option).detail}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

export function ConsentCard({ api = siteApi, device = thisDevice }: Props) {
  const [choice, setChoice] = useState<Choice>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (alreadyDecided()) return;
    let gone = false;
    onDevice(device, () => api.deviceConsent()).then(
      (consent) => {
        if (options.some((option) => consent[option].decidedAt !== null)) rememberDecision();
        else if (!gone) setChoice(nothing);
      },
      // Sem resposta, não pergunta agora: nada depende disto.
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [api, device]);

  if (!choice) return null;
  const decide = async (next: Choice) => {
    setPending(true);
    setFailed(false);
    try {
      await save(api, device, next);
      rememberDecision();
      setChoice(undefined);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };
  return (
    <section className="flu-account consent-card" aria-labelledby="consent-title">
      <h2 id="consent-title">{copy().voceDecide}</h2>
      <p>{copy().tudoFunciona}</p>
      <Choices choice={choice} onChange={setChoice} />
      {failed && <p role="alert">{copy().naoDeuParaSalvar}</p>}
      <div className="consent-actions">
        <SecondaryButton disabled={pending} onClick={() => void decide(choice)}>
          {copy().salvarEscolhas}
        </SecondaryButton>
        <SecondaryButton disabled={pending} onClick={() => void decide(nothing)}>
          {copy().continuarSemAceitar}
        </SecondaryButton>
      </div>
    </section>
  );
}

export function PrivacyScreen({ api = siteApi, device = thisDevice }: Props) {
  const [choice, setChoice] = useState<Choice>();
  const [state, setState] = useState<'loading' | 'failed' | 'ready' | 'saving' | 'saved'>(
    'loading',
  );
  const [refused, setRefused] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let gone = false;
    setState('loading');
    onDevice(device, () => api.deviceConsent()).then(
      (consent) => {
        if (gone) return;
        setChoice(chosen(consent));
        setState('ready');
      },
      () => !gone && setState('failed'),
    );
    return () => {
      gone = true;
    };
  }, [api, device, attempt]);

  const submit = async (next: Choice) => {
    setState('saving');
    setRefused(false);
    try {
      await save(api, device, next);
      rememberDecision();
      setState('saved');
    } catch {
      setRefused(true);
      setState('ready');
    }
  };

  return (
    <section className="flu-account privacy-screen" aria-labelledby="privacy-title">
      <h1 id="privacy-title" className="flu-account-title">
        {copy().privacidade}
      </h1>
      <h2>{copy().oQueFicaGuardado}</h2>
      <p>{copy().guardadoAparelho}</p>
      <p>{copy().guardadoProgresso}</p>
      <p>{copy().guardadoSemConta}</p>
      <h2>{copy().comunidade}</h2>
      <p>{copy().comunidadeMostra}</p>
      <p>{copy().comunidadeGuarda}</p>
      <h2>{copy().suasEscolhas}</h2>
      <p>{copy().tudoFunciona}</p>
      {state === 'loading' ? (
        <p>{copy().carregando}</p>
      ) : state === 'failed' || !choice ? (
        <p role="alert">
          {copy().naoDeuParaCarregar}{' '}
          <button type="button" className="link" onClick={() => setAttempt((n) => n + 1)}>
            {copy().tentarDeNovo}
          </button>
        </p>
      ) : (
        <>
          <Choices
            choice={choice}
            onChange={(next) => {
              setChoice(next);
              setState('ready');
            }}
          />
          {refused && <p role="alert">{copy().naoDeuParaSalvar}</p>}
          {state === 'saved' && <p role="status">{copy().escolhasSalvas}</p>}
          <SecondaryButton
            pending={state === 'saving'}
            pendingLabel={copy().salvando}
            onClick={() => void submit(choice)}
          >
            {copy().salvarEscolhas}
          </SecondaryButton>
        </>
      )}
    </section>
  );
}
