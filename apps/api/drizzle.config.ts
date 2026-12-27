// Gera migrações a partir do esquema: `npm run db:generate -w @fluengo/api`.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
