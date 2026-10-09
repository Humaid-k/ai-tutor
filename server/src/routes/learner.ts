import { Router } from 'express';
import multer from 'multer';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import {
  ACTIONS,
  LEVELS,
  MODES,
  PROVIDER_IDS,
  TEACHING_STYLES,
  type Flashcard,
} from '../../../shared/src/types.js';
import { requireUser, verifyPassword, clearSession } from '../auth/auth.js';
import type { Config } from '../config.js';
import { SAMPLE_LESSONS } from '../content/sampleLessons.js';
import type { Database } from '../db/index.js';
import { chunkText, extractText } from '../documents/documents.js';
import { band, sm2 } from '../engine/adaptive.js';
import type { ExamService } from '../engine/exam.js';
import { progressSummary } from '../engine/progress.js';
import type { TutorService } from '../engine/tutor.js';
import { HttpError, now, parseJson, uid } from '../lib/util.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { toPublicUser } from './auth.js';

const Profile = z.object({
  displayName: z.string().trim().max(60).nullable().optional(),
  uiLanguage: z.enum(['en', 'ar']).optional(),
  teachingLanguage: z.string().trim().min(2).max(40).optional(),
  teachingStyle: z.enum(TEACHING_STYLES).optional(),
  sessionMinutes: z.coerce.number().int().min(5).max(180).optional(),
  onboarded: z.boolean().optional(),
});

const NewEnrollment = z.object({
  subject: z.string().trim().min(2).max(60),
  topic: z.string().trim().min(2).max(120),
  level: z.enum(LEVELS),
  goals: z.string().trim().max(500).nullable().optional(),
});

const providerField = z.enum(PROVIDER_IDS).nullable().optional();

export function learnerRoutes(cfg: Config, db: Database, tutor: TutorService, exams: ExamService, providers: ProviderRegistry) {
  const r = Router();
  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: cfg.NODE_ENV === 'test' ? 10_000 : 30,
    keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip ?? ''),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'You are going a bit fast. Please wait a moment.' } },
  });
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: cfg.UPLOAD_MAX_MB * 1024 * 1024, files: 1 } });

  // ------------------------------------------------------------- profile
  r.get('/profile', async (req, res) => {
    const u = await db.selectFrom('users').selectAll().where('id', '=', requireUser(req).id).executeTakeFirstOrThrow();
    res.json({ user: toPublicUser(u) });
  });

  r.patch('/profile', async (req, res) => {
    const p = Profile.parse(req.body);
    const id = requireUser(req).id;
    await db
      .updateTable('users')
      .set({
        ...(p.displayName !== undefined ? { display_name: p.displayName || null } : {}),
        ...(p.uiLanguage ? { ui_language: p.uiLanguage } : {}),
        ...(p.teachingLanguage ? { teaching_language: p.teachingLanguage } : {}),
        ...(p.teachingStyle ? { teaching_style: p.teachingStyle } : {}),
        ...(p.sessionMinutes ? { session_minutes: p.sessionMinutes } : {}),
        ...(p.onboarded !== undefined ? { onboarded: p.onboarded ? 1 : 0 } : {}),
      })
      .where('id', '=', id)
      .execute();
    const u = await db.selectFrom('users').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
    res.json({ user: toPublicUser(u) });
  });

  // ------------------------------------------------------------- catalogue
  r.get('/catalog', (_req, res) => {
    res.json({
      samples: SAMPLE_LESSONS.map((l) => ({ subject: l.subject, topic: l.title, level: l.level, language: l.language, concepts: l.concepts.map((c) => c.name) })),
    });
  });

  r.get('/providers', async (_req, res) => {
    const infos = await providers.info();
    res.json({ providers: infos.filter((p) => p.enabled && p.configured).map(({ id, label, defaultModel, models, notes }) => ({ id, label, defaultModel, models, notes })) });
  });

  // ------------------------------------------------------------- enrollments
  r.get('/enrollments', async (req, res) => {
    const id = requireUser(req).id;
    const rows = await db.selectFrom('enrollments').selectAll().where('user_id', '=', id).orderBy('last_active_at', 'desc').execute();
    const mastery = await db.selectFrom('mastery').selectAll().where('user_id', '=', id).execute();
    res.json({
      enrollments: rows.map((e) => {
        const ms = mastery.filter((m) => m.subject === e.subject && m.topic === e.topic);
        const est = ms.length ? ms.reduce((a, m) => a + m.estimate, 0) / ms.length : 0;
        const attempts = ms.reduce((a, m) => a + m.attempts, 0);
        return {
          id: e.id,
          subject: e.subject,
          topic: e.topic,
          level: e.level,
          goals: e.goals,
          diagnosticDone: e.diagnostic_done === 1,
          createdAt: e.created_at,
          lastActiveAt: e.last_active_at,
          masteryBand: band({ estimate: est, attempts }),
        };
      }),
    });
  });

  r.post('/enrollments', async (req, res) => {
    const b = NewEnrollment.parse(req.body);
    const userId = requireUser(req).id;
    const count = await db.selectFrom('enrollments').select(({ fn }) => fn.countAll<number>().as('n')).where('user_id', '=', userId).executeTakeFirst();
    if (Number(count?.n ?? 0) >= 50) throw new HttpError(400, 'limit', 'You can have at most 50 subjects.');
    const row = {
      id: uid(),
      user_id: userId,
      subject: b.subject,
      topic: b.topic,
      level: b.level,
      goals: b.goals ?? null,
      diagnostic_done: 0,
      created_at: now(),
      last_active_at: now(),
    };
    await db.insertInto('enrollments').values(row).execute();
    res.status(201).json({ enrollment: { id: row.id } });
  });

  r.patch('/enrollments/:id', async (req, res) => {
    const b = z.object({ level: z.enum(LEVELS).optional(), goals: z.string().max(500).nullable().optional() }).parse(req.body);
    const userId = requireUser(req).id;
    const e = await db.selectFrom('enrollments').selectAll().where('id', '=', String(req.params.id)).where('user_id', '=', userId).executeTakeFirst();
    if (!e) throw new HttpError(404, 'not_found', 'Subject not found.');
    await db
      .updateTable('enrollments')
      .set({ ...(b.level ? { level: b.level } : {}), ...(b.goals !== undefined ? { goals: b.goals } : {}) })
      .where('id', '=', e.id)
      .execute();
    if (b.level && b.level !== e.level) {
      await db
        .insertInto('adapt_events')
        .values({ id: uid(), user_id: userId, enrollment_id: e.id, session_id: null, kind: 'level_change', reason: 'Changed by the learner.', from_value: e.level, to_value: b.level, created_at: now() })
        .execute();
    }
    res.json({ ok: true });
  });

  r.delete('/enrollments/:id', async (req, res) => {
    await db.deleteFrom('enrollments').where('id', '=', String(req.params.id)).where('user_id', '=', requireUser(req).id).execute();
    res.json({ ok: true });
  });

  // ------------------------------------------------------------- sessions
  r.get('/sessions', async (req, res) => {
    const rows = await db
      .selectFrom('tutor_sessions')
      .innerJoin('enrollments', 'enrollments.id', 'tutor_sessions.enrollment_id')
      .select([
        'tutor_sessions.id',
        'tutor_sessions.mode',
        'tutor_sessions.level',
        'tutor_sessions.provider',
        'tutor_sessions.model',
        'tutor_sessions.started_at',
        'tutor_sessions.ended_at',
        'tutor_sessions.active_seconds',
        'enrollments.subject',
        'enrollments.topic',
      ])
      .where('tutor_sessions.user_id', '=', requireUser(req).id)
      .orderBy('tutor_sessions.started_at', 'desc')
      .limit(100)
      .execute();
    res.json({ sessions: rows });
  });

  r.post('/sessions', aiLimiter, async (req, res) => {
    const b = z
      .object({ enrollmentId: z.string().uuid(), mode: z.enum(MODES), provider: providerField, model: z.string().max(100).nullable().optional() })
      .parse(req.body);
    res.status(201).json(await tutor.createSession(requireUser(req).id, b));
  });

  r.get('/sessions/:id', async (req, res) => {
    res.json({ session: await tutor.view(requireUser(req).id, String(req.params.id)) });
  });

  r.post('/sessions/:id/action', aiLimiter, async (req, res) => {
    const b = z.object({ action: z.enum(ACTIONS), text: z.string().max(4000).optional(), force: z.boolean().optional() }).parse(req.body);
    res.json(await tutor.act(requireUser(req).id, String(req.params.id), b.action, { text: b.text, force: b.force }));
  });

  r.post('/sessions/:id/answer', aiLimiter, async (req, res) => {
    const b = z
      .object({
        questionId: z.string().uuid(),
        answer: z.string().max(4000),
        confidence: z.number().int().min(1).max(5).nullable().optional(),
        timeMs: z.number().int().min(0).max(24 * 3600 * 1000).nullable().optional(),
      })
      .parse(req.body);
    res.json(await tutor.answer(requireUser(req).id, String(req.params.id), b));
  });

  r.post('/sessions/:id/hint', async (req, res) => {
    const b = z.object({ questionId: z.string().uuid() }).parse(req.body);
    res.json(await tutor.hint(requireUser(req).id, String(req.params.id), b.questionId));
  });

  r.post('/sessions/:id/reveal', async (req, res) => {
    const b = z.object({ questionId: z.string().uuid() }).parse(req.body);
    res.json(await tutor.reveal(requireUser(req).id, String(req.params.id), b.questionId));
  });

  r.post('/sessions/:id/level', async (req, res) => {
    const b = z.object({ level: z.enum(LEVELS) }).parse(req.body);
    res.json(await tutor.setLevel(requireUser(req).id, String(req.params.id), b.level));
  });

  r.post('/sessions/:id/provider', async (req, res) => {
    const b = z.object({ provider: z.enum(PROVIDER_IDS), model: z.string().max(100).nullable().optional() }).parse(req.body);
    res.json(await tutor.switchProvider(requireUser(req).id, String(req.params.id), b.provider, b.model));
  });

  r.post('/sessions/:id/end', async (req, res) => {
    await tutor.end(requireUser(req).id, String(req.params.id));
    res.json({ ok: true });
  });

  // ------------------------------------------------------------- exams
  r.get('/exams', async (req, res) => {
    const rows = await db
      .selectFrom('exams')
      .select(['id', 'subject', 'topic', 'level', 'started_at', 'submitted_at', 'report_json'])
      .where('user_id', '=', requireUser(req).id)
      .orderBy('started_at', 'desc')
      .limit(50)
      .execute();
    res.json({
      exams: rows.map((x) => ({ ...x, report_json: undefined, percent: parseJson<{ percent?: number } | null>(x.report_json, null)?.percent ?? null })),
    });
  });

  r.post('/exams', aiLimiter, async (req, res) => {
    const b = z
      .object({
        enrollmentId: z.string().uuid(),
        questionCount: z.number().int().min(1).max(20).default(5),
        durationMin: z.number().min(1).max(180).default(15),
        level: z.enum(LEVELS).optional(),
        provider: providerField,
        model: z.string().max(100).nullable().optional(),
      })
      .parse(req.body);
    res.status(201).json({ exam: await exams.create(requireUser(req).id, b) });
  });

  r.get('/exams/:id', async (req, res) => {
    res.json({ exam: await exams.view(requireUser(req).id, String(req.params.id)) });
  });

  r.post('/exams/:id/submit', aiLimiter, async (req, res) => {
    const b = z.object({ answers: z.record(z.string(), z.string().max(4000)) }).parse(req.body);
    res.json({ exam: await exams.submit(requireUser(req).id, String(req.params.id), b.answers) });
  });

  // ------------------------------------------------------------- flashcards (spaced repetition)
  r.get('/flashcards', async (req, res) => {
    let q = db.selectFrom('flashcards').selectAll().where('user_id', '=', requireUser(req).id);
    if (req.query.due === '1') q = q.where('due_at', '<=', new Date().toISOString());
    const rows = await q.orderBy('due_at').limit(200).execute();
    const cards: Flashcard[] = rows.map((c) => ({
      id: c.id,
      subject: c.subject,
      topic: c.topic,
      front: c.front,
      back: c.back,
      dueAt: c.due_at,
      intervalDays: c.interval_days,
      repetitions: c.repetitions,
    }));
    res.json({ flashcards: cards });
  });

  r.post('/flashcards', async (req, res) => {
    const b = z
      .object({ subject: z.string().max(60), topic: z.string().max(120), front: z.string().min(1).max(500), back: z.string().min(1).max(1000) })
      .parse(req.body);
    const id = uid();
    await db
      .insertInto('flashcards')
      .values({ id, user_id: requireUser(req).id, ...b, ease: 2.5, interval_days: 0, repetitions: 0, due_at: now(), created_at: now() })
      .execute();
    res.status(201).json({ id });
  });

  r.post('/flashcards/:id/review', async (req, res) => {
    const b = z.object({ quality: z.number().int().min(0).max(5) }).parse(req.body);
    const userId = requireUser(req).id;
    const c = await db.selectFrom('flashcards').selectAll().where('id', '=', String(req.params.id)).where('user_id', '=', userId).executeTakeFirst();
    if (!c) throw new HttpError(404, 'not_found', 'Card not found.');
    const next = sm2({ ease: c.ease, intervalDays: c.interval_days, repetitions: c.repetitions }, b.quality);
    const due = new Date(Date.now() + next.intervalDays * 86_400_000).toISOString();
    await db
      .updateTable('flashcards')
      .set({ ease: next.ease, interval_days: next.intervalDays, repetitions: next.repetitions, due_at: due })
      .where('id', '=', c.id)
      .execute();
    res.json({ dueAt: due, intervalDays: next.intervalDays });
  });

  r.delete('/flashcards/:id', async (req, res) => {
    await db.deleteFrom('flashcards').where('id', '=', String(req.params.id)).where('user_id', '=', requireUser(req).id).execute();
    res.json({ ok: true });
  });

  // ------------------------------------------------------------- bookmarks
  r.get('/bookmarks', async (req, res) => {
    const rows = await db.selectFrom('bookmarks').selectAll().where('user_id', '=', requireUser(req).id).orderBy('created_at', 'desc').execute();
    const msgIds = rows.filter((b) => b.kind === 'message').map((b) => b.ref_id);
    const msgs = msgIds.length ? await db.selectFrom('messages').select(['id', 'content', 'session_id']).where('id', 'in', msgIds).execute() : [];
    const mm = new Map(msgs.map((m) => [m.id, m]));
    res.json({
      bookmarks: rows.map((b) => ({
        id: b.id,
        kind: b.kind,
        refId: b.ref_id,
        title: b.title,
        note: b.note,
        createdAt: b.created_at,
        content: mm.get(b.ref_id)?.content ?? null,
        sessionId: mm.get(b.ref_id)?.session_id ?? (b.kind === 'session' ? b.ref_id : null),
      })),
    });
  });

  r.post('/bookmarks', async (req, res) => {
    const b = z
      .object({ kind: z.enum(['message', 'session', 'question']), refId: z.string().uuid(), title: z.string().min(1).max(200), note: z.string().max(1000).nullable().optional() })
      .parse(req.body);
    const userId = requireUser(req).id;
    // Ensure the referenced item belongs to this learner.
    const table = b.kind === 'message' ? 'messages' : b.kind === 'session' ? 'tutor_sessions' : 'questions';
    const owned = await db.selectFrom(table).select('id').where('id', '=', b.refId).where('user_id', '=', userId).executeTakeFirst();
    if (!owned) throw new HttpError(404, 'not_found', 'Item not found.');
    const id = uid();
    await db.insertInto('bookmarks').values({ id, user_id: userId, kind: b.kind, ref_id: b.refId, title: b.title, note: b.note ?? null, created_at: now() }).execute();
    res.status(201).json({ id });
  });

  r.delete('/bookmarks/:id', async (req, res) => {
    await db.deleteFrom('bookmarks').where('id', '=', String(req.params.id)).where('user_id', '=', requireUser(req).id).execute();
    res.json({ ok: true });
  });

  // ------------------------------------------------------------- progress
  r.get('/progress', async (req, res) => {
    res.json({ progress: await progressSummary(db, requireUser(req).id) });
  });

  r.get('/adapt-events', async (req, res) => {
    const rows = await db
      .selectFrom('adapt_events')
      .innerJoin('enrollments', 'enrollments.id', 'adapt_events.enrollment_id')
      .select(['adapt_events.id', 'adapt_events.kind', 'adapt_events.reason', 'adapt_events.from_value', 'adapt_events.to_value', 'adapt_events.created_at', 'enrollments.subject', 'enrollments.topic'])
      .where('adapt_events.user_id', '=', requireUser(req).id)
      .orderBy('adapt_events.created_at', 'desc')
      .limit(50)
      .execute();
    res.json({ events: rows });
  });

  // ------------------------------------------------------------- documents
  r.get('/documents', async (req, res) => {
    const rows = await db.selectFrom('documents').selectAll().where('user_id', '=', requireUser(req).id).orderBy('created_at', 'desc').execute();
    res.json({ documents: rows.map((d) => ({ id: d.id, filename: d.filename, mime: d.mime, size: d.size, subject: d.subject, createdAt: d.created_at })) });
  });

  r.post('/documents', upload.single('file'), async (req, res) => {
    const userId = requireUser(req).id;
    if (!req.file) throw new HttpError(400, 'no_file', 'No file uploaded.');
    const subject = typeof req.body?.subject === 'string' && req.body.subject.trim() ? req.body.subject.trim().slice(0, 60) : null;
    const filename = req.file.originalname.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120);
    let text: string;
    try {
      text = await extractText(req.file.buffer, req.file.mimetype, filename);
    } catch (e) {
      throw new HttpError(400, 'unsupported', e instanceof Error ? e.message : 'Could not read the file.');
    }
    const chunks = chunkText(text);
    if (!chunks.length) throw new HttpError(400, 'empty', 'No readable text was found in this file (scanned PDFs need OCR first).');
    const docId = uid();
    await db.transaction().execute(async (trx) => {
      await trx
        .insertInto('documents')
        .values({ id: docId, user_id: userId, filename, mime: req.file!.mimetype, size: req.file!.size, subject, created_at: now() })
        .execute();
      for (let i = 0; i < chunks.length; i++) {
        await trx.insertInto('document_chunks').values({ id: uid(), document_id: docId, user_id: userId, idx: i, text: chunks[i] }).execute();
      }
    });
    // The original file is not stored: only extracted text chunks are kept.
    res.status(201).json({ document: { id: docId, filename, chunks: chunks.length } });
  });

  r.delete('/documents/:id', async (req, res) => {
    await db.deleteFrom('documents').where('id', '=', String(req.params.id)).where('user_id', '=', requireUser(req).id).execute();
    res.json({ ok: true });
  });

  // ------------------------------------------------------------- privacy
  r.get('/privacy/export', async (req, res) => {
    const id = requireUser(req).id;
    const tables = ['enrollments', 'tutor_sessions', 'messages', 'attempts', 'mastery', 'misconceptions', 'flashcards', 'bookmarks', 'exams', 'documents', 'adapt_events'] as const;
    const out: Record<string, unknown> = {};
    const u = await db.selectFrom('users').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
    out.user = toPublicUser(u);
    for (const t of tables) out[t] = await db.selectFrom(t).selectAll().where('user_id', '=', id).execute();
    out.questions = (await db.selectFrom('questions').selectAll().where('user_id', '=', id).execute()).map((q) => ({ ...q, answer_json: undefined }));
    res.setHeader('content-disposition', 'attachment; filename="my-learning-data.json"');
    res.json(out);
  });

  r.delete('/account', async (req, res) => {
    const b = z.object({ password: z.string().min(1) }).parse(req.body);
    const id = requireUser(req).id;
    const u = await db.selectFrom('users').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
    if (!(await verifyPassword(b.password, u.password_hash))) throw new HttpError(401, 'bad_credentials', 'Password is incorrect.');
    // All learner data cascades from the users row.
    await db.deleteFrom('users').where('id', '=', id).execute();
    clearSession(res);
    res.json({ ok: true });
  });

  return r;
}
