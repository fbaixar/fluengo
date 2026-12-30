// Toda a configuração vem do ambiente e é conferida na partida.
import { isIP } from 'node:net';
import { join } from 'node:path';
import { conversationPolicy } from '@fluengo/contracts';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  from: string;
  auth?: { user: string; pass: string };
}

export interface ConversationConfig {
  /** Sem provedor a chamada de voz fica desligada. */
  provider: 'gemini' | 'fake' | undefined;
  apiKey: string | undefined;
  model: string;
  dailyLimit: number;
  ipLimit: number;
  /** Pedidos à IA por conta em um dia. */
  accountLimit: number;
  maxTurns: number;
  timeoutMs: number;
}

export interface Config {
  conversation: ConversationConfig;
  production: boolean;
  host: string;
  port: number;
  databaseUrl: string | undefined;
  dataDir: string;
  contentDir: string;
  /** `true` quando CONTENT_DIR foi informado: aí a pasta precisa existir. */
  contentRequired: boolean;
  origins: string[];
  trustProxy: false | string[];
  smtp: SmtpConfig | undefined;
  /** Visitante parado por mais que isto é apagado. */
  deviceIdleDays: number;
}

export type Env = Record<string, string | undefined>;

const repository = join(import.meta.dirname, '../../..');
const devOrigins = 'http://localhost:5173,http://127.0.0.1:5173';

function fail(name: string, reason: string): never {
  throw new Error(`Configuração inválida: ${name} ${reason}`);
}

function port(env: Env, name: string, fallback: number): number {
  const value = Number(env[name] || fallback);
  if (!Number.isInteger(value) || value < 0 || value > 65535) fail(name, 'não é uma porta');
  return value;
}

/**
 * `false` ou os endereços dos proxies à frente (IPs, redes ou nomes como `loopback`).
 * Sem "confie em todos" nem contagem de saltos, que o Fastify 5 não sabe validar.
 */
function trustProxy(value: string): Config['trustProxy'] {
  if (value === 'false') return false;
  const named = ['loopback', 'linklocal', 'uniquelocal'];
  const list = value.split(',').map((item) => item.trim());
  if (list.every((item) => named.includes(item) || isIP(item.split('/')[0]!) !== 0)) return list;
  return fail('TRUST_PROXY', 'deve ser false ou uma lista de IPs e redes dos proxies');
}
function origins(value: string, production: boolean): string[] {
  return value.split(',').map((item) => {
    const origin = item.trim();
    if (!URL.canParse(origin) || new URL(origin).origin !== origin) {
      fail('APP_ORIGIN', `tem uma origem inválida: "${origin}" (use esquema://host[:porta])`);
    }
    if (production && !origin.startsWith('https://')) fail('APP_ORIGIN', 'exige https em produção');
    return origin;
  });
}

/** Sem repetir o valor na mensagem: ele carrega a senha do banco. */
function databaseUrl(value: string): string {
  const protocol = URL.canParse(value) ? new URL(value).protocol : '';
  if (protocol !== 'postgres:' && protocol !== 'postgresql:') {
    fail(
      'DATABASE_URL',
      'não é um endereço postgres:// válido (codifique caracteres especiais da senha)',
    );
  }
  return value;
}

function positive(env: Env, name: string, fallback: number, max: number): number {
  const value = Number(env[name] || fallback);
  if (!Number.isInteger(value) || value < 1 || value > max) {
    fail(name, `deve ser um inteiro de 1 a ${max}`);
  }
  return value;
}

/** A chave nunca entra em mensagem de erro. O provedor falso é só para desenvolver. */
function conversation(env: Env, production: boolean): ConversationConfig {
  const asked = env.CONVERSATION_PROVIDER;
  if (asked && asked !== 'fake') fail('CONVERSATION_PROVIDER', 'aceita só "fake"');
  if (asked && production) fail('CONVERSATION_PROVIDER', 'não vale em produção');
  const apiKey = env.GEMINI_API_KEY?.trim() || undefined;
  return {
    provider: asked ? 'fake' : apiKey ? 'gemini' : undefined,
    apiKey,
    model: env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    dailyLimit: positive(env, 'CONVERSATION_DAILY_LIMIT', 200, 100_000),
    ipLimit: positive(env, 'CONVERSATION_IP_LIMIT', 60, 100_000),
    accountLimit: positive(env, 'CONVERSATION_ACCOUNT_LIMIT', 60, 100_000),
    maxTurns: positive(env, 'CONVERSATION_MAX_TURNS', 20, conversationPolicy.maxTurns),
    timeoutMs: positive(env, 'CONVERSATION_TIMEOUT_MS', 12_000, 60_000),
  };
}

export function loadConfig(env: Env): Config {
  const production = env.NODE_ENV === 'production';
  const required = (name: string) => env[name] || fail(name, 'é obrigatória em produção');
  if (production) {
    for (const name of ['DATABASE_URL', 'SMTP_HOST', 'MAIL_FROM', 'APP_ORIGIN', 'TRUST_PROXY']) {
      required(name);
    }
  }

  let smtp: SmtpConfig | undefined;
  if (env.SMTP_HOST) {
    const secure = env.SMTP_SECURE === 'true';
    smtp = {
      host: env.SMTP_HOST,
      port: port(env, 'SMTP_PORT', secure ? 465 : 587),
      secure,
      requireTLS: production && !secure,
      from: env.MAIL_FROM || fail('MAIL_FROM', 'é obrigatória com SMTP_HOST'),
      ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? '' } } : {}),
    };
  }

  return {
    production,
    host: env.HOST || '127.0.0.1',
    port: port(env, 'PORT', 3000),
    databaseUrl: env.DATABASE_URL ? databaseUrl(env.DATABASE_URL) : undefined,
    dataDir: env.DATA_DIR || join(repository, '.data'),
    contentDir: env.CONTENT_DIR || join(repository, 'content'),
    contentRequired: Boolean(env.CONTENT_DIR),
    origins: origins(env.APP_ORIGIN || devOrigins, production),
    trustProxy: trustProxy(env.TRUST_PROXY || 'false'),
    smtp,
    deviceIdleDays: positive(env, 'DEVICE_IDLE_DAYS', 180, 3650),
    conversation: conversation(env, production),
  };
}
