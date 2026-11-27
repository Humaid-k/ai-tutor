// Background job runner: polls fal.ai for queued generations, downloads finished
// media to disk (fal's URLs expire), and refunds credits on failure. Jobs live in
// SQLite, so a restart simply resumes polling.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { addCredits, tx } from './db.js';
import { demoSvg } from './providers/demo.js';
import { extractMedia } from './providers/fal.js';
import { findModel } from './models.js';

const EXT = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function extensionFor(type, contentType, url) {
  const ct = (contentType ?? '').split(';')[0].trim();
  if (EXT[ct]) return EXT[ct];
  const m = /\.([a-z0-9]{2,4})(\?|$)/i.exec(url ?? '');
  if (m) return m[1].toLowerCase();
  return type === 'video' ? 'mp4' : 'png';
}

const ageMs = (sqliteDate) => Date.now() - Date.parse(sqliteDate.replace(' ', 'T') + 'Z');

export function failGeneration(db, gen, message) {
  tx(db, () => {
    const r = db
      .prepare(`UPDATE generations SET status='failed', error=?, updated_at=datetime('now') WHERE id=? AND status IN ('queued','running')`)
      .run(String(message).slice(0, 1000), gen.id);
    if (r.changes === 1 && gen.cost > 0) addCredits(db, gen.user_id, gen.cost, `Refund: generation #${gen.id} failed`, gen.id);
  });
}

function complete(db, gen, outputs) {
  db.prepare(`UPDATE generations SET status='completed', outputs=?, error=NULL, updated_at=datetime('now') WHERE id=?`).run(
    JSON.stringify(outputs),
    gen.id,
  );
}

export function createWorker({ db, fal, mediaDir, intervalMs = 3000, demoDelayMs = 3000, timeoutMs = 60 * 60e3, log = console }) {
  let busy = false;
  let timer = null;

  async function processDemo(gen) {
    if (ageMs(gen.created_at) < demoDelayMs) {
      if (gen.status === 'queued') db.prepare(`UPDATE generations SET status='running' WHERE id=?`).run(gen.id);
      return;
    }
    const params = JSON.parse(gen.params);
    const label = findModel(gen.model_key)?.label ?? gen.model_key;
    const count = gen.kind === 'image' ? params.numImages || 1 : 1;
    const outputs = [];
    for (let i = 0; i < count; i++) {
      const file = `${gen.id}-${i}.svg`;
      writeFileSync(join(mediaDir, file), demoSvg({ kind: gen.kind, prompt: gen.prompt, aspect: params.aspect, label, index: i }));
      outputs.push({ type: 'image', file, demo: true });
    }
    complete(db, gen, outputs);
  }

  async function processFal(gen) {
    if (!fal) return failGeneration(db, gen, 'FAL_KEY is no longer configured.');
    if (ageMs(gen.created_at) > timeoutMs) return failGeneration(db, gen, 'Timed out waiting for fal.ai.');

    let s;
    try {
      s = await fal.status(gen.status_url);
    } catch (e) {
      log.warn?.(`[worker] status check for #${gen.id} failed, will retry: ${e.message}`);
      return;
    }
    if (s.status === 'IN_QUEUE' || s.status === 'IN_PROGRESS') {
      const next = s.status === 'IN_PROGRESS' ? 'running' : 'queued';
      if (next !== gen.status) db.prepare(`UPDATE generations SET status=?, updated_at=datetime('now') WHERE id=?`).run(next, gen.id);
      return;
    }
    if (s.status !== 'COMPLETED') return failGeneration(db, gen, s.error || `Unexpected fal.ai status: ${s.status}`);

    let output;
    try {
      output = await fal.result(gen.response_url);
    } catch (e) {
      return failGeneration(db, gen, e.message);
    }
    const media = extractMedia(output);
    if (!media.length) return failGeneration(db, gen, 'The model returned no media (it may have been blocked by a safety filter).');

    const outputs = [];
    for (const [i, m] of media.entries()) {
      try {
        const { buffer, contentType } = await fal.download(m.url);
        const file = `${gen.id}-${i}.${extensionFor(m.type, m.contentType || contentType, m.url)}`;
        writeFileSync(join(mediaDir, file), buffer);
        outputs.push({ type: m.type, file, remoteUrl: m.url });
      } catch (e) {
        log.warn?.(`[worker] download for #${gen.id} failed, will retry: ${e.message}`);
        return; // retry whole download next tick
      }
    }
    complete(db, gen, outputs);
  }

  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const pending = db.prepare(`SELECT * FROM generations WHERE status IN ('queued','running') ORDER BY id`).all();
      for (const gen of pending) {
        try {
          if (gen.provider === 'demo') await processDemo(gen);
          else await processFal(gen);
        } catch (e) {
          log.error?.(`[worker] generation #${gen.id}:`, e);
          failGeneration(db, gen, e.message);
        }
      }
    } finally {
      busy = false;
    }
  }

  return {
    tick,
    start() {
      timer ??= setInterval(() => tick().catch((e) => log.error?.('[worker]', e)), intervalMs);
      timer.unref?.();
    },
    stop() {
      clearInterval(timer);
      timer = null;
    },
  };
}
