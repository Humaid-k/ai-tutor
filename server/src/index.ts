import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb, migrateToLatest } from './db/index.js';
import { purgeOldTranscripts } from './lib/retention.js';

const cfg = loadConfig();
const db = createDb(cfg.DATABASE_URL);
const applied = await migrateToLatest(db);
if (applied.length) console.log(`Applied migrations: ${applied.join(', ')}`);

const { app, providers } = createApp(cfg, db);

const retention = async () => {
  try {
    const n = await purgeOldTranscripts(db, Number(process.env.TRANSCRIPT_RETENTION_DAYS ?? 365), Number(process.env.CHILD_TRANSCRIPT_RETENTION_DAYS ?? 90));
    if (n) console.log(`Retention: removed ${n} old message(s).`);
  } catch (e) {
    console.error('Retention job failed', e);
  }
};
await retention();
setInterval(retention, 24 * 3600 * 1000).unref();

const server = app.listen(cfg.PORT, async () => {
  const usable = (await providers.info()).filter((p) => p.enabled && p.configured).map((p) => p.id);
  console.log(`AI Tutor API listening on http://localhost:${cfg.PORT} (providers ready: ${usable.join(', ')})`);
});

const shutdown = () => {
  server.close(() => db.destroy().then(() => process.exit(0)));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
