import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PrismaPGlite } from 'pglite-prisma-adapter';
import { PrismaClient } from '../src/generated/prisma/client';

export const SCHEMA_PATH = join(__dirname, '..', '..', 'prisma', 'schema.prisma');
const MIGRATION = join(__dirname, '..', '..', 'prisma', 'migrations', '0001_init', 'migration.sql');

/** A real PostgreSQL (WASM) instance with the project migration applied, wrapped in the Prisma client. */
export async function createTestDb() {
  const pg = new PGlite();
  await pg.exec(readFileSync(MIGRATION, 'utf8'));
  const prisma = new PrismaClient({ adapter: new PrismaPGlite(pg) });
  return { pg, prisma, close: async () => { await prisma.$disconnect(); await pg.close(); } };
}
