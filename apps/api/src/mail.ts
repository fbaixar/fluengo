import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTransport } from 'nodemailer';
import type { SmtpConfig } from './config.ts';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export interface Mailer {
  send(mail: Mail): Promise<void>;
}

export function smtpMailer({ from, ...options }: SmtpConfig): Mailer {
  const transport = createTransport({
    ...options,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return {
    async send(mail) {
      await transport.sendMail({ from, ...mail });
    },
  };
}

/** Fora de produção, sem SMTP: cada mensagem vira um arquivo em `.data/emails`. */
export function fileMailer(folder: string): Mailer {
  return {
    async send({ to, subject, text }) {
      await mkdir(folder, { recursive: true });
      const name = `${Date.now()}-${randomBytes(4).toString('hex')}.txt`;
      await writeFile(join(folder, name), `Para: ${to}\nAssunto: ${subject}\n\n${text}\n`, 'utf8');
    },
  };
}

// Outra pessoa pode pedir um código para este endereço, e ele não serve ao seu pedido.
const several = 'Recebeu mais de um código? Se um não funcionar, tente o outro ou peça um novo.';

const sign = '\n\nAté já,\nFlui, do Fluengo';

export const messages = {
  registrationCode: (to: string, code: string): Mail => ({
    to,
    subject: 'Seu código para entrar no Fluengo',
    text: `Oi! Que bom ter você por aqui.

Seu código de cadastro é ${code}. Ele vale por 15 minutos e só pode ser usado uma vez.
${several}

Se você não pediu este código, pode ignorar esta mensagem.${sign}`,
  }),
  alreadyRegistered: (to: string): Mail => ({
    to,
    subject: 'Você já tem uma conta no Fluengo',
    text: `Oi! Alguém pediu um cadastro com este e-mail, mas você já tem uma conta.

É só entrar com seu e-mail e sua senha. Se não lembrar a senha, toque em "Esqueci minha senha" na tela de entrada.

Se não foi você, pode ignorar: nada mudou.${sign}`,
  }),
  passwordResetCode: (to: string, code: string): Mail => ({
    to,
    subject: 'Seu código para criar uma senha nova',
    text: `Oi! Vamos criar uma senha nova.

Seu código é ${code}. Ele vale por 15 minutos e só pode ser usado uma vez.
${several}

Se você não pediu, pode ignorar: sua senha continua a mesma.${sign}`,
  }),
};
