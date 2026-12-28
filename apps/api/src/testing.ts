// Apoio dos testes: API real escutando em porta livre, banco próprio e e-mails em memória.
// Com TEST_DATABASE_URL (CI), cada banco de teste é um banco novo no PostgreSQL real.
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { createStore } from './account/store.ts';
import { buildApp } from './app.ts';
import { emptyCatalog, type Catalog } from './catalog.ts';
import { loadConfig } from './config.ts';
import type { ConversationProvider } from './conversation/provider.ts';
import { openDatabase, type Database } from './db/client.ts';
import type { Mail } from './mail.ts';

export const origin = 'http://localhost:5173';

export interface TestDatabase {
  /** Só no PostgreSQL. */
  url?: string;
  open(): Promise<Database>;
  drop(): Promise<void>;
}

/** `persistent` guarda os dados entre um `open` e outro, para testar reinício. */
export async function createTestDatabase(persistent = false): Promise<TestDatabase> {
  const server = process.env.TEST_DATABASE_URL;
  if (!server) {
    const dataDir = persistent ? mkdtempSync(join(tmpdir(), 'fluengo-db-')) : undefined;
    return {
      open: () => openDatabase(dataDir ? { dataDir } : {}),
      drop: async () => {
        if (dataDir) rmSync(dataDir, { recursive: true, force: true });
      },
    };
  }
  const name = `fluengo_test_${randomBytes(6).toString('hex')}`;
  const admin = async (statement: string) => {
    const client = new pg.Client({ connectionString: server });
    await client.connect();
    try {
      await client.query(statement);
    } finally {
      await client.end();
    }
  };
  await admin(`create database ${name}`);
  const url = new URL(server);
  url.pathname = `/${name}`;
  return {
    url: url.href,
    open: () => openDatabase({ databaseUrl: url.href }),
    drop: () => admin(`drop database ${name} with (force)`),
  };
}

export interface RequestOptions {
  body?: unknown;
  /** Corpo enviado como está, para testar JSON quebrado. */
  raw?: string;
  cookie?: string | undefined;
  token?: string | undefined;
  origin?: string | null;
  headers?: Record<string, string>;
}

export interface Reply {
  status: number;
  headers: Headers;
  text: string;
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  body: any;
  /** `nome=valor` pronto para mandar de volta. */
  cookie: string | undefined;
}

export async function send(
  url: string,
  method: string,
  path: string,
  options: RequestOptions = {},
): Promise<Reply> {
  const headers: Record<string, string> = { ...options.headers };
  const changes = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const from = options.origin === undefined ? (changes ? origin : null) : options.origin;
  if (from !== null) headers.origin = from;
  if (options.cookie) headers.cookie = options.cookie;
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  const payload =
    options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
  if (payload !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(url + path, {
    method,
    headers,
    ...(payload === undefined ? {} : { body: payload }),
  });
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    text,
    body: text ? JSON.parse(text) : undefined,
    cookie: response.headers.getSetCookie()[0]?.split(';')[0],
  };
}

export interface TestAppOptions {
  env?: Record<string, string>;
  database?: TestDatabase;
  catalog?: Catalog;
  conversation?: ConversationProvider;
  logStream?: { write(line: string): void };
}

export async function startTestApp(options: TestAppOptions = {}) {
  const database = options.database ?? (await createTestDatabase());
  const db = await database.open();
  await db.migrate();
  const mails: Mail[] = [];
  let offset = 0;
  const app = buildApp({
    config: loadConfig({ APP_ORIGIN: origin, ...options.env }),
    db,
    mailer: { send: async (mail) => void mails.push(mail) },
    catalog: options.catalog ?? emptyCatalog(),
    ...(options.conversation ? { conversation: options.conversation } : {}),
    now: () => new Date(Date.now() + offset),
    ...(options.logStream ? { logger: { level: 'trace', stream: options.logStream } } : {}),
  });
  const url = await app.listen({ host: '127.0.0.1', port: 0 });

  const request = (method: string, path: string, init?: RequestOptions) =>
    send(url, method, path, init);

  /** Espera os envios em segundo plano e devolve o último e-mail para o endereço. */
  async function mailTo(email: string): Promise<Mail | undefined> {
    await app.mailIdle();
    return mails.findLast((mail) => mail.to === email);
  }
  async function codeFor(email: string): Promise<string> {
    const code = /\b\d{6}\b/.exec((await mailTo(email))?.text ?? '')?.[0];
    if (!code) throw new Error('nenhum código enviado');
    return code;
  }
  async function register(email: string, password = 'senha-segura-1', client = 'web') {
    const asked = await request('POST', '/account/registration', { body: { email } });
    const reply = await request('POST', '/account/registration/confirm', {
      body: {
        requestId: asked.body.requestId,
        email,
        code: await codeFor(email),
        password,
        client,
      },
    });
    if (reply.status !== 200) throw new Error(`cadastro falhou: ${reply.status} ${reply.text}`);
    return reply;
  }

  return {
    url,
    app,
    db,
    mails,
    request,
    mailTo,
    codeFor,
    register,
    advance: (seconds: number) => void (offset += seconds * 1000),
    /** A limpeza de hora em hora, no relógio do teste. */
    purge: () => createStore(db.orm, () => new Date(Date.now() + offset)).purgeExpired(),
    async reset() {
      await app.mailIdle();
      await db.clear();
      mails.length = 0;
      offset = 0;
    },
    async close() {
      await app.close();
      await db.close();
      if (!options.database) await database.drop();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof startTestApp>>;
