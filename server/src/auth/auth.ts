import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import type { NextFunction, Request, Response } from 'express';
import type { Config } from '../config.js';
import type { Database } from '../db/index.js';
import { HttpError } from '../lib/util.js';

export const COOKIE = 'tutor_session';
const TTL_SECONDS = 60 * 60 * 24 * 7;

export interface AuthUser {
  id: string;
  role: 'learner' | 'admin';
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export async function issueSession(res: Response, cfg: Config, user: AuthUser) {
  const key = new TextEncoder().encode(cfg.JWT_SECRET);
  const token = await new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(key);
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cfg.COOKIE_SECURE || cfg.NODE_ENV === 'production',
    maxAge: TTL_SECONDS * 1000,
    path: '/',
  });
}

export function clearSession(res: Response) {
  res.clearCookie(COOKIE, { path: '/' });
}

/** Resolves the user from the session cookie. The role is re-read from the DB
 * on every request so demoting an admin takes effect immediately. */
export function authenticate(cfg: Config, db: Database) {
  const key = new TextEncoder().encode(cfg.JWT_SECRET);
  return async (req: Request, _res: Response, next: NextFunction) => {
    const token = req.cookies?.[COOKIE];
    if (!token) return next();
    try {
      const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
      const row = await db
        .selectFrom('users')
        .select(['id', 'role'])
        .where('id', '=', String(payload.sub))
        .executeTakeFirst();
      if (row) req.user = { id: row.id, role: row.role };
    } catch {
      // invalid or expired token: treat as anonymous
    }
    next();
  };
}

export function requireUser(req: Request): AuthUser {
  if (!req.user) throw new HttpError(401, 'unauthenticated', 'Please sign in.');
  return req.user;
}

export function requireAdmin(req: Request): AuthUser {
  const u = requireUser(req);
  if (u.role !== 'admin') throw new HttpError(403, 'forbidden', 'Administrator access required.');
  return u;
}

/** CSRF defence for cookie auth: state-changing requests must carry a custom
 * header, which browsers will not send cross-site without a CORS preflight. */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'ai-tutor') {
    return next(new HttpError(403, 'csrf', 'Missing request header.'));
  }
  next();
}
