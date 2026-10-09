import type { Database } from '../db/index.js';

/**
 * Data minimisation. Conversation transcripts are the most sensitive learner
 * data, so they are deleted after a retention period, while derived progress
 * (mastery, attempts, flashcards) is kept until the account is deleted.
 * Learners under 13 get a shorter transcript retention.
 */
export async function purgeOldTranscripts(db: Database, days: number, childDays: number) {
  const cutoff = new Date(Date.now() - days * 86_400_000).toISOString();
  const childCutoff = new Date(Date.now() - childDays * 86_400_000).toISOString();
  const children = db.selectFrom('users').select('id').where('allow_ai_history', '=', 0);
  const a = await db.deleteFrom('messages').where('created_at', '<', cutoff).executeTakeFirst();
  const b = await db
    .deleteFrom('messages')
    .where('created_at', '<', childCutoff)
    .where('user_id', 'in', children)
    .executeTakeFirst();
  return Number(a.numDeletedRows ?? 0) + Number(b.numDeletedRows ?? 0);
}
