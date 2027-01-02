import type { LearnerLocale } from '@fluengo/contracts';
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

const severalEs =
  '¿Recibiste más de un código? Si uno no funciona, prueba con el otro o pide uno nuevo.';
const signEs = '\n\nNos vemos pronto,\nFlui, de Fluengo';
const spanish: typeof messages = {
  registrationCode: (to, code) => ({
    to,
    subject: 'Tu código para entrar a Fluengo',
    text: `¡Hola! Qué alegría tenerte por aquí.

Tu código de registro es ${code}. Es válido por 15 minutos y solo puedes usarlo una vez.
${severalEs}

Si no pediste este código, puedes ignorar este mensaje.${signEs}`,
  }),
  alreadyRegistered: (to) => ({
    to,
    subject: 'Ya tienes una cuenta en Fluengo',
    text: `¡Hola! Alguien intentó registrarse con este correo, pero ya tienes una cuenta.

Inicia sesión con tu correo y tu contraseña. Si no recuerdas la contraseña, toca "Olvidé mi contraseña" en la pantalla de inicio de sesión.

Si no fuiste tú, puedes ignorar este mensaje. Nada cambió.${signEs}`,
  }),
  passwordResetCode: (to, code) => ({
    to,
    subject: 'Tu código para crear una contraseña nueva',
    text: `¡Hola! Vamos a crear una contraseña nueva.

Tu código es ${code}. Es válido por 15 minutos y solo puedes usarlo una vez.
${severalEs}

Si no lo pediste, puedes ignorar este mensaje. Tu contraseña sigue siendo la misma.${signEs}`,
  }),
};
export const subjectsEn = {
  registrationCode: 'Your code to sign in to Fluengo',
  alreadyRegistered: 'You already have a Fluengo account',
  passwordResetCode: 'Your code to create a new password',
} as const;

const severalEn =
  "Got more than one code? If one doesn't work, try the other one or request a new one.";
const signEn = '\n\nSee you soon,\nFlui, from Fluengo';
const codeIt = (code: string) =>
  `Il tuo codice è ${code}. Vale 15 minuti e può essere usato una sola volta. Se hai richiesto più codici, usa il più recente. Se non hai fatto tu la richiesta, ignora questa email.\n\nFluengo`;
const messagesIt: typeof messages = {
  registrationCode: (to, code) => ({
    to,
    subject: 'Il tuo codice per iscriverti a Fluengo',
    text: 'Ciao! Crea il tuo account Fluengo. ' + codeIt(code),
  }),
  alreadyRegistered: (to) => ({
    to,
    subject: 'Hai già un account Fluengo',
    text: 'Ciao! Qualcuno ha provato a registrarsi con questa email. Hai già un account. Accedi con email e password. Se non ricordi la password, scegli “Ho dimenticato la password”. Se non hai fatto tu la richiesta, ignora questa email. Non è cambiato nulla.\n\nFluengo',
  }),
  passwordResetCode: (to, code) => ({
    to,
    subject: 'Reimposta la password di Fluengo',
    text: 'Ciao! Per creare una nuova password usa questo codice. ' + codeIt(code),
  }),
};
export const messagesEn: typeof messages = {
  registrationCode: (to, code) => ({
    to,
    subject: subjectsEn.registrationCode,
    text: `Hi! Glad to have you here.

Your sign-up code is ${code}. It's valid for 15 minutes and can only be used once.
${severalEn}

If you didn't request this code, you can ignore this email.${signEn}`,
  }),
  alreadyRegistered: (to) => ({
    to,
    subject: subjectsEn.alreadyRegistered,
    text: `Hi! Someone tried to sign up with this email, but you already have an account.

Just sign in with your email and password. If you don't remember your password, tap "Forgot my password" on the sign-in screen.

If this wasn't you, you can ignore this email: nothing has changed.${signEn}`,
  }),
  passwordResetCode: (to, code) => ({
    to,
    subject: subjectsEn.passwordResetCode,
    text: `Hi! Let's create a new password.

Your code is ${code}. It's valid for 15 minutes and can only be used once.
${severalEn}

If you didn't request it, you can ignore this email: your password stays the same.${signEn}`,
  }),
};

export function messagesFor(locale: LearnerLocale = 'pt-BR') {
  if (locale === 'it-IT') return messagesIt;
  return locale === 'en-US' ? messagesEn : locale === 'es-CO' ? spanish : messages;
}
