// Pure adaptive-learning logic. No I/O here, so it is easy to test and reason
// about. All numbers are rough estimates used to choose what to do next; the
// UI presents them as bands, never as precise measurements.
import { LEVELS, type AdaptNotice, type Level, type MasteryBand, type Verdict } from '../../../shared/src/types.js';

export interface MasteryState {
  estimate: number;
  attempts: number;
  correct: number;
  partial: number;
  hintsUsed: number;
  streak: number;
}

export const INITIAL_ESTIMATE: Record<Level, number> = {
  foundation: 0.1,
  beginner: 0.2,
  intermediate: 0.3,
  advanced: 0.4,
  expert: 0.5,
};

const SLIP = 0.1;
const TRANSIT = 0.1;

/**
 * Bayesian-Knowledge-Tracing-style update with graded evidence.
 * - `score` in [0,1] blends the "correct" and "incorrect" posteriors.
 * - Hints reduce the evidence weight of a correct answer.
 * - Careless slips count mostly as knowledge (the method was right).
 * - Ambiguous questions are not evidence at all.
 */
export function updateMastery(
  prev: MasteryState,
  e: { verdict: Verdict; score: number; hintsUsed: number; questionType: string; optionCount?: number },
): MasteryState {
  if (e.verdict === 'ambiguous') return prev;
  const guess = e.questionType === 'mcq' ? 1 / Math.max(2, e.optionCount ?? 4) : 0.1;
  let evidence = e.verdict === 'careless' ? 0.7 : e.score;
  if (e.hintsUsed > 0) evidence *= Math.max(0.4, 1 - 0.2 * e.hintsUsed);

  const p = prev.estimate;
  const pIfCorrect = (p * (1 - SLIP)) / (p * (1 - SLIP) + (1 - p) * guess);
  const pIfWrong = (p * SLIP) / (p * SLIP + (1 - p) * (1 - guess));
  const posterior = evidence * pIfCorrect + (1 - evidence) * pIfWrong;
  const next = posterior + (1 - posterior) * TRANSIT * evidence;

  const fullyCorrect = e.verdict === 'correct' && e.hintsUsed === 0;
  return {
    estimate: Math.min(0.99, Math.max(0.01, next)),
    attempts: prev.attempts + 1,
    correct: prev.correct + (e.verdict === 'correct' ? 1 : 0),
    partial: prev.partial + (e.verdict === 'partial' || e.verdict === 'careless' ? 1 : 0),
    hintsUsed: prev.hintsUsed + e.hintsUsed,
    streak: fullyCorrect ? prev.streak + 1 : e.verdict === 'incorrect' ? 0 : prev.streak,
  };
}

export function band(m: Pick<MasteryState, 'estimate' | 'attempts'>): MasteryBand {
  if (m.attempts === 0) return 'not_started';
  if (m.estimate < 0.4) return 'emerging';
  if (m.estimate < 0.6) return 'developing';
  if (m.estimate < 0.8 || m.attempts < 3) return 'secure';
  return 'strong';
}

/** Threshold for "understood well enough to build on". */
export const PREREQUISITE_THRESHOLD = 0.6;

export function canAdvance(m: MasteryState | undefined): { ok: boolean; reason: string } {
  if (!m || m.attempts === 0) {
    return { ok: false, reason: 'You have not practised this concept yet. Try at least one question first so we know it is solid.' };
  }
  if (m.estimate < PREREQUISITE_THRESHOLD) {
    return {
      ok: false,
      reason: `Your answers on this concept so far (${m.correct} correct of ${m.attempts}) suggest it is not secure yet. The next concept builds on it, so let's practise a little more first.`,
    };
  }
  return { ok: true, reason: '' };
}

export interface RecentAttempt {
  verdict: Verdict;
  hintsUsed: number;
  revealed?: boolean;
}

/**
 * Adjusts the working difficulty (1-5) inside a session and explains why.
 * Rules (documented so learners and teachers can predict them):
 *  - 3 fully correct answers in a row, no hints -> one step harder.
 *  - 2 incorrect answers (or revealed solutions) in a row -> one step easier.
 *  - At difficulty 5 with 3 more correct -> suggest the next level.
 *  - At difficulty 1 with 2 more incorrect -> suggest the previous level.
 */
export function adaptDifficulty(
  current: number,
  recent: RecentAttempt[],
  level: Level,
): { difficulty: number; notice: Omit<AdaptNotice, 'createdAt'> | null; resetWindow: boolean } {
  const last = recent.slice(-3);
  const allCorrect = last.length === 3 && last.every((a) => a.verdict === 'correct' && a.hintsUsed === 0 && !a.revealed);
  const lastTwo = recent.slice(-2);
  const struggling = lastTwo.length === 2 && lastTwo.every((a) => a.verdict === 'incorrect' || a.revealed);
  const li = LEVELS.indexOf(level);

  if (allCorrect) {
    if (current < 5) {
      return {
        difficulty: current + 1,
        resetWindow: true,
        notice: {
          kind: 'difficulty_up',
          reason: 'You answered the last 3 questions correctly without hints, so the next questions will be a little more challenging.',
        },
      };
    }
    if (li < LEVELS.length - 1) {
      return {
        difficulty: current,
        resetWindow: true,
        notice: {
          kind: 'level_suggestion',
          suggestedLevel: LEVELS[li + 1],
          reason: `You are consistently solving the hardest questions at the ${level} level. You may be ready for ${LEVELS[li + 1]}.`,
        },
      };
    }
  }
  if (struggling) {
    if (current > 1) {
      return {
        difficulty: current - 1,
        resetWindow: true,
        notice: {
          kind: 'difficulty_down',
          reason: 'The last two questions were difficult, so I will explain again more simply and give you a slightly easier question.',
        },
      };
    }
    if (li > 0) {
      return {
        difficulty: current,
        resetWindow: true,
        notice: {
          kind: 'level_suggestion',
          suggestedLevel: LEVELS[li - 1],
          reason: `Even the simplest questions at the ${level} level are proving hard right now. Switching to ${LEVELS[li - 1]} for a while may help build the foundations.`,
        },
      };
    }
  }
  return { difficulty: current, notice: null, resetWindow: false };
}

/** Diagnostic: 3 questions of increasing difficulty decide the starting level. */
export const DIAGNOSTIC_QUESTIONS = 3;

export function diagnosticLevel(claimed: Level, scores: number[]): { level: Level; reason: string } {
  const total = scores.reduce((a, b) => a + b, 0);
  const i = LEVELS.indexOf(claimed);
  if (total >= 2.75 && i < LEVELS.length - 1) {
    return {
      level: LEVELS[i + 1],
      reason: `You answered all ${scores.length} diagnostic questions correctly, so we will start one level higher (${LEVELS[i + 1]}). You can change this at any time.`,
    };
  }
  if (total <= 1 && i > 0) {
    return {
      level: LEVELS[i - 1],
      reason: `The diagnostic questions showed some gaps (${total.toFixed(1)} of ${scores.length}), so we will start at ${LEVELS[i - 1]} to build a solid base. You can change this at any time.`,
    };
  }
  return { level: claimed, reason: `The diagnostic results fit the ${claimed} level, so we will start there.` };
}

/** SM-2 spaced repetition. quality: 0 (forgot) .. 5 (perfect). */
export function sm2(card: { ease: number; intervalDays: number; repetitions: number }, quality: number) {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let { ease, intervalDays, repetitions } = card;
  if (q < 3) {
    repetitions = 0;
    intervalDays = 10 / (24 * 60); // review again in ~10 minutes
  } else {
    repetitions += 1;
    intervalDays = repetitions === 1 ? 1 : repetitions === 2 ? 3 : Math.round(intervalDays * ease);
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  return { ease, intervalDays, repetitions };
}

/** Difficulty to aim for when starting at a level. */
export const START_DIFFICULTY: Record<Level, number> = {
  foundation: 1,
  beginner: 2,
  intermediate: 3,
  advanced: 3,
  expert: 4,
};

/** Retention estimate decays with time since last practice. */
export function retention(estimate: number, lastSeenIso: string, attempts: number, nowMs = Date.now()): number {
  const days = Math.max(0, (nowMs - Date.parse(lastSeenIso)) / 86_400_000);
  const halfLife = 3 + 4 * Math.min(attempts, 10); // more practice -> slower forgetting
  return estimate * Math.pow(0.5, days / halfLife);
}
