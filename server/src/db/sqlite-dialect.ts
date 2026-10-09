// Kysely adapter for Node's built-in `node:sqlite` module (Node 22.5+).
// Using the built-in driver means local development needs no native build
// step or downloaded binaries. Production deployments use PostgreSQL.
import { DatabaseSync } from 'node:sqlite';
import { SqliteDialect, type SqliteDatabase, type SqliteStatement } from 'kysely';

type Param = null | number | bigint | string | Uint8Array;

function normalise(params: ReadonlyArray<unknown>): Param[] {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (p instanceof Date) return p.toISOString();
    return p as Param;
  });
}

export function nodeSqliteDialect(filename: string): SqliteDialect {
  return new SqliteDialect({
    database: async (): Promise<SqliteDatabase> => {
      const db = new DatabaseSync(filename);
      db.exec('PRAGMA foreign_keys = ON;');
      if (filename !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
      return {
        close: () => db.close(),
        prepare(sql: string): SqliteStatement {
          const stmt = db.prepare(sql);
          return {
            reader: stmt.columns().length > 0,
            all: (params) => stmt.all(...normalise(params)),
            run: (params) => {
              const r = stmt.run(...normalise(params));
              return { changes: r.changes, lastInsertRowid: r.lastInsertRowid };
            },
            iterate: (params) => stmt.iterate(...normalise(params)) as IterableIterator<unknown>,
          };
        },
      };
    },
  });
}
