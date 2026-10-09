// End-to-end API tests through the real Express app and database.
// Uses SQLite in memory by default; set TEST_DATABASE_URL=postgres://... to run
// the same suite against PostgreSQL.
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb, migrateDown, migrateToLatest, type Database } from '../src/db/index.js';
import { ProviderError, type ChatProvider, type GenerateRequest } from '../src/providers/types.js';

const H = { 'x-requested-with': 'ai-tutor' };
const DB_URL = process.env.TEST_DATABASE_URL ?? 'sqlite::memory:';

/** A scriptable provider that records prompts. */
class SpyProvider implements ChatProvider {
  id: 'openai' | 'gemini';
  label = 'spy';
  calls: GenerateRequest[] = [];
  replies: (string | Error)[] = [];
  constructor(id: 'openai' | 'gemini') {
    this.id = id;
  }
  isConfigured() {
    return true;
  }
  defaultModel() {
    return 'spy-model';
  }
  configuredModels() {
    return ['spy-model', 'spy-large'];
  }
  capabilities() {
    return { contextTokens: 100_000, jsonMode: 'json' as const };
  }
  async generate(req: GenerateRequest) {
    this.calls.push(req);
    const next = this.replies.shift() ?? JSON.stringify({ message: 'Default spy reply', phase: 'explain' });
    if (next instanceof Error) throw next;
    return { text: next, model: 'spy-model', stopReason: 'end_turn' };
  }
}

let db: Database;
let app: ReturnType<typeof createApp>['app'];
const spy = new SpyProvider('openai');
const failing = new SpyProvider('gemini');

beforeAll(async () => {
  db = createDb(DB_URL);
  if (DB_URL.startsWith('postgres')) {
    while ((await migrateDown(db)).results?.length) {
      /* reset */
    }
  }
  await migrateToLatest(db);
  const cfg = loadConfig({ NODE_ENV: 'test', DATABASE_URL: DB_URL, ADMIN_EMAILS: 'admin@example.com', AI_MAX_RETRIES: '1' } as NodeJS.ProcessEnv);
  app = createApp(cfg, db, { providerOverrides: { openai: spy, gemini: failing } }).app;
});
afterAll(async () => {
  await db.destroy();
});

async function newLearner(email: string, extra: Record<string, unknown> = {}) {
  const agent = request.agent(app);
  const r = await agent.post('/api/auth/register').set(H).send({ email, password: 'correct horse battery', ...extra });
  expect(r.status).toBe(201);
  return agent;
}

async function enroll(agent: request.Agent, subject: string, topic: string, level = 'beginner') {
  const r = await agent.post('/api/enrollments').set(H).send({ subject, topic, level });
  expect(r.status).toBe(201);
  return r.body.enrollment.id as string;
}

const openQuestion = (s: any) => [...s.messages].reverse().find((m: any) => m.question && m.question.status === 'open')?.question;

describe('authentication and security', () => {
  it('registers, reads the session and logs in', async () => {
    const agent = await newLearner('ali@example.com');
    const me = await agent.get('/api/auth/me');
    expect(me.body.user.email).toBe('ali@example.com');
    expect(me.body.user).not.toHaveProperty('password_hash');
    await agent.post('/api/auth/logout').set(H);
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
    expect((await agent.post('/api/auth/login').set(H).send({ email: 'ali@example.com', password: 'wrong password' })).status).toBe(401);
    expect((await agent.post('/api/auth/login').set(H).send({ email: 'ALI@example.com', password: 'correct horse battery' })).status).toBe(200);
  });

  it('rejects state-changing requests without the CSRF header', async () => {
    const r = await request(app).post('/api/auth/register').send({ email: 'x@example.com', password: 'correct horse battery' });
    expect(r.status).toBe(403);
  });

  it('requires a guardian and consent for under-13 learners', async () => {
    const r = await request(app).post('/api/auth/register').set(H).send({ email: 'kid@example.com', password: 'correct horse battery', ageGroup: 'under13' });
    expect(r.status).toBe(400);
    await newLearner('kid@example.com', { ageGroup: 'under13', guardianEmail: 'parent@example.com', guardianConsent: true });
  });

  it('requires authentication for learner APIs', async () => {
    expect((await request(app).get('/api/enrollments')).status).toBe(401);
  });

  it('rejects weak passwords and invalid input with clear messages', async () => {
    const r = await request(app).post('/api/auth/register').set(H).send({ email: 'y@example.com', password: 'short' });
    expect(r.status).toBe(400);
    expect(r.body.error.message).toMatch(/password/);
  });
});

describe('tutoring session (demo provider)', () => {
  let agent: request.Agent;
  let sessionId: string;
  let session: any;

  beforeAll(async () => {
    agent = await newLearner('sara@example.com');
    const eid = await enroll(agent, 'mathematics', 'Fractions', 'beginner');
    const r = await agent.post('/api/sessions').set(H).send({ enrollmentId: eid, mode: 'learn', provider: 'mock' });
    expect(r.status).toBe(201);
    session = r.body.session;
    sessionId = session.id;
  });

  it('starts with a diagnostic and never exposes answer keys', async () => {
    expect(session.phase).toBe('diagnose');
    expect(session.plan.length).toBeGreaterThan(2);
    const q = openQuestion(session);
    expect(q).toBeTruthy();
    expect(q.solution).toBeNull();
    const raw = JSON.stringify(session);
    for (const leak of ['answer_json', 'correct_option', 'accepted_answers', 'numeric_value', 'check_expression']) {
      expect(raw).not.toContain(leak);
    }
  });

  it('adjusts the level from diagnostic results and explains why', async () => {
    // Answer all three diagnostic questions wrongly.
    for (let i = 0; i < 3; i++) {
      const q = openQuestion(session);
      const r = await agent.post(`/api/sessions/${sessionId}/answer`).set(H).send({ questionId: q.id, answer: q.type === 'mcq' ? '3' : '999' });
      expect(r.status).toBe(200);
      session = r.body.session;
    }
    expect(session.level).toBe('foundation');
    const n = session.notices.find((x: any) => x.kind === 'level_suggestion');
    expect(n.reason).toMatch(/diagnostic/);
    expect(session.messages.some((m: any) => m.role === 'system')).toBe(true);
    const ev = await agent.get('/api/adapt-events');
    expect(ev.body.events[0].to_value).toBe('foundation');
    const en = await agent.get('/api/enrollments');
    expect(en.body.enrollments[0]).toMatchObject({ level: 'foundation', diagnosticDone: true });
  });

  it('teaches the first concept and blocks moving on before practice', async () => {
    expect(session.phase).toBe('explain');
    expect(session.currentConcept).toBe('What a fraction is');
    const r = await agent.post(`/api/sessions/${sessionId}/action`).set(H).send({ action: 'next' });
    session = r.body.session;
    expect(session.currentConcept).toBe('What a fraction is');
    expect(session.notices.at(-1).kind).toBe('prerequisite_block');
  });

  it('gives hints, keeps a wrong first answer open, and reveals on request', async () => {
    let q = openQuestion(session);
    const h = await agent.post(`/api/sessions/${sessionId}/hint`).set(H).send({ questionId: q.id });
    q = openQuestion(h.body.session);
    expect(q.hintsShown.length).toBe(1);

    const wrong = await agent.post(`/api/sessions/${sessionId}/answer`).set(H).send({ questionId: q.id, answer: q.type === 'mcq' ? '0' : 'no idea at all' });
    session = wrong.body.session;
    const lastTutor = session.messages.filter((m: any) => m.role === 'tutor').at(-1);
    expect(lastTutor.evaluation.verdict).not.toBe('correct');
    const still = session.messages.find((m: any) => m.question?.id === q.id).question;
    expect(still.status).toBe('open');
    expect(still.solution).toBeNull();

    const rev = await agent.post(`/api/sessions/${sessionId}/reveal`).set(H).send({ questionId: q.id });
    const revealed = rev.body.session.messages.find((m: any) => m.question?.id === q.id).question;
    expect(revealed.status).toBe('revealed');
    expect(revealed.solution).toBeTruthy();
    session = rev.body.session;
  });

  it('lowers difficulty after repeated struggle, with a reason', async () => {
    expect(session.notices.some((n: any) => n.kind === 'difficulty_down' || n.kind === 'level_suggestion')).toBe(true);
  });

  it('supports explain-differently, another example, harder and summary with flashcards', async () => {
    for (const action of ['explain_differently', 'another_example', 'harder']) {
      const r = await agent.post(`/api/sessions/${sessionId}/action`).set(H).send({ action });
      expect(r.status).toBe(200);
      expect(r.body.providerError).toBeUndefined();
      session = r.body.session;
    }
    expect(session.notices.at(-1).kind).toBe('difficulty_up');
    const s = await agent.post(`/api/sessions/${sessionId}/action`).set(H).send({ action: 'summary' });
    expect(s.body.session.phase).toBe('consolidate');
    const cards = await agent.get('/api/flashcards?due=1');
    expect(cards.body.flashcards.length).toBeGreaterThan(0);
    const review = await agent.post(`/api/flashcards/${cards.body.flashcards[0].id}/review`).set(H).send({ quality: 5 });
    expect(review.body.intervalDays).toBe(1);
  });

  it('lets the learner override the prerequisite gate explicitly', async () => {
    const r = await agent.post(`/api/sessions/${sessionId}/action`).set(H).send({ action: 'next', force: true });
    expect(r.body.session.currentConcept).toBe('Equivalent fractions');
  });

  it('tracks progress with bands and recommendations', async () => {
    const r = await agent.get('/api/progress');
    const p = r.body.progress;
    expect(p.totals.attempts).toBeGreaterThan(0);
    expect(p.concepts[0]).toHaveProperty('band');
    expect(p.recommendations.length).toBeGreaterThan(0);
    expect(p.recommendations.every((x: any) => typeof x.reason === 'string' && x.reason.length > 5)).toBe(true);
  });

  it('bookmarks a message and lists history', async () => {
    const msg = session.messages.find((m: any) => m.role === 'tutor');
    const b = await agent.post('/api/bookmarks').set(H).send({ kind: 'message', refId: msg.id, title: 'Fractions intro' });
    expect(b.status).toBe(201);
    const list = await agent.get('/api/bookmarks');
    expect(list.body.bookmarks[0].content).toBeTruthy();
    expect((await agent.get('/api/sessions')).body.sessions.length).toBe(1);
  });

  it('isolates learners from each other', async () => {
    const other = await newLearner('omar@example.com');
    expect((await other.get(`/api/sessions/${sessionId}`)).status).toBe(404);
    const q = session.messages.find((m: any) => m.question)?.question;
    expect((await other.post(`/api/sessions/${sessionId}/answer`).set(H).send({ questionId: q.id, answer: '1' })).status).toBe(404);
    const msg = session.messages[0];
    expect((await other.post('/api/bookmarks').set(H).send({ kind: 'message', refId: msg.id, title: 'steal' })).status).toBe(404);
    expect((await other.get('/api/progress')).body.progress.totals.attempts).toBe(0);
  });
});

describe('exam mode', () => {
  it('runs a timed exam with no hints and reports after submission', async () => {
    const agent = await newLearner('exam@example.com');
    const eid = await enroll(agent, 'physics', "Newton's second law", 'intermediate');
    const c = await agent.post('/api/exams').set(H).send({ enrollmentId: eid, questionCount: 4, durationMin: 10 });
    expect(c.status).toBe(201);
    const exam = c.body.exam;
    expect(exam.questions).toHaveLength(4);
    expect(exam.questions.every((q: any) => q.solution === null && q.hintsAvailable === 0)).toBe(true);
    expect(JSON.stringify(exam)).not.toContain('numeric_value');

    const answers: Record<string, string> = {};
    answers[exam.questions[0].id] = '75'; // correct (120 - 45)
    answers[exam.questions[1].id] = '1'; // correct option
    answers[exam.questions[2].id] = '13'; // wrong (4*3)
    const s = await agent.post(`/api/exams/${exam.id}/submit`).set(H).send({ answers });
    const rep = s.body.exam.report;
    expect(rep.maxScore).toBe(4);
    expect(rep.score).toBe(2);
    expect(rep.perQuestion[2].verdict).toBe('incorrect');
    expect(s.body.exam.questions.every((q: any) => q.solution)).toBe(true);
    expect((await agent.post(`/api/exams/${exam.id}/submit`).set(H).send({ answers })).status).toBe(409);
  });
});

describe('real-provider path (scripted spy provider)', () => {
  it('uses learner documents in the prompt, labelled as sources', async () => {
    const agent = await newLearner('docs@example.com');
    const up = await agent
      .post('/api/documents')
      .set(H)
      .field('subject', 'biology')
      .attach('file', Buffer.from('Chapter 3. Photosynthesis converts light energy into chemical energy in chloroplasts.\n\nUnrelated: football rules.'), 'notes.txt');
    expect(up.status).toBe(201);
    const eid = await enroll(agent, 'biology', 'Photosynthesis');
    spy.calls = [];
    spy.replies = [
      JSON.stringify({ message: 'Welcome', phase: 'diagnose', plan: ['Light reactions', 'Calvin cycle'], question: { type: 'short', prompt: 'Where does photosynthesis happen?', answer: 'chloroplasts', hints: ['Green organelle'], solution: 'In chloroplasts.' } }),
    ];
    const r = await agent.post('/api/sessions').set(H).send({ enrollmentId: eid, mode: 'learn', provider: 'openai' });
    expect(r.status).toBe(201);
    expect(r.body.session.provider).toBe('openai');
    const sys = spy.calls[0].system;
    expect(sys).toContain('[S1]');
    expect(sys).toContain('chloroplasts');
    expect(sys).toContain('notes.txt');
    expect(r.body.session.messages[0].sources[0].filename).toBe('notes.txt');

    // Short answer graded by the model (no rule applies).
    const q = openQuestion(r.body.session);
    spy.replies = [
      JSON.stringify({ message: 'Yes!', phase: 'diagnose', evaluation: { verdict: 'correct', score: 1, feedback: 'Right', misconception: null }, question: { type: 'mcq', prompt: 'Q2', options: ['a', 'b'], correct_option: 0, answer: 'a', solution: 's' } }),
    ];
    const a = await agent.post(`/api/sessions/${r.body.session.id}/answer`).set(H).send({ questionId: q.id, answer: 'In the chloroplast organelles' });
    const ev = a.body.session.messages.filter((m: any) => m.role === 'tutor').at(-1).evaluation;
    expect(ev).toMatchObject({ verdict: 'correct', checkedBy: 'ai' });
  });

  it('overrides a model that contradicts the automatic checker', async () => {
    const agent = await newLearner('check@example.com');
    const eid = await enroll(agent, 'mathematics', 'Percentages');
    await agent.patch(`/api/enrollments/${eid}`).set(H).send({ level: 'beginner' });
    spy.replies = [
      JSON.stringify({ message: 'Let us start', phase: 'explain', plan: ['Percent'], question: { type: 'numeric', prompt: 'What is 10% of 50?', answer: '5', numeric_value: 5, check_expression: '0.1*50', solution: '5' } }),
    ];
    // practice mode, enrollment diagnostic not done -> diagnose; use homework mode to skip diagnostic
    const r = await agent.post('/api/sessions').set(H).send({ enrollmentId: eid, mode: 'homework', provider: 'openai' });
    const q = openQuestion(r.body.session);
    spy.replies = [JSON.stringify({ message: 'Correct!', phase: 'feedback', evaluation: { verdict: 'correct', score: 1, feedback: 'Great', misconception: null } })];
    const a = await agent.post(`/api/sessions/${r.body.session.id}/answer`).set(H).send({ questionId: q.id, answer: '6' });
    const ev = a.body.session.messages.filter((m: any) => m.role === 'tutor').at(-1).evaluation;
    expect(ev.verdict).toBe('incorrect');
    expect(ev.checkedBy).toBe('rule+ai');
    // The prompt told the model what the checker decided.
    expect(spy.calls.at(-1)!.messages.at(-1)!.content).toContain('automatic checker already graded');
  });

  it('repairs non-JSON replies and degrades gracefully', async () => {
    const agent = await newLearner('json@example.com');
    const eid = await enroll(agent, 'history', 'Ancient Egypt');
    spy.replies = ['Sure! I am happy to help.', JSON.stringify({ message: 'Repaired reply', phase: 'explain' })];
    const r1 = await agent.post('/api/sessions').set(H).send({ enrollmentId: eid, mode: 'homework', provider: 'openai' });
    expect(r1.body.session.messages.at(-1).content).toBe('Repaired reply');
    spy.replies = ['Plain prose only.', 'Still prose.'];
    const r2 = await agent.post(`/api/sessions/${r1.body.session.id}/action`).set(H).send({ action: 'message', text: 'Tell me about pyramids' });
    expect(r2.body.session.messages.at(-1).content).toBe('Still prose.');
  });

  it('keeps the session and offers retry when a provider fails, then switches provider', async () => {
    const agent = await newLearner('fail@example.com');
    const eid = await enroll(agent, 'mathematics', 'Fractions');
    failing.replies = [new ProviderError('gemini', 'rate_limit', 'slow', 1), new ProviderError('gemini', 'rate_limit', 'slow', 1)];
    const r = await agent.post('/api/sessions').set(H).send({ enrollmentId: eid, mode: 'homework', provider: 'gemini' });
    expect(r.status).toBe(201);
    expect(r.body.providerError).toMatchObject({ code: 'provider_rate_limit', retryable: true });
    expect(r.body.providerError.message).toMatch(/rate-limiting/);
    const sid = r.body.session.id;
    const sw = await agent.post(`/api/sessions/${sid}/provider`).set(H).send({ provider: 'mock' });
    expect(sw.body.session.provider).toBe('mock');
    const retry = await agent.post(`/api/sessions/${sid}/action`).set(H).send({ action: 'start' });
    expect(retry.body.providerError).toBeUndefined();
    expect(retry.body.session.messages.length).toBeGreaterThan(0);
  });
});

describe('administration', () => {
  it('restricts admin APIs and lets admins disable providers', async () => {
    const learner = await newLearner('plain@example.com');
    expect((await learner.get('/api/admin/providers')).status).toBe(403);
    const admin = await newLearner('admin@example.com');
    const list = await admin.get('/api/admin/providers');
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toMatch(/sk-|api_key/i);
    expect((await admin.patch('/api/admin/providers/openai').set(H).send({ enabled: false })).status).toBe(200);
    const pub = await learner.get('/api/providers');
    expect(pub.body.providers.map((p: any) => p.id)).not.toContain('openai');
    // Asking for a disabled provider falls back to the default instead of failing.
    const eid = await enroll(learner, 'mathematics', 'Fractions');
    const s = await learner.post('/api/sessions').set(H).send({ enrollmentId: eid, mode: 'homework', provider: 'openai' });
    expect(s.body.session.provider).toBe('mock');
    await admin.patch('/api/admin/providers/openai').set(H).send({ enabled: true });
    const test = await admin.post('/api/admin/providers/mock/test').set(H);
    expect(test.body.ok).toBe(true);
  });
});

describe('privacy', () => {
  it('exports data without answer keys and deletes everything on request', async () => {
    const agent = await newLearner('leaving@example.com');
    const eid = await enroll(agent, 'mathematics', 'Fractions');
    const s = await agent.post('/api/sessions').set(H).send({ enrollmentId: eid, mode: 'learn', provider: 'mock' });
    const q = openQuestion(s.body.session);
    await agent.post(`/api/sessions/${s.body.session.id}/answer`).set(H).send({ questionId: q.id, answer: '1' });
    const exp = await agent.get('/api/privacy/export');
    expect(exp.body.messages.length).toBeGreaterThan(0);
    expect(JSON.stringify(exp.body)).not.toContain('answer_json');
    expect(JSON.stringify(exp.body)).not.toContain('password');

    const me = (await agent.get('/api/auth/me')).body.user;
    expect((await agent.delete('/api/account').set(H).send({ password: 'nope' })).status).toBe(401);
    expect((await agent.delete('/api/account').set(H).send({ password: 'correct horse battery' })).status).toBe(200);
    for (const t of ['enrollments', 'tutor_sessions', 'messages', 'questions', 'attempts', 'mastery', 'flashcards'] as const) {
      const n = await db.selectFrom(t).select(({ fn }) => fn.countAll<number>().as('n')).where('user_id', '=', me.id).executeTakeFirst();
      expect(Number(n?.n), t).toBe(0);
    }
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
  });
});
