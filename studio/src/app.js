import express from 'express';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSession, destroySession, hashPassword, loadUser, requireAdmin, requireUser, verifyPassword } from './auth.js';
import { addCredits, chargeCredits, tx } from './db.js';
import { composePrompt, estimateCost, findModel, publicCatalog } from './models.js';
import { failGeneration } from './worker.js';

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const DATA_URI = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * @param {object} o
 * @param {import('node:sqlite').DatabaseSync} o.db
 * @param {ReturnType<import('./providers/fal.js').createFalProvider> | null} o.fal
 * @param {string} o.dataDir
 * @param {object} [o.config]
 */
export function createApp({ db, fal, dataDir, config = {} }) {
  const cfg = {
    startingCredits: 2000,
    newUserCredits: 100,
    allowSignup: false,
    secureCookies: false,
    ...config,
  };
  const mediaDir = join(dataDir, 'media');
  const uploadDir = join(dataDir, 'uploads');
  for (const d of [mediaDir, uploadDir]) mkdirSync(d, { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'same-origin');
    next();
  });
  app.use(express.json({ limit: '20mb' }));
  app.use(loadUser(db));
  // Reject cross-site form posts: state-changing API calls must be JSON.
  app.use('/api', (req, res, next) => {
    const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    const hasBody = Number(req.headers['content-length'] ?? 0) > 0 || req.headers['transfer-encoding'];
    if (mutating && hasBody && !req.is('application/json')) {
      return res.status(415).json({ error: 'Send JSON.' });
    }
    next();
  });

  const userCount = () => db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const signupOpen = () => userCount() === 0 || cfg.allowSignup;
  const freshUser = (id) => {
    const u = db.prepare('SELECT id, email, name, is_admin, credits FROM users WHERE id = ?').get(id);
    return u && { id: u.id, email: u.email, name: u.name, isAdmin: !!u.is_admin, credits: u.credits };
  };

  // ---------- auth ----------
  const failedLogins = new Map();
  const loginLimited = (ip) => {
    const e = failedLogins.get(ip);
    if (!e || Date.now() - e.first > 15 * 60e3) return false;
    return e.count >= 10;
  };

  app.get('/api/me', (req, res) => {
    res.json({ user: req.user, signupOpen: signupOpen(), demo: !fal });
  });

  app.post('/api/auth/register', (req, res) => {
    if (!signupOpen()) throw new HttpError(403, 'Sign-up is closed. Ask the admin to set ALLOW_SIGNUP=true.');
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const name = String(req.body?.name ?? '').trim().slice(0, 60) || null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email.');
    if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'That email already has an account.');

    const id = tx(db, () => {
      const first = userCount() === 0;
      const credits = first ? cfg.startingCredits : cfg.newUserCredits;
      const r = db.prepare('INSERT INTO users (email, name, password_hash, is_admin) VALUES (?, ?, ?, ?)').run(email, name, hashPassword(password), first ? 1 : 0);
      const uid = Number(r.lastInsertRowid);
      if (credits > 0) addCredits(db, uid, credits, first ? 'Welcome credits (admin)' : 'Welcome credits');
      return uid;
    });
    createSession(db, res, id, cfg.secureCookies);
    res.status(201).json({ user: freshUser(id) });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip ?? 'local';
    if (loginLimited(ip)) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const row = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email);
    if (!row || !verifyPassword(String(req.body?.password ?? ''), row.password_hash)) {
      const e = failedLogins.get(ip);
      if (!e || Date.now() - e.first > 15 * 60e3) failedLogins.set(ip, { first: Date.now(), count: 1 });
      else e.count++;
      throw new HttpError(401, 'Wrong email or password.');
    }
    failedLogins.delete(ip);
    createSession(db, res, row.id, cfg.secureCookies);
    res.json({ user: freshUser(row.id) });
  });

  app.post('/api/auth/logout', (req, res) => {
    destroySession(db, req, res);
    res.json({ ok: true });
  });

  // ---------- catalog ----------
  app.get('/api/catalog', (_req, res) => res.json(publicCatalog()));

  // ---------- generations ----------
  const serialize = (g) => {
    const model = findModel(g.model_key);
    const outputs = JSON.parse(g.outputs);
    return {
      id: g.id,
      kind: g.kind,
      mode: g.mode,
      modelKey: g.model_key,
      modelLabel: model?.label ?? g.model_key,
      provider: g.provider,
      prompt: g.prompt,
      fullPrompt: g.full_prompt,
      params: JSON.parse(g.params),
      status: g.status,
      cost: g.cost,
      error: g.error,
      favorite: !!g.favorite,
      createdAt: g.created_at,
      sourceUrl: g.source_file ? `/api/generations/${g.id}/source` : null,
      outputs: outputs.map((o, i) => ({ type: o.type, demo: !!o.demo, url: `/api/generations/${g.id}/media/${i}` })),
    };
  };

  const ownGeneration = (req) => {
    const g = db.prepare('SELECT * FROM generations WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);
    if (!g) throw new HttpError(404, 'Not found.');
    return g;
  };

  /** Resolve the input image to a stored file path (relative to dataDir). */
  function resolveSourceImage(body, userId) {
    if (body.image) {
      const m = DATA_URI.exec(String(body.image));
      if (!m) throw new HttpError(400, 'Upload a PNG, JPEG or WebP image.');
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > MAX_UPLOAD_BYTES) throw new HttpError(413, 'Image is too large (max 12 MB).');
      const ext = m[1] === 'image/png' ? 'png' : m[1] === 'image/webp' ? 'webp' : 'jpg';
      const file = `${randomUUID()}.${ext}`;
      writeFileSync(join(uploadDir, file), buf);
      return `uploads/${file}`;
    }
    if (body.source) {
      const src = db.prepare('SELECT outputs, status FROM generations WHERE id = ? AND user_id = ?').get(Number(body.source.generationId), userId);
      const out = src && src.status === 'completed' ? JSON.parse(src.outputs)[Number(body.source.index) || 0] : null;
      if (!out || out.type !== 'image') throw new HttpError(400, 'That gallery item is not an image.');
      if (out.file.endsWith('.svg') && fal) throw new HttpError(400, 'Demo placeholders cannot be used as input. Generate a real image first.');
      return `media/${out.file}`;
    }
    return null;
  }

  function toDataUri(relPath) {
    const ext = relPath.split('.').pop().toLowerCase();
    return `data:${MIME[ext] ?? 'image/png'};base64,${readFileSync(join(dataDir, relPath)).toString('base64')}`;
  }

  app.post('/api/generations', requireUser, async (req, res) => {
    const b = req.body ?? {};
    const model = findModel(b.modelKey);
    if (!model) throw new HttpError(400, 'Choose a model.');
    const prompt = String(b.prompt ?? '').trim();
    if (!prompt) throw new HttpError(400, 'Write a prompt.');
    if (prompt.length > 2000) throw new HttpError(400, 'Prompt is too long (max 2000 characters).');

    const wantsImage = !!(b.image || b.source);
    const mode = wantsImage ? 'image' : 'text';
    if (!model.endpoints[mode]) {
      throw new HttpError(400, wantsImage ? `${model.label} does not take an input image.` : `${model.label} needs an input image.`);
    }

    const params = {
      aspect: model.aspects.includes(b.aspect) ? b.aspect : model.aspects[0],
      negativePrompt: String(b.negativePrompt ?? '').trim().slice(0, 500) || undefined,
      seed: Number.isInteger(b.seed) && b.seed >= 0 ? b.seed : undefined,
      motion: model.kind === 'video' ? String(b.motion ?? 'none') : undefined,
      style: String(b.style ?? 'none'),
    };
    if (model.kind === 'video') {
      params.duration = model.durations.includes(Number(b.duration)) ? Number(b.duration) : model.durations[0];
    } else {
      params.numImages = Math.min(Math.max(parseInt(b.numImages, 10) || 1, 1), model.maxImages ?? 1);
    }

    const cost = estimateCost(model, params);
    const fullPrompt = composePrompt({ prompt, motion: params.motion, style: params.style });
    const provider = fal ? 'fal' : 'demo';
    const sourceFile = resolveSourceImage(b, req.user.id);

    const genId = tx(db, () => {
      const r = db
        .prepare(
          `INSERT INTO generations (user_id, kind, mode, model_key, endpoint, provider, prompt, full_prompt, params, source_file, status, cost)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?)`,
        )
        .run(req.user.id, model.kind, mode, model.key, model.endpoints[mode], provider, prompt, fullPrompt, JSON.stringify(params), sourceFile, cost);
      const id = Number(r.lastInsertRowid);
      if (cost > 0 && !chargeCredits(db, req.user.id, cost, `${model.label} · #${id}`, id)) {
        throw new HttpError(402, `Not enough credits: this costs ${cost}, you have ${req.user.credits}.`);
      }
      return id;
    });

    let gen = db.prepare('SELECT * FROM generations WHERE id = ?').get(genId);
    if (provider === 'fal') {
      try {
        const input = model.input({ ...params, prompt: fullPrompt, image: sourceFile ? toDataUri(sourceFile) : undefined });
        const job = await fal.submit(gen.endpoint, input);
        db.prepare(`UPDATE generations SET request_id=?, status_url=?, response_url=?, updated_at=datetime('now') WHERE id=?`).run(
          job.requestId,
          job.statusUrl,
          job.responseUrl,
          genId,
        );
      } catch (e) {
        failGeneration(db, gen, e.message);
        throw new HttpError(502, `fal.ai rejected the request: ${e.message}`);
      }
      gen = db.prepare('SELECT * FROM generations WHERE id = ?').get(genId);
    }
    res.status(201).json({ generation: serialize(gen), credits: freshUser(req.user.id).credits });
  });

  app.get('/api/generations', requireUser, (req, res) => {
    const where = ['user_id = ?'];
    const args = [req.user.id];
    if (req.query.kind === 'video' || req.query.kind === 'image') {
      where.push('kind = ?');
      args.push(req.query.kind);
    }
    if (req.query.favorites === '1') where.push('favorite = 1');
    if (req.query.before) {
      where.push('id < ?');
      args.push(Number(req.query.before));
    }
    if (req.query.q) {
      where.push('prompt LIKE ?');
      args.push(`%${String(req.query.q).slice(0, 100)}%`);
    }
    const limit = Math.min(Number(req.query.limit) || 40, 100);
    const rows = db.prepare(`SELECT * FROM generations WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ?`).all(...args, limit);
    res.json({ generations: rows.map(serialize), credits: freshUser(req.user.id).credits });
  });

  app.get('/api/generations/:id', requireUser, (req, res) => res.json({ generation: serialize(ownGeneration(req)) }));

  app.post('/api/generations/:id/favorite', requireUser, (req, res) => {
    const g = ownGeneration(req);
    db.prepare('UPDATE generations SET favorite = ? WHERE id = ?').run(g.favorite ? 0 : 1, g.id);
    res.json({ favorite: !g.favorite });
  });

  app.delete('/api/generations/:id', requireUser, (req, res) => {
    const g = ownGeneration(req);
    if (g.status === 'queued' || g.status === 'running') throw new HttpError(409, 'Wait for it to finish before deleting.');
    for (const o of JSON.parse(g.outputs)) rmSync(join(mediaDir, o.file), { force: true });
    if (g.source_file?.startsWith('uploads/')) rmSync(join(dataDir, g.source_file), { force: true });
    db.prepare('DELETE FROM generations WHERE id = ?').run(g.id);
    res.json({ ok: true });
  });

  const sendStored = (res, relPath) => {
    if (!relPath || !existsSync(join(dataDir, relPath))) throw new HttpError(404, 'File missing.');
    if (relPath.endsWith('.svg')) res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.sendFile(relPath, { root: dataDir, dotfiles: 'deny' });
  };

  app.get('/api/generations/:id/media/:index', requireUser, (req, res) => {
    const out = JSON.parse(ownGeneration(req).outputs)[Number(req.params.index)];
    if (!out) throw new HttpError(404, 'Not found.');
    if (req.query.download === '1') res.attachment(`studio-${req.params.id}-${req.params.index}.${out.file.split('.').pop()}`);
    sendStored(res, `media/${out.file}`);
  });

  app.get('/api/generations/:id/source', requireUser, (req, res) => sendStored(res, ownGeneration(req).source_file));

  // ---------- credits ----------
  app.get('/api/credits', requireUser, (req, res) => {
    const ledger = db.prepare('SELECT delta, reason, generation_id AS generationId, created_at AS createdAt FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 200').all(req.user.id);
    const spent = db.prepare('SELECT COALESCE(-SUM(delta),0) AS n FROM ledger WHERE user_id = ? AND delta < 0').get(req.user.id).n;
    res.json({ credits: freshUser(req.user.id).credits, spent, ledger });
  });

  // ---------- admin ----------
  app.get('/api/admin/users', requireUser, requireAdmin, (_req, res) => {
    const users = db
      .prepare(
        `SELECT u.id, u.email, u.name, u.is_admin AS isAdmin, u.credits, u.created_at AS createdAt,
                (SELECT COUNT(*) FROM generations g WHERE g.user_id = u.id) AS generations
           FROM users u ORDER BY u.id`,
      )
      .all()
      .map((u) => ({ ...u, isAdmin: !!u.isAdmin }));
    res.json({ users });
  });

  app.post('/api/admin/users/:id/credits', requireUser, requireAdmin, (req, res) => {
    const amount = parseInt(req.body?.amount, 10);
    if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 1_000_000) throw new HttpError(400, 'Enter a whole number of credits.');
    const target = freshUser(Number(req.params.id));
    if (!target) throw new HttpError(404, 'No such user.');
    if (target.credits + amount < 0) throw new HttpError(400, 'Balance cannot go below zero.');
    const note = String(req.body?.note ?? '').trim().slice(0, 100);
    tx(db, () => addCredits(db, target.id, amount, `${amount > 0 ? 'Top-up' : 'Adjustment'} by admin${note ? `: ${note}` : ''}`));
    res.json({ user: freshUser(target.id) });
  });

  // ---------- static + errors ----------
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Upload is too large.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    const status = err.status ?? 500;
    if (status >= 500 && !(err instanceof HttpError)) console.error(err);
    res.status(status).json({ error: status >= 500 && !(err instanceof HttpError) ? 'Something went wrong.' : err.message });
  });

  return app;
}
