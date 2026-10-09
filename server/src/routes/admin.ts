import { Router } from 'express';
import { z } from 'zod';
import { PROVIDER_IDS, type ProviderId } from '../../../shared/src/types.js';
import { requireAdmin } from '../auth/auth.js';
import type { Database } from '../db/index.js';
import { HttpError } from '../lib/util.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { describeProviderError, ProviderError } from '../providers/types.js';

export function adminRoutes(db: Database, providers: ProviderRegistry) {
  const r = Router();
  r.use((req, _res, next) => {
    requireAdmin(req);
    next();
  });

  r.get('/providers', async (_req, res) => {
    res.json({ providers: await providers.info() });
  });

  r.patch('/providers/:id', async (req, res) => {
    const id = z.enum(PROVIDER_IDS).parse(String(req.params.id));
    const b = z
      .object({
        enabled: z.boolean().optional(),
        defaultModel: z.string().trim().min(1).max(100).optional(),
        models: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
      })
      .parse(req.body);
    if (b.defaultModel && b.models && !b.models.includes(b.defaultModel)) {
      throw new HttpError(400, 'bad_default', 'The default model must be in the model list.');
    }
    await providers.updateSettings(id, b);
    res.json({ providers: await providers.info() });
  });

  /** Sends a tiny request to verify credentials and the default model. */
  r.post('/providers/:id/test', async (req, res) => {
    const id = z.enum(PROVIDER_IDS).parse(String(req.params.id)) as ProviderId;
    const info = (await providers.info()).find((p) => p.id === id)!;
    const started = Date.now();
    try {
      const out = await providers.get(id).generate({
        model: info.defaultModel,
        system: 'Reply with the single word OK.',
        messages: [{ role: 'user', content: 'Say OK.' }],
        maxTokens: 50,
        meta: { action: 'message', subject: 'test', topic: 'test' },
      });
      res.json({ ok: true, model: out.model, latencyMs: Date.now() - started, sample: out.text.slice(0, 80) });
    } catch (e) {
      if (e instanceof ProviderError) return res.json({ ok: false, error: describeProviderError(e), kind: e.kind });
      throw e;
    }
  });

  r.post('/providers/:id/discover', async (req, res) => {
    const id = z.enum(PROVIDER_IDS).parse(String(req.params.id)) as ProviderId;
    const p = providers.get(id);
    if (!p.discoverModels) return res.json({ models: p.configuredModels() });
    try {
      res.json({ models: (await p.discoverModels()).slice(0, 200) });
    } catch (e) {
      if (e instanceof ProviderError) return res.status(502).json({ error: { code: e.kind, message: describeProviderError(e) } });
      throw e;
    }
  });

  r.get('/users', async (_req, res) => {
    const users = await db
      .selectFrom('users')
      .select(['id', 'email', 'role', 'age_group', 'guardian_email', 'created_at'])
      .orderBy('created_at', 'desc')
      .limit(500)
      .execute();
    res.json({ users });
  });

  r.patch('/users/:id', async (req, res) => {
    const b = z.object({ role: z.enum(['learner', 'admin']) }).parse(req.body);
    if (String(req.params.id) === req.user!.id && b.role !== 'admin') throw new HttpError(400, 'self', 'You cannot remove your own admin role.');
    await db.updateTable('users').set({ role: b.role }).where('id', '=', String(req.params.id)).execute();
    res.json({ ok: true });
  });

  r.delete('/users/:id', async (req, res) => {
    if (String(req.params.id) === req.user!.id) throw new HttpError(400, 'self', 'Use account deletion in Settings to delete your own account.');
    await db.deleteFrom('users').where('id', '=', String(req.params.id)).execute();
    res.json({ ok: true });
  });

  r.get('/stats', async (_req, res) => {
    const count = async (t: 'users' | 'tutor_sessions' | 'attempts' | 'documents') =>
      Number((await db.selectFrom(t).select(({ fn }) => fn.countAll<number>().as('n')).executeTakeFirst())?.n ?? 0);
    res.json({ users: await count('users'), sessions: await count('tutor_sessions'), attempts: await count('attempts'), documents: await count('documents') });
  });

  return r;
}
