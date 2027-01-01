// Aviso ao dono quando o backup diário falha. Chamado por infra/backup.sh dentro do contêiner da API.
import { hostname } from 'node:os';
import { loadConfig, type Env, type SmtpConfig } from './config.ts';
import { smtpMailer, type Mail, type Mailer } from './mail.ts';

export function backupAlertRecipient(env: Env): string | undefined {
  return env.BACKUP_ALERT_TO?.trim() || undefined;
}

export function backupAlertMessage(
  to: string,
  { host = hostname(), now = new Date() }: { host?: string; now?: Date } = {},
): Mail {
  return {
    to,
    subject: 'O backup do Fluengo falhou',
    text: `Olá!

O backup automático do Fluengo não terminou com sucesso em ${host}, às ${now.toISOString()}.

Confira o log do backup (na VPS, /var/log/fluengo-backup.log) e rode "sh infra/backup.sh" para ver o erro. Vale também conferir o espaço em disco e o contêiner do banco.

Esta mensagem foi enviada automaticamente.`,
  };
}

/** Devolve false quando BACKUP_ALERT_TO está vazio ou só com espaços (aviso desligado). */
export async function sendBackupAlert(
  env: Env,
  createMailer: (smtp: SmtpConfig) => Mailer = smtpMailer,
): Promise<boolean> {
  const to = backupAlertRecipient(env);
  if (!to) return false;
  const config = loadConfig(env);
  if (!config.smtp) throw new Error('SMTP não configurado');
  await createMailer(config.smtp).send(backupAlertMessage(to));
  return true;
}
