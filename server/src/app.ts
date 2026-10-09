import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import multer from 'multer';
import { ZodError } from 'zod';
import { authenticate, csrfGuard, requireUser } from './auth/auth.js';
import type { Config } from './config.js';
import type { Database } from './db/index.js';
import { ExamService } from './engine/exam.js';
import { TutorService } from './engine/tutor.js';
import { HttpError } from './lib/util.js';
import { ProviderRegistry } from './providers/registry.js';
import { describeProviderError, ProviderError, type ChatProvider } from './providers/types.js';
import type { ProviderId } from '../../shared/src/types.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { learnerRoutes } from './routes/learner.js';

export function createApp(cfg: Config, db: Database, opts: { providerOverrides?: Partial<Record<ProviderId, ChatProvider>> } = {}) {
  const providers = new ProviderRegistry(cfg, db, opts.providerOverrides);
  const tutor = new TutorService(db, providers);
  const exams = new ExamService(db, providers, tutor);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // KaTeX renders inline style attributes.
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'", 'data:'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );
  app.use(cors({ origin: cfg.APP_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use(authenticate(cfg, db));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api', csrfGuard);
  app.use('/api/auth', authRoutes(cfg, db));
  app.use('/api/admin', adminRoutes(db, providers));
  app.use(
    '/api',
    (req, _res, next) => {
      requireUser(req);
      next();
    },
    learnerRoutes(cfg, db, tutor, exams, providers),
  );
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'not_found', 'Not found.')));

  if (cfg.SERVE_CLIENT) {
    const dist = path.resolve(cfg.CLIENT_DIST);
    if (fs.existsSync(dist)) {
      app.use(express.static(dist, { index: false, maxAge: '1h' }));
      app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
    }
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return res.status(400).json({ error: { code: 'invalid_input', message: first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input.' } });
    }
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, ...err.extra } });
    }
    if (err instanceof ProviderError) {
      return res.status(err.kind === 'not_configured' ? 400 : 502).json({
        error: { code: `provider_${err.kind}`, message: describeProviderError(err), retryable: err.retryable, retryAfterMs: err.retryAfterMs },
      });
    }
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: { code: 'upload', message: err.code === 'LIMIT_FILE_SIZE' ? `File too large (max ${cfg.UPLOAD_MAX_MB} MB).` : err.message } });
    }
    if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'bad_json', message: 'Malformed JSON.' } });
    }
    console.error(err);
    res.status(500).json({ error: { code: 'internal', message: 'Something went wrong on our side.' } });
  });

  return { app, providers, tutor, exams };
}
