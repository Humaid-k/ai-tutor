import type { ProgressSummary, Recommendation } from '../../../shared/src/types.js';
import type { Database } from '../db/index.js';
import { band, retention } from './adaptive.js';

export async function progressSummary(db: Database, userId: string): Promise<ProgressSummary> {
  const [mastery, attempts, mis, enrollments, due, sessions] = await Promise.all([
    db.selectFrom('mastery').selectAll().where('user_id', '=', userId).execute(),
    db.selectFrom('attempts').select(['verdict', 'score', 'hints_used', 'created_at']).where('user_id', '=', userId).where('answer', '!=', '').execute(),
    db.selectFrom('misconceptions').selectAll().where('user_id', '=', userId).orderBy('count', 'desc').limit(10).execute(),
    db.selectFrom('enrollments').selectAll().where('user_id', '=', userId).orderBy('last_active_at', 'desc').execute(),
    db.selectFrom('flashcards').select(({ fn }) => fn.countAll<number>().as('n')).where('user_id', '=', userId).where('due_at', '<=', new Date().toISOString()).executeTakeFirst(),
    db.selectFrom('tutor_sessions').select(['active_seconds']).where('user_id', '=', userId).execute(),
  ]);

  const byDay = new Map<string, { n: number; s: number }>();
  for (const a of attempts) {
    const d = a.created_at.slice(0, 10);
    const cur = byDay.get(d) ?? { n: 0, s: 0 };
    byDay.set(d, { n: cur.n + 1, s: cur.s + a.score });
  }
  const accuracyByDay = [...byDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([day, v]) => ({ day, attempts: v.n, accuracy: v.n ? v.s / v.n : 0 }));

  const recommendations: Recommendation[] = [];
  const dueCount = Number(due?.n ?? 0);
  if (dueCount > 0) {
    recommendations.push({ kind: 'revise_flashcards', reason: `${dueCount} flashcard(s) are due. Short, spaced reviews help you remember for longer.` });
  }
  const weak = mastery
    .filter((m) => m.attempts >= 2 && m.estimate < 0.6)
    .sort((a, b) => a.estimate - b.estimate)
    .slice(0, 3);
  for (const m of weak) {
    const e = enrollments.find((x) => x.subject === m.subject && x.topic === m.topic);
    recommendations.push({
      kind: 'review',
      enrollmentId: e?.id,
      subject: m.subject,
      topic: m.topic,
      concept: m.concept,
      reason: `"${m.concept}": ${m.correct} of ${m.attempts} answers fully correct${m.hints_used ? `, ${m.hints_used} hint(s) used` : ''}. Reviewing it will make the next topics easier.`,
    });
  }
  const fading = mastery
    .filter((m) => m.estimate >= 0.6 && retention(m.estimate, m.last_seen, m.attempts) < 0.45)
    .slice(0, 2);
  for (const m of fading) {
    const e = enrollments.find((x) => x.subject === m.subject && x.topic === m.topic);
    const days = Math.round((Date.now() - Date.parse(m.last_seen)) / 86_400_000);
    recommendations.push({
      kind: 'review',
      enrollmentId: e?.id,
      subject: m.subject,
      topic: m.topic,
      concept: m.concept,
      reason: `You knew "${m.concept}" well, but it has been ${days} day(s). A quick revision check helps keep it.`,
    });
  }
  for (const e of enrollments.slice(0, 3)) {
    if (!recommendations.some((r) => r.enrollmentId === e.id)) {
      recommendations.push({ kind: 'continue', enrollmentId: e.id, subject: e.subject, topic: e.topic, reason: 'Continue where you left off.' });
    }
  }
  if (!enrollments.length) recommendations.push({ kind: 'start', reason: 'Add a subject to get started.' });

  return {
    totals: {
      attempts: attempts.length,
      correct: attempts.filter((a) => a.verdict === 'correct').length,
      partial: attempts.filter((a) => a.verdict === 'partial' || a.verdict === 'careless').length,
      hintsUsed: attempts.reduce((a, b) => a + b.hints_used, 0),
      minutes: Math.round(sessions.reduce((a, s) => a + s.active_seconds, 0) / 60),
    },
    accuracyByDay,
    concepts: mastery.map((m) => ({
      subject: m.subject,
      topic: m.topic,
      concept: m.concept,
      band: band(m),
      estimate: Math.round(m.estimate * 100) / 100,
      attempts: m.attempts,
      correct: m.correct,
      hintsUsed: m.hints_used,
      lastSeen: m.last_seen,
    })),
    misconceptions: mis.map((m) => ({ subject: m.subject, concept: m.concept, description: m.description, count: m.count })),
    recommendations,
    dueFlashcards: dueCount,
  };
}
