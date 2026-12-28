// Estatística no servidor: `npm run stats -w @fluengo/api -- [de] [até]` (datas AAAA-MM-DD).
// Uma linha JSON por dia.
import { join } from 'node:path';
import { loadConfig } from '../config.ts';
import { openDatabase } from '../db/client.ts';
import { deviceStats } from './stats.ts';

const [from = '0000-00-00', to = '9999-99-99'] = process.argv.slice(2);
const { DATABASE_URL, DATA_DIR, NODE_ENV } = process.env;
if (NODE_ENV === 'production' && !DATABASE_URL) {
  console.error('Configuração inválida: DATABASE_URL é obrigatória em produção');
  process.exit(1);
}
const config = loadConfig({ DATABASE_URL, DATA_DIR });
const db = await openDatabase({
  databaseUrl: config.databaseUrl,
  dataDir: join(config.dataDir, 'pglite'),
});
try {
  // Como o servidor: o PGlite de desenvolvimento migra sozinho; o PostgreSQL, só pelo comando.
  if (!config.databaseUrl) await db.migrate();
  for (const stats of await deviceStats(db.orm, new Date())) {
    if (stats.day >= from && stats.day <= to) console.log(JSON.stringify(stats));
  }
} finally {
  await db.close();
}
