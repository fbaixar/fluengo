// Papel admin no servidor: `npm run admin -w @fluengo/api -- <e-mail>` concede;
// com `--remover`, tira. O e-mail nunca sai na resposta.
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { loadConfig } from '../config.ts';
import { openDatabase } from '../db/client.ts';
import { users } from '../db/schema.ts';

const args = process.argv.slice(2);
const remove = args.includes('--remover');
const rest = args.filter((arg) => arg !== '--remover');
if (rest.length !== 1) {
  console.error('Uso: npm run admin -w @fluengo/api -- <e-mail> [--remover]');
  process.exit(1);
}
const email = rest[0]!.trim().toLowerCase();
if (!z.email().max(254).safeParse(email).success) {
  console.error('E-mail inválido.');
  process.exit(1);
}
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
  const [changed] = await db.orm
    .update(users)
    .set({ role: remove ? 'user' : 'admin' })
    .where(eq(users.email, email))
    .returning({ id: users.id });
  if (!changed) {
    console.error('Conta não encontrada.');
    process.exitCode = 1;
  } else {
    console.log(remove ? 'Papel admin removido.' : 'Papel admin concedido.');
  }
} finally {
  await db.close();
}
