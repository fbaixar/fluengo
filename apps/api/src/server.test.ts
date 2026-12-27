// Partida de verdade: configuração, migração, e-mail, produção e reinício.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config.ts';
import { smtpMailer } from './mail.ts';
import { start } from './start.ts';
import { createTestDatabase, origin, send, startTestApp } from './testing.ts';

// Vários testes fazem muitos scrypt de verdade; nos runners do CI passam dos 5 s padrão.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const temp = mkdtempSync(join(tmpdir(), 'fluengo-server-'));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

const production = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://fluengo@127.0.0.1:1/fluengo',
  APP_ORIGIN: 'https://fluengo.example',
  TRUST_PROXY: 'loopback',
  SMTP_HOST: 'smtp.fluengo.example',
  MAIL_FROM: 'Fluengo <oi@fluengo.example>',
};

describe('configuração de produção', () => {
  it('aceita a configuração completa', () => {
    expect(loadConfig(production).production).toBe(true);
  });

  it.each(['DATABASE_URL', 'SMTP_HOST', 'MAIL_FROM', 'APP_ORIGIN', 'TRUST_PROXY'])(
    'falha sem %s',
    (name) => {
      const env: Record<string, string> = { ...production };
      delete env[name];
      expect(() => loadConfig(env)).toThrow(name);
    },
  );

  it.each([
    ['TRUST_PROXY', 'true'],
    ['TRUST_PROXY', '1'],
    ['APP_ORIGIN', 'http://fluengo.example'],
    ['APP_ORIGIN', 'https://fluengo.example/caminho'],
    ['PORT', 'abc'],
  ])('recusa %s=%s', (name, value) => {
    expect(() => loadConfig({ ...production, [name]: value })).toThrow(name);
  });

  it.each([
    'nao-e-url',
    'mysql://fluengo:segredo-do-banco@db/fluengo',
    'postgres://fluengo:segredo-do-banco@:porta/fluengo',
  ])('recusa DATABASE_URL malformada sem repetir o valor', (value) => {
    const load = () => loadConfig({ ...production, DATABASE_URL: value });
    expect(load).toThrow('DATABASE_URL');
    expect(load).not.toThrow('segredo-do-banco');
  });

  it('o processo não sobe com DATABASE_URL malformada', () => {
    const env = {
      ...production,
      DATABASE_URL: 'postgres://fluengo:segredo#do-banco@db/fluengo',
      PATH: process.env.PATH ?? '',
    };
    const run = spawnSync(process.execPath, [join(import.meta.dirname, 'server.ts')], {
      env,
      encoding: 'utf8',
      timeout: 20_000,
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('DATABASE_URL');
    expect(run.stderr).not.toContain('segredo');
  });

  it.each(['DATABASE_URL', 'SMTP_HOST'])('o processo não sobe sem %s', (name) => {
    const env: Record<string, string> = { ...production, PATH: process.env.PATH ?? '' };
    delete env[name];
    const run = spawnSync(process.execPath, [join(import.meta.dirname, 'server.ts')], {
      env,
      encoding: 'utf8',
      timeout: 20_000,
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(name);
  });

  it('o cookie é Secure e tem o prefixo __Host-', async () => {
    const t = await startTestApp({
      env: { ...production, APP_ORIGIN: origin.replace('http', 'https') },
    });
    try {
      const secure = origin.replace('http', 'https');
      const asked = await t.request('POST', '/account/registration', {
        origin: secure,
        body: { email: 'ana@example.com' },
      });
      const done = await t.request('POST', '/account/registration/confirm', {
        origin: secure,
        body: {
          requestId: asked.body.requestId,
          email: 'ana@example.com',
          code: await t.codeFor('ana@example.com'),
          password: 'senha-segura-1',
          client: 'web',
        },
      });
      const [cookie, device] = done.headers.getSetCookie();
      expect(cookie).toMatch(/^__Host-fluengo_session=/);
      expect(cookie).toContain('Secure');
      expect(device).toMatch(/^__Host-fluengo_device=/);
      expect(device).toContain('Secure');
    } finally {
      await t.close();
    }
  });
});

describe('reinício', () => {
  it('mantém conta e sessão', async () => {
    const database = await createTestDatabase(true);
    try {
      const first = await startTestApp({ database });
      const done = await first.register('ana@example.com');
      await first.close();

      const second = await startTestApp({ database });
      const current = await second.request('GET', '/session', { cookie: done.cookie });
      expect(current.body.user.email).toBe('ana@example.com');
      await second.close();
    } finally {
      await database.drop();
    }
  });
});

describe('partida em desenvolvimento', () => {
  it('usa PGlite em pasta, grava o e-mail em arquivo e encerra limpo', async () => {
    const env = { DATA_DIR: join(temp, 'dev'), PORT: '0', APP_ORIGIN: origin };
    const server = await start(env, { logger: false });
    expect((await send(server.url, 'GET', '/ready')).status).toBe(200);
    await send(server.url, 'POST', '/account/registration', {
      body: { email: 'ana@example.com' },
    });
    await server.close();

    const folder = join(temp, 'dev', 'emails');
    const [file] = readdirSync(folder);
    const mail = readFileSync(join(folder, file!), 'utf8');
    expect(mail).toContain('ana@example.com');
    expect(mail).toMatch(/\b\d{6}\b/);
    expect(readdirSync(join(temp, 'dev', 'pglite')).length).toBeGreaterThan(0);
    await expect(send(server.url, 'GET', '/health')).rejects.toThrow();
  });

  it('CONTENT_DIR informado e inexistente impede a partida', async () => {
    await expect(
      start({ DATA_DIR: join(temp, 'x'), PORT: '0', CONTENT_DIR: join(temp, 'nao-existe') }),
    ).rejects.toThrow(/CONTENT_DIR/);
  });
});

describe('encerramento', () => {
  // O Windows não entrega SIGTERM a processos; roda no CI em Linux.
  it.skipIf(process.platform === 'win32')(
    'SIGTERM fecha a API e sai com 0',
    async () => {
      const child = spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], {
        env: { PATH: process.env.PATH, DATA_DIR: join(temp, 'sigterm'), PORT: '0' },
      });
      const exit = new Promise<number | null>((resolve) => child.once('exit', resolve));
      await new Promise<void>((resolve, reject) => {
        child.stdout.on('data', (chunk) => {
          if (String(chunk).includes('Server listening')) resolve();
        });
        void exit.then((code) => reject(new Error(`saiu antes de escutar: ${code}`)));
      });
      child.kill('SIGTERM');
      expect(await exit).toBe(0);
    },
    30_000,
  );
});

describe('SMTP', () => {
  let server: Server | undefined;
  afterAll(() => void server?.close());

  it('entrega a mensagem a um servidor SMTP', async () => {
    let received = '';
    server = createServer((socket) => {
      let data = false;
      socket.write('220 teste\r\n');
      socket.on('data', (chunk) => {
        const line = chunk.toString();
        if (data) {
          received += line;
          if (!line.endsWith('\r\n.\r\n')) return;
          data = false;
          socket.write('250 ok\r\n');
          return;
        }
        if (line.startsWith('DATA')) {
          data = true;
          socket.write('354 manda\r\n');
        } else if (line.startsWith('QUIT')) socket.end('221 tchau\r\n');
        else socket.write('250 ok\r\n');
      });
    });
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as { port: number };
    const mailer = smtpMailer({
      host: '127.0.0.1',
      port,
      secure: false,
      requireTLS: false,
      from: 'oi@fluengo.example',
    });
    await mailer.send({ to: 'ana@example.com', subject: 'Oi', text: 'Seu código é 123456.' });
    expect(received).toContain('To: ana@example.com');
    expect(received).toContain('123456');
  });
});
