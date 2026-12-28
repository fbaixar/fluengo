// Aparelhos ligados à conta: ver e desconectar um (`docs/dispositivos.md`).
import type { Device } from '@fluengo/contracts';
import { useEffect, useState } from 'react';
import { api as siteApi, type Api } from '../api/client.ts';
import { formatDate } from '../language/locale.ts';
import { copy } from '../language/messages/privacy.ts';
import { PrimaryButton, SecondaryButton } from '../account/shared.tsx';
import '../account/Account.css';
import './privacy.css';

type Listed = Device & { current: boolean };

const name = (device: Listed) =>
  device.platform === 'android' ? copy().celularAndroid : copy().navegador;

export function DevicesScreen({ api = siteApi, onLeft }: { api?: Api; onLeft: () => void }) {
  const [devices, setDevices] = useState<Listed[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [asked, setAsked] = useState<string>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    setLoadFailed(false);
    api.accountDevices().then(
      (found) => !gone && setDevices(found.devices),
      () => !gone && setLoadFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [api, attempt]);

  const disconnect = async (device: Listed) => {
    setPending(true);
    setFailed(false);
    try {
      await api.disconnectDevice(device.id);
      // A sessão deste navegador acabou junto.
      if (device.current) return onLeft();
      setDevices((list) => list?.filter((item) => item.id !== device.id));
      setAsked(undefined);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="flu-account" aria-labelledby="devices-title">
      <h1 id="devices-title" className="flu-account-title">
        {copy().aparelhos}
      </h1>
      <p>{copy().aparelhosResumo}</p>
      {failed && <p role="alert">{copy().naoDeuParaDesconectar}</p>}
      {loadFailed ? (
        <p role="alert">
          {copy().naoDeuParaCarregar}{' '}
          <button type="button" className="link" onClick={() => setAttempt((n) => n + 1)}>
            {copy().tentarDeNovo}
          </button>
        </p>
      ) : !devices ? (
        <p>{copy().carregando}</p>
      ) : (
        <ul className="device-list">
          {devices.map((device) => {
            const seen = copy().vistoEm(formatDate(new Date(device.lastSeenAt)));
            return (
              <li key={device.id}>
                <strong>{name(device)}</strong>
                {device.current && <span className="tag">{copy().esteAparelho}</span>}
                <p>{seen}</p>
                {asked === device.id ? (
                  <>
                    <p>{device.current ? copy().desconectarEste : copy().desconectarOutro}</p>
                    <div className="consent-actions">
                      <PrimaryButton
                        tone="danger"
                        pending={pending}
                        pendingLabel={copy().desconectando}
                        onClick={() => void disconnect(device)}
                      >
                        {copy().confirmar}
                      </PrimaryButton>
                      <SecondaryButton disabled={pending} onClick={() => setAsked(undefined)}>
                        {copy().cancelar}
                      </SecondaryButton>
                    </div>
                  </>
                ) : (
                  <SecondaryButton
                    aria-label={`${copy().desconectar}: ${name(device)}. ${seen}`}
                    onClick={() => {
                      setFailed(false);
                      setAsked(device.id);
                    }}
                  >
                    {copy().desconectar}
                  </SecondaryButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
