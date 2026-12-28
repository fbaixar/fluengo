// @vitest-environment jsdom
import type { DeviceConsent } from '@fluengo/contracts';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '../api/client.ts';
import { ConsentCard, consentTextVersion, PrivacyScreen } from './Consent.tsx';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const none = { granted: false, textVersion: null, decidedAt: null };
const yes = { granted: true, textVersion: consentTextVersion, decidedAt: '2026-12-28T10:00:00Z' };

function server(initial: DeviceConsent = { statistics: none, ads: none }) {
  const state = { consent: initial, unknown: 0 };
  const puts: unknown[] = [];
  const send = vi.fn<typeof fetch>(async (_url, init) => {
    if (state.unknown > 0) {
      state.unknown -= 1;
      return json({ error: { code: 'UNAUTHENTICATED', message: 'x' } }, 401);
    }
    if (init?.method === 'PUT') puts.push(JSON.parse(String(init.body)));
    return json(state.consent);
  });
  const device = { ready: vi.fn(async () => true), recover: vi.fn(async () => true) };
  return { api: createApi(send), device, puts, send, state };
}

const box = (name: RegExp) => screen.findByRole<HTMLInputElement>('checkbox', { name });
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('cartão de consentimento', () => {
  it('vem com as duas opções desmarcadas e botões de mesmo peso', async () => {
    const { api, device } = server();
    render(<ConsentCard api={api} device={device} />);
    expect((await box(/Estatística/)).checked).toBe(false);
    expect((await box(/Publicidade/)).checked).toBe(false);
    expect(button('Salvar escolhas').className).toBe(button('Continuar sem aceitar').className);
  });

  it('quem não mexe não manda nada', async () => {
    const { api, device, puts } = server();
    render(<ConsentCard api={api} device={device} />);
    await box(/Estatística/);
    expect(puts).toEqual([]);
  });

  it('salva só o que a pessoa marcou e não volta a perguntar', async () => {
    const { api, device, puts, send } = server();
    render(<ConsentCard api={api} device={device} />);
    fireEvent.click(await box(/Estatística/));
    fireEvent.click(button('Salvar escolhas'));
    await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull());
    expect(puts).toEqual([
      {
        statistics: { granted: true, textVersion: consentTextVersion },
        ads: { granted: false, textVersion: consentTextVersion },
      },
    ]);
    cleanup();
    const calls = send.mock.calls.length;
    render(<ConsentCard api={api} device={device} />);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(send.mock.calls.length).toBe(calls);
  });

  it('continuar sem aceitar recusa as duas, mesmo marcadas', async () => {
    const { api, device, puts } = server();
    render(<ConsentCard api={api} device={device} />);
    fireEvent.click(await box(/Publicidade/));
    fireEvent.click(button('Continuar sem aceitar'));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toMatchObject({ statistics: { granted: false }, ads: { granted: false } });
  });

  it('não aparece para quem já decidiu neste aparelho', async () => {
    const { api, device, send } = server({ statistics: yes, ads: { ...yes, granted: false } });
    render(<ConsentCard api={api} device={device} />);
    await waitFor(() => expect(send).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 0));
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('com o aparelho desconhecido, registra de novo e tenta uma vez', async () => {
    const { api, device, state } = server();
    state.unknown = 1;
    render(<ConsentCard api={api} device={device} />);
    await box(/Estatística/);
    expect(device.recover).toHaveBeenCalledTimes(1);
  });

  it('se não salvar, avisa e deixa tentar de novo', async () => {
    const { api, device, send } = server();
    render(<ConsentCard api={api} device={device} />);
    await box(/Estatística/);
    send.mockImplementationOnce(async () => json({}, 500));
    fireEvent.click(button('Salvar escolhas'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  });
});

describe('tela de privacidade', () => {
  it('explica o que é guardado e deixa retirar o que foi aceito', async () => {
    const { api, device, puts } = server({ statistics: yes, ads: none });
    render(<PrivacyScreen api={api} device={device} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Privacidade' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'O que fica guardado' })).toBeTruthy();
    const statistics = await box(/Estatística/);
    expect(statistics.checked).toBe(true);
    fireEvent.click(statistics);
    fireEvent.click(button('Salvar escolhas'));
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(puts[0]).toMatchObject({ statistics: { granted: false }, ads: { granted: false } });
  });

  it('sem rede, mostra a explicação e deixa tentar de novo', async () => {
    const { api, device, send } = server();
    send.mockImplementationOnce(async () => {
      throw new TypeError('sem rede');
    });
    render(<PrivacyScreen api={api} device={device} />);
    expect(screen.getByRole('heading', { name: 'O que fica guardado' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await box(/Estatística/)).toBeTruthy();
  });
});
