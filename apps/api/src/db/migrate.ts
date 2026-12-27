// Aplica as migrações: `npm run db:migrate -w @fluengo/api`.
import { join } from 'node:path';
import { loadConfig } from '../config.ts';
import { openDatabase } from './client.ts';

// Só o banco importa aqui: a migração não precisa de SMTP nem de origem.
const { DATABASE_URL, DATA_DIR, NODE_ENV } = process.env;
if (NODE_ENV === 'production' && !DATABASE_URL) {
  console.error('Configuração inválida: DATABASE_URL é obrigatória em produção');
  process.exit(1);
}
try {
  loadConfig({ DATABASE_URL });
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
const db = await openDatabase({
  databaseUrl: DATABASE_URL,
  dataDir: join(loadConfig({ DATA_DIR }).dataDir, 'pglite'),
});
try {
  await db.migrate();
  console.log('Migrações aplicadas.');
} finally {
  await db.close();
}
