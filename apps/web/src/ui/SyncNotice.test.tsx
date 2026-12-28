// @vitest-environment jsdom
// O aviso só promete o que é verdade neste navegador.
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '../data/session.tsx';
import type { Device } from '../device/registration.ts';
import { SyncNotice } from './SyncNotice.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function device(kept: 'kept' | 'refused'): Device {
  return {
    visit: () => null,
    ready: async () => false,
    renew: async () => false,
    recover: async () => false,
    subscribe: () => () => {},
    kept: () => kept,
    watch: () => () => {},
  };
}

const show = (kept: 'kept' | 'refused') =>
  render(
    <MemoryRouter>
      <SessionProvider device={device(kept)}>
        <SyncNotice done="Lição guardada." />
      </SessionProvider>
    </MemoryRouter>,
  );

describe('aviso do que está guardado', () => {
  it('sem cookie, diz que nada está sendo salvo e o que fazer', () => {
    show('refused');
    const notice = screen.getByRole('status').textContent;
    expect(notice).toContain('não está guardando o cookie');
    expect(notice).toContain('As lições funcionam');
    expect(notice).toContain('Libere os cookies');
    expect(screen.queryByText('Lição guardada.')).toBeNull();
  });

  it('com o cookie guardado, confirma a lição', () => {
    show('kept');
    expect(screen.getByRole('status').textContent).toBe('Lição guardada.');
  });

  it('avisa do registro antigo que não pôde ser enviado e continua guardado', () => {
    localStorage.setItem(
      'fluengo.guest.v1.event.quebrado',
      JSON.stringify({ order: '1', event: { kind: 'lessonCompleted' } }),
    );
    show('kept');
    expect(screen.getByRole('status').textContent).toContain(
      '1 registro antigo deste navegador não pôde ser enviado. Ele continua guardado aqui.',
    );
  });
});
