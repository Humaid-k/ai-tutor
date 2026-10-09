import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type { PublicUser } from '../../../shared/src/types.js';
import { AGE_GROUPS } from '../../../shared/src/types.js';
import { clearSession, hashPassword, issueSession, requireUser, verifyPassword } from '../auth/auth.js';
import type { Config } from '../config.js';
import { list } from '../config.js';
import type { Database } from '../db/index.js';
import type { UsersTable } from '../db/schema.js';
import { HttpError, now, uid } from '../lib/util.js';

export function toPublicUser(u: UsersTable): PublicUser {
  return {
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    role: u.role,
    ageGroup: u.age_group as PublicUser['ageGroup'],
    uiLanguage: u.ui_language as PublicUser['uiLanguage'],
    teachingLanguage: u.teaching_language,
    teachingStyle: u.teaching_style as PublicUser['teachingStyle'],
    sessionMinutes: u.session_minutes,
    onboarded: u.onboarded === 1,
    guardianEmail: u.guardian_email,
  };
}

const Register = z
  .object({
    email: z.string().trim().toLowerCase().email().max(200),
    password: z.string().min(10, 'Use at least 10 characters.').max(200),
    ageGroup: z.enum(AGE_GROUPS).default('adult'),
    guardianEmail: z.string().trim().toLowerCase().email().max(200).optional().nullable(),
    guardianConsent: z.boolean().optional(),
    uiLanguage: z.enum(['en', 'ar']).default('en'),
  })
  .refine((v) => v.ageGroup !== 'under13' || (v.guardianEmail && v.guardianConsent), {
    message: 'Learners under 13 need a parent or guardian email and their consent.',
    path: ['guardianEmail'],
  });

const Login = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

export function authRoutes(cfg: Config, db: Database) {
  const r = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: cfg.NODE_ENV === 'test' ? 1000 : 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'Too many attempts. Please wait and try again.' } },
  });
  // Compare against a real hash when the email is unknown so response timing
  // does not reveal which emails are registered.
  const dummyHash = hashPassword('timing-equaliser-not-a-password');
  const admins = new Set(list(cfg.ADMIN_EMAILS).map((e) => e.toLowerCase()));

  r.post('/register', limiter, async (req, res) => {
    const body = Register.parse(req.body);
    const exists = await db.selectFrom('users').select('id').where('email', '=', body.email).executeTakeFirst();
    // Same response shape whether or not the email exists would be ideal; for an
    // MVP we return a clear error but never reveal anything else about the account.
    if (exists) throw new HttpError(409, 'email_taken', 'An account with this email already exists.');
    const user: UsersTable = {
      id: uid(),
      email: body.email,
      password_hash: await hashPassword(body.password),
      display_name: null,
      role: admins.has(body.email) ? 'admin' : 'learner',
      age_group: body.ageGroup,
      guardian_email: body.guardianEmail ?? null,
      ui_language: body.uiLanguage,
      teaching_language: body.uiLanguage === 'ar' ? 'Arabic' : 'English',
      teaching_style: 'step_by_step',
      session_minutes: 30,
      onboarded: 0,
      // Children's conversation history is not kept beyond the session summary by default.
      allow_ai_history: body.ageGroup === 'under13' ? 0 : 1,
      created_at: now(),
    };
    await db.insertInto('users').values(user).execute();
    await issueSession(res, cfg, { id: user.id, role: user.role });
    res.status(201).json({ user: toPublicUser(user) });
  });

  r.post('/login', limiter, async (req, res) => {
    const body = Login.parse(req.body);
    const u = await db.selectFrom('users').selectAll().where('email', '=', body.email).executeTakeFirst();
    const ok = u ? await verifyPassword(body.password, u.password_hash) : await verifyPassword(body.password, await dummyHash).then(() => false);
    if (!u || !ok) throw new HttpError(401, 'bad_credentials', 'Incorrect email or password.');
    if (admins.has(u.email) && u.role !== 'admin') {
      await db.updateTable('users').set({ role: 'admin' }).where('id', '=', u.id).execute();
      u.role = 'admin';
    }
    await issueSession(res, cfg, { id: u.id, role: u.role });
    res.json({ user: toPublicUser(u) });
  });

  r.post('/logout', (_req, res) => {
    clearSession(res);
    res.json({ ok: true });
  });

  r.get('/me', async (req, res) => {
    if (!req.user) return res.json({ user: null });
    const u = await db.selectFrom('users').selectAll().where('id', '=', requireUser(req).id).executeTakeFirst();
    res.json({ user: u ? toPublicUser(u) : null });
  });

  return r;
}
