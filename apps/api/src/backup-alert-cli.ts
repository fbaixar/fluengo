// Envia o aviso de falha do backup diário. Chamado por infra/backup.sh no contêiner da API.
import { sendBackupAlert } from './backup-alert.ts';

try {
  await sendBackupAlert(process.env);
} catch {
  // Sem detalhes: o erro do SMTP pode carregar dados da conexão.
  console.error('Não foi possível enviar o aviso de backup.');
  process.exitCode = 1;
}
