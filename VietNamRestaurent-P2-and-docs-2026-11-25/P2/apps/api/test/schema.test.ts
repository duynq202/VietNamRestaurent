import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTestDb, SCHEMA_PATH } from './db';

/** Parse schema.prisma: model -> { table, scalar column names }. */
function parseSchema(src: string) {
  const models = new Map<string, { table: string; cols: string[] }>();
  const names = new Set([...src.matchAll(/^model\s+(\w+)/gm)].map((m) => m[1]));
  for (const m of src.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const body = m[2];
    const table = /@@map\("([^"]+)"\)/.exec(body)?.[1] ?? m[1];
    const cols: string[] = [];
    for (const line of body.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('@@') || t.startsWith('//')) continue;
      const [name, type] = t.split(/\s+/);
      const base = type.replace(/[?\[\]]/g, '');
      if (names.has(base) || type.endsWith('[]')) continue;   // relation field
      cols.push(name);
    }
    models.set(m[1], { table, cols });
  }
  return models;
}

test('migration.sql has every table and column declared in schema.prisma (drift guard)', async () => {
  const db = await createTestDb();
  try {
    const models = parseSchema(readFileSync(SCHEMA_PATH, 'utf8'));
    assert.ok(models.size >= 15);
    for (const [model, { table, cols }] of models) {
      const rows = await db.pg.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = $1`, [table]);
      const have = new Set(rows.rows.map((r) => r.column_name));
      assert.ok(have.size > 0, `table ${table} (model ${model}) missing`);
      for (const c of cols) assert.ok(have.has(c), `column ${table}.${c} missing in migration`);
      for (const h of have) assert.ok(cols.includes(h), `migration has extra column ${table}.${h}`);
    }
  } finally { await db.close(); }
});

test('DB invariants: audit log is append-only, balances non-negative, one published config', async () => {
  const db = await createTestDb();
  try {
    const { prisma } = db;
    const ev = await prisma.auditEvent.create({ data: { actorType: 'SYSTEM', action: 'test' } });
    await assert.rejects(prisma.auditEvent.update({ where: { id: ev.id }, data: { action: 'tamper' } }));
    await assert.rejects(prisma.auditEvent.delete({ where: { id: ev.id } }));
    const acc = await prisma.account.create({ data: {} });
    const pl = await prisma.playerProfile.create({ data: { accountId: acc.id, displayName: 'T' } });
    await assert.rejects(prisma.currencyBalance.create({ data: { playerId: pl.id, currency: 'XU', balance: -1n } }));
    const base = { label: 'x', payload: {}, createdByAdminId: 'a' };
    await prisma.balanceConfigVersion.create({ data: { ...base, version: 1, status: 'PUBLISHED' } });
    await assert.rejects(prisma.balanceConfigVersion.create({ data: { ...base, version: 2, status: 'PUBLISHED' } }));
    await prisma.balanceConfigVersion.create({ data: { ...base, version: 3, status: 'DRAFT' } });
  } finally { await db.close(); }
});
