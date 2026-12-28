import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { expect, it, vi } from 'vitest';
import { createTestDatabase, startTestApp } from './testing.ts';

vi.setConfig({ testTimeout: 30_000 });

/** As migrações como estavam antes: só as `count` primeiras. */
function upTo(count: number) {
  const folder = mkdtempSync(join(tmpdir(), 'fluengo-drizzle-'));
  cpSync(join(import.meta.dirname, '../drizzle'), folder, { recursive: true });
  const journal = join(folder, 'meta/_journal.json');
  const parsed = JSON.parse(readFileSync(journal, 'utf8')) as { entries: unknown[] };
  writeFileSync(journal, JSON.stringify({ ...parsed, entries: parsed.entries.slice(0, count) }));
  return folder;
}

it('migra um banco que já tem contas sem perder nenhuma', async () => {
  const database = await createTestDatabase(true);
  const folder = upTo(2);
  try {
    const old = await database.open();
    await old.migrate(folder);
    await old.orm.execute(
      sql`insert into users (id, email, password_hash)
          values ('8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f', 'antiga@example.com', 'x')`,
    );
    await old.close();

    const t = await startTestApp({ database });
    try {
      const { users } = await t.db.dump();
      expect(users!.map((user) => user.email)).toEqual(['antiga@example.com']);
      await t.db.orm.execute(
        sql`insert into events (user_id, event_id, kind)
            select id, '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f', 'answer' from users`,
      );
      // O banco garante o identificador único por pessoa.
      await expect(
        t.db.orm.execute(
          sql`insert into events (user_id, event_id, kind)
              select id, '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f', 'lesson' from users`,
        ),
      ).rejects.toThrow();
    } finally {
      await t.close();
    }
  } finally {
    await database.drop();
    rmSync(folder, { recursive: true, force: true });
  }
});

it('cria a tabela do teste de nível sem tocar no progresso que já existe', async () => {
  const database = await createTestDatabase(true);
  const folder = upTo(3);
  try {
    const old = await database.open();
    await old.migrate(folder);
    await old.orm.execute(
      sql`insert into users (id, email, password_hash)
          values ('8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f', 'antiga@example.com', 'x')`,
    );
    await old.orm.execute(
      sql`insert into events (user_id, event_id, kind)
          select id, '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f', 'answer' from users`,
    );
    await old.close();

    const t = await startTestApp({ database });
    try {
      const dump = await t.db.dump();
      expect(dump.users).toHaveLength(1);
      expect(dump.events).toHaveLength(1);
      expect(dump.placement_attempts).toEqual([]);
    } finally {
      await t.close();
    }
  } finally {
    await database.drop();
    rmSync(folder, { recursive: true, force: true });
  }
});

it('cria os aparelhos sem perder contas, sessões nem progresso', async () => {
  const database = await createTestDatabase(true);
  const folder = upTo(4);
  try {
    const old = await database.open();
    await old.migrate(folder);
    await old.orm.execute(
      sql`insert into users (id, email, password_hash)
          values ('8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f', 'antiga@example.com', 'x')`,
    );
    await old.orm.execute(
      sql`insert into sessions (token_hash, user_id, expires_at)
          select 'h', id, now() + interval '1 day' from users`,
    );
    await old.orm.execute(
      sql`insert into events (user_id, event_id, kind)
          select id, '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f', 'answer' from users`,
    );
    await old.close();

    const t = await startTestApp({ database });
    try {
      const dump = await t.db.dump();
      expect(dump.users!.map((user) => user.email)).toEqual(['antiga@example.com']);
      expect(dump.sessions).toMatchObject([{ token_hash: 'h', device_id: null }]);
      expect(dump.events).toMatchObject([{ claimed: false }]);
      expect(dump.devices).toEqual([]);
      // Visitante não tem e-mail nem senha; um sem o outro não existe.
      await expect(
        t.db.orm.execute(
          sql`insert into users (id, email) values (gen_random_uuid(), 'meia@example.com')`,
        ),
      ).rejects.toThrow();
    } finally {
      await t.close();
    }
  } finally {
    await database.drop();
    rmSync(folder, { recursive: true, force: true });
  }
});
