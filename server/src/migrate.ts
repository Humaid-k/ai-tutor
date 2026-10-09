import { loadConfig } from './config.js';
import { createDb, migrateDown, migrateToLatest } from './db/index.js';

const cfg = loadConfig();
const db = createDb(cfg.DATABASE_URL);
try {
  if (process.argv.includes('--down')) {
    const r = await migrateDown(db);
    if (r.error) throw r.error;
    console.log('Rolled back:', r.results?.map((x) => x.migrationName).join(', ') || 'nothing');
  } else {
    const applied = await migrateToLatest(db);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database already up to date.');
  }
} finally {
  await db.destroy();
}
