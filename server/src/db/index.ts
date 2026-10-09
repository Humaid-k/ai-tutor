import fs from 'node:fs';
import path from 'node:path';
import { Kysely, PostgresDialect } from 'kysely';
import { Migrator, type Migration, type MigrationProvider } from 'kysely/migration';
import pg from 'pg';
import type { DB } from './schema.js';
import { nodeSqliteDialect } from './sqlite-dialect.js';
import * as m001 from './migrations/001_initial.js';

export type Database = Kysely<DB>;

// Migrations are registered statically so they survive bundling.
const migrations: Record<string, Migration> = {
  '001_initial': m001,
};

class StaticProvider implements MigrationProvider {
  async getMigrations() {
    return migrations;
  }
}

export function createDb(url: string): Database {
  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
    const ssl = /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined;
    return new Kysely<DB>({
      dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url, max: 10, ssl }) }),
    });
  }
  if (url.startsWith('sqlite:')) {
    const file = url.slice('sqlite:'.length);
    if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    return new Kysely<DB>({ dialect: nodeSqliteDialect(file) });
  }
  throw new Error(`Unsupported DATABASE_URL: ${url.split(':')[0]}`);
}

export async function migrateToLatest(db: Database): Promise<string[]> {
  const migrator = new Migrator({ db, provider: new StaticProvider() });
  const { error, results } = await migrator.migrateToLatest();
  if (error) throw error;
  return (results ?? []).filter((r) => r.status === 'Success').map((r) => r.migrationName);
}

export async function migrateDown(db: Database) {
  const migrator = new Migrator({ db, provider: new StaticProvider() });
  return migrator.migrateDown();
}
