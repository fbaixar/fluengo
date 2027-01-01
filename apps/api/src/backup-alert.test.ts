import { expect, it, vi } from 'vitest';
import { backupAlertMessage, backupAlertRecipient, sendBackupAlert } from './backup-alert.ts';
import type { SmtpConfig } from './config.ts';
import type { Mail } from './mail.ts';

const smtp = {
  SMTP_HOST: 'smtp.invalid',
  MAIL_FROM: 'Fluengo <teste@example.invalid>',
};

it('monta o aviso com destinatário, servidor e horário', () => {
  const mail = backupAlertMessage('dono@example.invalid', {
    host: 'vps',
    now: new Date('2026-01-02T03:04:05Z'),
  });
  expect(mail.to).toBe('dono@example.invalid');
  expect(mail.subject).toBe('O backup do Fluengo falhou');
  expect(mail.text).toContain('vps');
  expect(mail.text).toContain('2026-01-02T03:04:05.000Z');
  expect(mail.text).toContain('backup.sh');
});

it('desliga o aviso quando o destinatário está vazio', async () => {
  expect(backupAlertRecipient({})).toBeUndefined();
  expect(backupAlertRecipient({ BACKUP_ALERT_TO: '   ' })).toBeUndefined();
  const send = vi.fn();
  expect(await sendBackupAlert({ ...smtp, BACKUP_ALERT_TO: ' ' }, () => ({ send }))).toBe(false);
  expect(send).not.toHaveBeenCalled();
});

it('envia pelo SMTP configurado, com o destinatário aparado', async () => {
  const send = vi.fn<(mail: Mail) => Promise<void>>(async () => {});
  let seen: SmtpConfig | undefined;
  const result = await sendBackupAlert(
    {
      ...smtp,
      BACKUP_ALERT_TO: ' dono@example.invalid ',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
    },
    (config) => {
      seen = config;
      return { send };
    },
  );
  expect(result).toBe(true);
  expect(seen).toMatchObject({ host: 'smtp.invalid', port: 465, secure: true });
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0]).toMatchObject({
    to: 'dono@example.invalid',
    subject: 'O backup do Fluengo falhou',
  });
});

it('falha sem SMTP configurado', async () => {
  await expect(
    sendBackupAlert({ MAIL_FROM: smtp.MAIL_FROM, BACKUP_ALERT_TO: 'dono@example.invalid' }),
  ).rejects.toThrow('SMTP não configurado');
});
