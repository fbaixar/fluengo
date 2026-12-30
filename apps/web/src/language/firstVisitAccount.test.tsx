// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';

configure({ asyncUtilTimeout: 5000 });

const user = { id: 'u1', email: 'ana@example.com', role: 'user' };
const codeRequest = { requestId: 'r'.repeat(43), expiresInSeconds: 900 };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

function api() {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url === '/api/account/registration' && method === 'POST') return json(codeRequest);
    if (url === '/api/account/registration/confirm' && method === 'POST') return json({ user });
    if (url === '/api/account/password-reset' && method === 'POST') return json(codeRequest);
    if (url === '/api/account/password-reset/confirm' && method === 'POST') return json({ user });
    if (url === '/api/session' && method === 'POST') return json({ user });
    if (url === '/api/session' && method === 'GET') return json({ user: null });
    if (url.startsWith('/api/courses')) return json({ courses: [] });
    return json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
  });
}

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

function browserSpanish() {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-CO', 'pt-BR']);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  browserSpanish();
  vi.stubGlobal('fetch', api());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('conta em espanhol na primeira visita', () => {
  it('cadastro guarda a escolha e mantém a tela de conclusão', async () => {
    open('/criar-conta');
    expect(await screen.findByRole('heading', { name: 'Crear cuenta' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('heading', { name: 'Confirma tu correo' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), {
      target: { value: '123456' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'segredo123' } });
    fireEvent.click(screen.getByLabelText('Tengo 18 años o más'));
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    expect(await screen.findByRole('heading', { name: 'Cuenta creada' })).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem('fluengo.language')).toBe('es-CO'));
    expect(screen.getByRole('heading', { name: 'Cuenta creada' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('es-CO');
  });

  it('recuperação de senha guarda a escolha e mantém a tela de conclusão', async () => {
    open('/recuperar-senha');
    expect(await screen.findByRole('heading', { name: 'Recuperar contraseña' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByRole('heading', { name: 'Confirma el código' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), {
      target: { value: '123456' },
    });
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'segredo123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(await screen.findByRole('heading', { name: 'Contraseña actualizada' })).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem('fluengo.language')).toBe('es-CO'));
    expect(screen.getByRole('heading', { name: 'Contraseña actualizada' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('es-CO');
  });

  it('entrada guarda a escolha e abre o perfil em espanhol', async () => {
    open('/entrar');
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'segredo123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

    expect(await screen.findByRole('heading', { name: 'Perfil' })).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem('fluengo.language')).toBe('es-CO'));
    expect(document.documentElement.lang).toBe('es-CO');
    expect(screen.getByText('Cerrar sesión')).toBeTruthy();
  });
});

it('trocar o idioma não remonta a tela no meio de um fluxo', async () => {
  open('/criar-conta');
  await screen.findByRole('heading', { name: 'Crear cuenta' });
  fireEvent.change(screen.getByLabelText('Correo electrónico'), {
    target: { value: 'ana@example.com' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  expect(await screen.findByRole('heading', { name: 'Confirma tu correo' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), {
    target: { value: '123456' },
  });
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'segredo123' } });

  fireEvent(window, new StorageEvent('storage', { key: 'fluengo.language', newValue: 'pt-BR' }));

  expect(await screen.findByRole('heading', { name: 'Confirme seu e-mail' })).toBeTruthy();
  expect((screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement).value).toBe('123456');
  expect((screen.getByLabelText('Senha') as HTMLInputElement).value).toBe('segredo123');
  expect(document.documentElement.lang).toBe('pt-BR');
});
