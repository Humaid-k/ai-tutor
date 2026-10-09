import type { Selectable } from 'kysely';
import {
  LEVELS,
  type AdaptNotice,
  type ChatMessage,
  type Evaluation,
  type Level,
  type Mode,
  type ProviderId,
  type PublicQuestion,
  type SessionView,
  type SourceRef,
  type TutorAction,
  type Verdict,
} from '../../../shared/src/types.js';
import type { Database } from '../db/index.js';
import type { EnrollmentsTable, QuestionsTable, TutorSessionsTable, UsersTable } from '../db/schema.js';
import { retrieveForUser } from '../documents/documents.js';
import { HttpError, now, parseJson, uid } from '../lib/util.js';
import type { MockMeta } from '../providers/mock.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { describeProviderError, ProviderError, type ProviderMessage } from '../providers/types.js';
import {
  adaptDifficulty,
  band,
  canAdvance,
  DIAGNOSTIC_QUESTIONS,
  diagnosticLevel,
  INITIAL_ESTIMATE,
  START_DIFFICULTY,
  updateMastery,
  type MasteryState,
  type RecentAttempt,
} from './adaptive.js';
import { ruleGrade, sampleFunction, verifyAnswerKey, type RuleResult, type StoredAnswer } from './grading.js';
import { actionInstruction, buildSystemPrompt, type ActionInput, type PromptContext } from './prompts.js';
import { extractJson, TutorTurn, tutorTurnJsonSchema, type QuestionSpec } from './protocol.js';

export interface SessionState {
  plan: string[];
  conceptIndex: number;
  workingDifficulty: number;
  diagnostic: { active: boolean; index: number; scores: number[] };
  recent: RecentAttempt[];
  notices: AdaptNotice[];
  askedPrompts: string[];
  openQuestionId: string | null;
  lastActivityAt: string;
}

type SessionRow = Selectable<TutorSessionsTable>;
type QuestionRow = Selectable<QuestionsTable>;
type UserRow = Selectable<UsersTable>;
type EnrollmentRow = Selectable<EnrollmentsTable>;

const DIAGNOSE_MODES: Mode[] = ['learn', 'practice', 'challenge', 'socratic', 'visual', 'language'];
const MAX_INPUT = 4000;

export interface TurnResult {
  session: SessionView;
  providerError?: { code: string; message: string; retryable: boolean };
}

export class TutorService {
  constructor(
    private db: Database,
    private providers: ProviderRegistry,
  ) {}

  // ---------------------------------------------------------------- loading

  private async load(userId: string, sessionId: string) {
    const session = await this.db
      .selectFrom('tutor_sessions')
      .selectAll()
      .where('id', '=', sessionId)
      .where('user_id', '=', userId)
      .executeTakeFirst();
    if (!session) throw new HttpError(404, 'not_found', 'Session not found.');
    const enrollment = await this.db
      .selectFrom('enrollments')
      .selectAll()
      .where('id', '=', session.enrollment_id)
      .executeTakeFirstOrThrow();
    const user = await this.db.selectFrom('users').selectAll().where('id', '=', userId).executeTakeFirstOrThrow();
    const state = parseJson<SessionState>(session.state_json, null as unknown as SessionState);
    return { session, enrollment, user, state };
  }

  private async saveState(session: SessionRow, state: SessionState, extra: Partial<SessionRow> = {}) {
    const t = Date.now();
    const gap = Math.max(0, (t - Date.parse(state.lastActivityAt)) / 1000);
    // Count at most 2 minutes between interactions as active learning time.
    const active = session.active_seconds + Math.min(gap, 120);
    state.lastActivityAt = new Date(t).toISOString();
    await this.db
      .updateTable('tutor_sessions')
      .set({ state_json: JSON.stringify(state), active_seconds: Math.round(active), ...extra })
      .where('id', '=', session.id)
      .execute();
  }

  // ---------------------------------------------------------------- context

  private async masteryRows(userId: string, e: EnrollmentRow) {
    return this.db
      .selectFrom('mastery')
      .selectAll()
      .where('user_id', '=', userId)
      .where('subject', '=', e.subject)
      .where('topic', '=', e.topic)
      .execute();
  }

  private async promptContext(
    user: UserRow,
    e: EnrollmentRow,
    s: SessionRow,
    state: SessionState,
    query: string,
  ): Promise<{ ctx: PromptContext; sources: SourceRef[] }> {
    const caps = this.providers.get(s.provider as ProviderId).capabilities(s.model);
    const mastery = await this.masteryRows(user.id, e);
    const mis = await this.db
      .selectFrom('misconceptions')
      .select(['description'])
      .where('user_id', '=', user.id)
      .where('subject', '=', e.subject)
      .orderBy('count', 'desc')
      .limit(5)
      .execute();
    const k = caps.contextTokens < 16_000 ? 1 : 3;
    const chunks = await retrieveForUser(this.db, user.id, e.subject, `${e.topic} ${query}`, k);
    const concept = state.plan[state.conceptIndex] ?? null;
    return {
      ctx: {
        learnerName: user.display_name,
        ageGroup: user.age_group as PromptContext['ageGroup'],
        teachingLanguage: user.teaching_language,
        teachingStyle: user.teaching_style as PromptContext['teachingStyle'],
        sessionMinutes: user.session_minutes,
        subject: e.subject,
        topic: e.topic,
        goals: e.goals,
        level: s.level as Level,
        mode: s.mode as Mode,
        workingDifficulty: state.workingDifficulty,
        plan: state.plan,
        currentConcept: concept,
        masterySummary: mastery
          .map((m) => `${m.concept}: ${band({ estimate: m.estimate, attempts: m.attempts })} (${m.correct}/${m.attempts} correct, ${m.hints_used} hints)`)
          .join('; '),
        misconceptions: mis.map((m) => m.description),
        sources: chunks.map((c, i) => ({ label: `S${i + 1}`, filename: c.filename, text: c.text })),
      },
      sources: chunks.map((c) => ({ documentId: c.document_id, filename: c.filename, chunkIndex: c.idx })),
    };
  }

  /** Recent conversation as provider messages, budgeted by the model's context. */
  private async history(session: SessionRow): Promise<ProviderMessage[]> {
    const caps = this.providers.get(session.provider as ProviderId).capabilities(session.model);
    const limit = caps.contextTokens < 16_000 ? 6 : caps.contextTokens < 200_000 ? 20 : 40;
    const rows = await this.db
      .selectFrom('messages')
      .leftJoin('questions', 'questions.id', 'messages.question_id')
      .select(['messages.role', 'messages.content', 'questions.prompt as qprompt', 'questions.options_json'])
      .where('messages.session_id', '=', session.id)
      .where('messages.role', '!=', 'system')
      .orderBy('messages.created_at', 'desc')
      .limit(limit)
      .execute();
    return rows.reverse().map((r) => {
      let content = r.content;
      if (r.role === 'tutor' && r.qprompt) {
        const opts = parseJson<string[] | null>(r.options_json, null);
        content += `\n\n[Question asked] ${r.qprompt}${opts ? `\nOptions: ${opts.map((o, i) => `${i}) ${o}`).join(' | ')}` : ''}`;
      }
      return { role: r.role === 'tutor' ? 'assistant' : 'user', content } as ProviderMessage;
    });
  }

  // ---------------------------------------------------------------- AI call

  private async callTutor(
    user: UserRow,
    e: EnrollmentRow,
    s: SessionRow,
    state: SessionState,
    input: ActionInput,
    meta: Partial<MockMeta>,
  ): Promise<{ turn: TutorTurn; sources: SourceRef[] }> {
    const query = `${state.plan[state.conceptIndex] ?? ''} ${input.learnerText ?? ''}`;
    const { ctx, sources } = await this.promptContext(user, e, s, state, query);
    const system = buildSystemPrompt(ctx);
    const messages = mergeRoles([...(await this.history(s)), { role: 'user', content: actionInstruction(input) }]);
    const fullMeta: MockMeta = {
      action: input.action,
      lang: user.teaching_language,
      subject: e.subject,
      topic: e.topic,
      level: s.level,
      conceptIndex: state.conceptIndex,
      difficulty: state.workingDifficulty,
      askedPrompts: state.askedPrompts,
      learnerText: input.learnerText,
      ...meta,
    };
    const provider = s.provider as ProviderId;
    const req = { model: s.model, system, messages, maxTokens: 4000, json: { schema: tutorTurnJsonSchema }, meta: fullMeta as unknown as Record<string, unknown> };
    const first = await this.providers.generate(provider, req);
    let parsed = TutorTurn.safeParse(extractJson(first.text));
    if (!parsed.success) {
      // One repair attempt: some models wrap JSON in prose or truncate it.
      const repair = await this.providers.generate(provider, {
        ...req,
        messages: mergeRoles([
          ...messages,
          { role: 'assistant', content: first.text.slice(0, 6000) || '(empty)' },
          { role: 'user', content: 'Your previous reply was not a valid JSON object in the required FORMAT. Reply again with ONLY that JSON object.' },
        ]),
      });
      parsed = TutorTurn.safeParse(extractJson(repair.text));
      if (!parsed.success) {
        const text = repair.text || first.text;
        if (!text.trim()) throw new ProviderError(provider, 'bad_output', 'Empty reply');
        // Degrade gracefully: show the text as a plain tutor message.
        return { turn: TutorTurn.parse({ message: text, phase: 'explain' }), sources };
      }
    }
    return { turn: parsed.data, sources };
  }

  // ---------------------------------------------------------------- persistence of a turn

  private async persistTurn(
    user: UserRow,
    e: EnrollmentRow,
    s: SessionRow,
    state: SessionState,
    turn: TutorTurn,
    sources: SourceRef[],
    evaluation: Evaluation | null = null,
  ) {
    if (turn.plan?.length && !state.plan.length) state.plan = turn.plan.slice(0, 8).map((c) => c.slice(0, 120));
    let questionId: string | null = null;
    const warnings: string[] = [];
    if (turn.question && turn.question.prompt.trim() && s.mode !== 'exam') {
      const { question, warnings: w } = verifyAnswerKey(turn.question);
      warnings.push(...w);
      questionId = await this.insertQuestion(user.id, e, { sessionId: s.id, examId: null }, question, turn.concept ?? state.plan[state.conceptIndex] ?? e.topic);
      if (state.openQuestionId && state.openQuestionId !== questionId) {
        await this.db.updateTable('questions').set({ status: 'answered' }).where('id', '=', state.openQuestionId).where('status', '=', 'open').execute();
      }
      state.openQuestionId = questionId;
      state.askedPrompts = [...state.askedPrompts, question.prompt].slice(-50);
    }
    if (turn.flashcards?.length) await this.saveFlashcards(user.id, e, turn.flashcards);
    await this.db
      .insertInto('messages')
      .values({
        id: uid(),
        session_id: s.id,
        user_id: user.id,
        role: 'tutor',
        content: renderVisuals(turn.message),
        question_id: questionId,
        meta_json: JSON.stringify({ phase: turn.phase, evaluation, sources, warnings }),
        created_at: now(),
      })
      .execute();
    await this.db.updateTable('tutor_sessions').set({ phase: turn.phase }).where('id', '=', s.id).execute();
  }

  async insertQuestion(
    userId: string,
    e: Pick<EnrollmentRow, 'subject' | 'topic'>,
    owner: { sessionId: string | null; examId: string | null },
    q: QuestionSpec,
    concept: string,
  ): Promise<string> {
    const id = uid();
    const answer: StoredAnswer = {
      correct_option: q.correct_option,
      answer: q.answer,
      accepted_answers: q.accepted_answers,
      numeric_value: q.numeric_value,
      tolerance: q.tolerance,
    };
    await this.db
      .insertInto('questions')
      .values({
        id,
        user_id: userId,
        session_id: owner.sessionId,
        exam_id: owner.examId,
        subject: e.subject,
        topic: e.topic,
        concept: (q.concept ?? concept).slice(0, 200),
        type: q.type,
        prompt: q.prompt,
        options_json: q.options ? JSON.stringify(q.options) : null,
        answer_json: JSON.stringify(answer),
        hints_json: JSON.stringify(q.hints.slice(0, 3)),
        solution: q.solution || q.answer,
        difficulty: q.difficulty,
        hints_shown: 0,
        status: 'open',
        created_at: now(),
      })
      .execute();
    return id;
  }

  private async saveFlashcards(userId: string, e: EnrollmentRow, cards: { front: string; back: string }[]) {
    const existing = new Set(
      (
        await this.db.selectFrom('flashcards').select('front').where('user_id', '=', userId).where('topic', '=', e.topic).execute()
      ).map((r) => r.front),
    );
    for (const c of cards.slice(0, 10)) {
      if (!c.front.trim() || existing.has(c.front)) continue;
      await this.db
        .insertInto('flashcards')
        .values({
          id: uid(),
          user_id: userId,
          subject: e.subject,
          topic: e.topic,
          front: c.front.slice(0, 500),
          back: c.back.slice(0, 1000),
          ease: 2.5,
          interval_days: 0,
          repetitions: 0,
          due_at: now(),
          created_at: now(),
        })
        .execute();
    }
  }

  private async addLearnerMessage(s: SessionRow, userId: string, content: string, questionId: string | null = null) {
    await this.db
      .insertInto('messages')
      .values({ id: uid(), session_id: s.id, user_id: userId, role: 'learner', content, question_id: questionId, meta_json: null, created_at: now() })
      .execute();
  }

  private async addSystemMessage(s: SessionRow, userId: string, content: string, meta: object = {}) {
    await this.db
      .insertInto('messages')
      .values({ id: uid(), session_id: s.id, user_id: userId, role: 'system', content, question_id: null, meta_json: JSON.stringify(meta), created_at: now() })
      .execute();
  }

  private async notice(e: EnrollmentRow, s: SessionRow, state: SessionState, n: Omit<AdaptNotice, 'createdAt'>, from?: string, to?: string) {
    const full: AdaptNotice = { ...n, createdAt: now() };
    state.notices = [...state.notices, full].slice(-20);
    await this.db
      .insertInto('adapt_events')
      .values({
        id: uid(),
        user_id: e.user_id,
        enrollment_id: e.id,
        session_id: s.id,
        kind: n.kind,
        reason: n.reason,
        from_value: from ?? null,
        to_value: to ?? n.suggestedLevel ?? null,
        created_at: full.createdAt,
      })
      .execute();
  }

  // ---------------------------------------------------------------- public API

  async createSession(
    userId: string,
    input: { enrollmentId: string; mode: Mode; provider?: ProviderId | null; model?: string | null },
  ): Promise<TurnResult> {
    if (input.mode === 'exam') throw new HttpError(400, 'use_exam_api', 'Exam mode uses the exam endpoints.');
    const e = await this.db
      .selectFrom('enrollments')
      .selectAll()
      .where('id', '=', input.enrollmentId)
      .where('user_id', '=', userId)
      .executeTakeFirst();
    if (!e) throw new HttpError(404, 'not_found', 'Subject not found.');
    const { provider, model } = await this.providers.resolve({ provider: input.provider, model: input.model });
    const level = e.level as Level;
    const diagnose = !e.diagnostic_done && DIAGNOSE_MODES.includes(input.mode);
    const state: SessionState = {
      plan: [],
      conceptIndex: 0,
      workingDifficulty: input.mode === 'challenge' ? Math.min(5, START_DIFFICULTY[level] + 2) : START_DIFFICULTY[level],
      diagnostic: { active: diagnose, index: 0, scores: [] },
      recent: [],
      notices: [],
      askedPrompts: [],
      openQuestionId: null,
      lastActivityAt: now(),
    };
    // Reuse the plan from the learner's previous session on this subject.
    const prev = await this.db
      .selectFrom('tutor_sessions')
      .select(['state_json'])
      .where('enrollment_id', '=', e.id)
      .orderBy('started_at', 'desc')
      .executeTakeFirst();
    if (prev) {
      const ps = parseJson<SessionState | null>(prev.state_json, null);
      if (ps?.plan.length) {
        state.plan = ps.plan;
        state.conceptIndex = Math.min(ps.conceptIndex, ps.plan.length - 1);
      }
    }
    const session: SessionRow = {
      id: uid(),
      user_id: userId,
      enrollment_id: e.id,
      mode: input.mode,
      level,
      phase: diagnose ? 'diagnose' : 'explain',
      provider,
      model,
      state_json: JSON.stringify(state),
      started_at: now(),
      ended_at: null,
      active_seconds: 0,
    };
    await this.db.insertInto('tutor_sessions').values(session).execute();
    await this.db.updateTable('enrollments').set({ last_active_at: now() }).where('id', '=', e.id).execute();
    return this.runAction(userId, session.id, diagnose ? { action: 'diagnose', diagnosticIndex: 0 } : { action: 'start' }, { diagnosticIndex: 0 });
  }

  /** Runs a tutor turn; provider failures are returned (not thrown) so the UI
   * can offer Retry / Switch provider while keeping the session intact. */
  private async runAction(userId: string, sessionId: string, input: ActionInput, meta: Partial<MockMeta> = {}): Promise<TurnResult> {
    const { session, enrollment, user, state } = await this.load(userId, sessionId);
    try {
      const { turn, sources } = await this.callTutor(user, enrollment, session, state, input, meta);
      await this.persistTurn(user, enrollment, session, state, turn, sources);
      await this.saveState(session, state);
      return { session: await this.view(userId, sessionId) };
    } catch (err) {
      if (err instanceof ProviderError) {
        await this.saveState(session, state);
        return { session: await this.view(userId, sessionId), providerError: providerErrorBody(err) };
      }
      throw err;
    }
  }

  async act(userId: string, sessionId: string, action: TutorAction, opts: { text?: string; force?: boolean } = {}): Promise<TurnResult> {
    const { session, enrollment, user, state } = await this.load(userId, sessionId);
    if (session.ended_at) throw new HttpError(409, 'ended', 'This session has ended. Start a new one.');
    const text = (opts.text ?? '').slice(0, MAX_INPUT);

    switch (action) {
      case 'message': {
        if (!text.trim()) throw new HttpError(400, 'empty', 'Message is empty.');
        await this.addLearnerMessage(session, userId, text);
        return this.runAction(userId, sessionId, { action: 'message', learnerText: text });
      }
      case 'harder':
      case 'easier': {
        const before = state.workingDifficulty;
        state.workingDifficulty = Math.max(1, Math.min(5, before + (action === 'harder' ? 1 : -1)));
        if (state.workingDifficulty !== before) {
          await this.notice(
            enrollment,
            session,
            state,
            {
              kind: action === 'harder' ? 'difficulty_up' : 'difficulty_down',
              reason: action === 'harder' ? 'You asked for a more challenging question.' : 'You asked for an easier question.',
            },
            String(before),
            String(state.workingDifficulty),
          );
        }
        await this.saveState(session, state);
        return this.runAction(userId, sessionId, { action });
      }
      case 'next': {
        if (state.diagnostic.active) throw new HttpError(409, 'diagnostic', 'Please finish the 3 diagnostic questions first.');
        const concept = state.plan[state.conceptIndex];
        const mastery = concept ? await this.getMastery(userId, enrollment, concept) : undefined;
        const gate = canAdvance(mastery);
        if (concept && !gate.ok && !opts.force) {
          await this.notice(enrollment, session, state, { kind: 'prerequisite_block', reason: gate.reason });
          await this.saveState(session, state);
          return this.runAction(userId, sessionId, { action: 'remediate', blockedReason: gate.reason }, { learnerText: gate.reason, action: 'remediate' });
        }
        if (concept && !gate.ok && opts.force) {
          await this.addSystemMessage(session, userId, 'You chose to continue before this concept was secure. It has been added to your review list.');
        }
        const last = state.conceptIndex >= state.plan.length - 1;
        if (!last) state.conceptIndex += 1;
        state.recent = [];
        await this.saveState(session, state);
        return this.runAction(
          userId,
          sessionId,
          { action: 'next', nextConcept: last ? null : state.plan[state.conceptIndex] },
          { action: last ? 'all_done' : 'next' },
        );
      }
      case 'explain_differently':
      case 'another_example':
      case 'quiz':
      case 'summary':
        return this.runAction(userId, sessionId, { action });
      case 'start':
        return this.runAction(userId, sessionId, { action: 'start' });
      default:
        throw new HttpError(400, 'bad_action', `Unsupported action ${action}`);
    }
  }

  private async getMastery(userId: string, e: EnrollmentRow, concept: string): Promise<MasteryState | undefined> {
    const r = await this.db
      .selectFrom('mastery')
      .selectAll()
      .where('user_id', '=', userId)
      .where('subject', '=', e.subject)
      .where('topic', '=', e.topic)
      .where('concept', '=', concept)
      .executeTakeFirst();
    return r
      ? { estimate: r.estimate, attempts: r.attempts, correct: r.correct, partial: r.partial, hintsUsed: r.hints_used, streak: r.streak }
      : undefined;
  }

  async recordMastery(userId: string, e: Pick<EnrollmentRow, 'subject' | 'topic' | 'level'>, q: QuestionRow, verdict: Verdict, score: number, hintsUsed: number) {
    const existing = await this.db
      .selectFrom('mastery')
      .selectAll()
      .where('user_id', '=', userId)
      .where('subject', '=', e.subject)
      .where('topic', '=', e.topic)
      .where('concept', '=', q.concept)
      .executeTakeFirst();
    const prev: MasteryState = existing
      ? { estimate: existing.estimate, attempts: existing.attempts, correct: existing.correct, partial: existing.partial, hintsUsed: existing.hints_used, streak: existing.streak }
      : { estimate: INITIAL_ESTIMATE[e.level as Level] ?? 0.2, attempts: 0, correct: 0, partial: 0, hintsUsed: 0, streak: 0 };
    const next = updateMastery(prev, {
      verdict,
      score,
      hintsUsed,
      questionType: q.type,
      optionCount: parseJson<string[] | null>(q.options_json, null)?.length,
    });
    const values = {
      estimate: next.estimate,
      attempts: next.attempts,
      correct: next.correct,
      partial: next.partial,
      hints_used: next.hintsUsed,
      streak: next.streak,
      last_seen: now(),
    };
    if (existing) await this.db.updateTable('mastery').set(values).where('id', '=', existing.id).execute();
    else
      await this.db
        .insertInto('mastery')
        .values({ id: uid(), user_id: userId, subject: e.subject, topic: e.topic, concept: q.concept, ...values })
        .execute();
    return next;
  }

  async recordMisconception(userId: string, subject: string, concept: string, description: string) {
    const d = description.slice(0, 300);
    const ex = await this.db
      .selectFrom('misconceptions')
      .selectAll()
      .where('user_id', '=', userId)
      .where('subject', '=', subject)
      .where('description', '=', d)
      .executeTakeFirst();
    if (ex) await this.db.updateTable('misconceptions').set({ count: ex.count + 1, last_seen: now() }).where('id', '=', ex.id).execute();
    else
      await this.db
        .insertInto('misconceptions')
        .values({ id: uid(), user_id: userId, subject, concept, description: d, count: 1, last_seen: now() })
        .execute();
  }

  private async loadQuestion(userId: string, sessionId: string, questionId: string) {
    const q = await this.db
      .selectFrom('questions')
      .selectAll()
      .where('id', '=', questionId)
      .where('user_id', '=', userId)
      .where('session_id', '=', sessionId)
      .executeTakeFirst();
    if (!q) throw new HttpError(404, 'not_found', 'Question not found.');
    return q;
  }

  async answer(
    userId: string,
    sessionId: string,
    input: { questionId: string; answer: string; confidence?: number | null; timeMs?: number | null },
  ): Promise<TurnResult> {
    const { session, enrollment, user, state } = await this.load(userId, sessionId);
    const q = await this.loadQuestion(userId, sessionId, input.questionId);
    if (q.status !== 'open') throw new HttpError(409, 'closed', 'This question is already closed.');
    const answerText = input.answer.slice(0, MAX_INPUT);
    const options = parseJson<string[] | null>(q.options_json, null);
    const display = q.type === 'mcq' && options && /^\d+$/.test(answerText) ? `${String.fromCharCode(65 + Number(answerText))}) ${options[Number(answerText)] ?? ''}` : answerText;
    const stored = parseJson<StoredAnswer>(q.answer_json, { correct_option: null, answer: '', accepted_answers: [], numeric_value: null, tolerance: null });
    const priorAttempts = await this.db.selectFrom('attempts').select(({ fn }) => fn.countAll<number>().as('n')).where('question_id', '=', q.id).executeTakeFirst();
    const attemptNumber = Number(priorAttempts?.n ?? 0) + 1;
    const rule: RuleResult | null = ruleGrade(q.type, stored, answerText);
    const diag = state.diagnostic.active;

    const qForPrompt = {
      prompt: q.prompt,
      type: q.type,
      answer: q.type === 'mcq' && options && stored.correct_option !== null ? `${stored.correct_option}) ${options[stored.correct_option]}` : stored.answer,
      solution: q.solution,
      options,
    };
    const input2: ActionInput = diag
      ? { action: 'answer_feedback', learnerText: display, question: qForPrompt, ruleResult: rule, attemptNumber: 3 }
      : { action: 'answer_feedback', learnerText: display, question: qForPrompt, ruleResult: rule, attemptNumber };
    const lastDiag = diag && state.diagnostic.index + 1 >= DIAGNOSTIC_QUESTIONS;
    let instructionOverride: string | null = null;
    if (diag) {
      instructionOverride = lastDiag
        ? 'This was the last diagnostic question. Grade it in "evaluation", thank the learner in one sentence, and do NOT ask a new question. Phase: "diagnose".'
        : `This was diagnostic question ${state.diagnostic.index + 1} of 3. Grade it in "evaluation" (one neutral sentence of feedback), then ask diagnostic question ${state.diagnostic.index + 2} of 3 in "question" (a little harder). Phase: "diagnose".`;
    }

    let turn: TutorTurn | null = null;
    let sources: SourceRef[] = [];
    let providerError: TurnResult['providerError'];
    try {
      const r = await this.callTutor(
        user,
        enrollment,
        session,
        state,
        instructionOverride ? { ...input2, extra: instructionOverride } : input2,
        {
          action: diag ? 'diagnose_answer' : 'answer_feedback',
          diagnosticIndex: state.diagnostic.index + 1,
          learnerText: answerText,
          question: { prompt: q.prompt, answer: stored.answer, solution: q.solution },
          ruleVerdict: rule ? { verdict: rule.verdict, detail: rule.detail } : null,
          attemptNumber: diag ? 3 : attemptNumber,
        },
      );
      turn = r.turn;
      sources = r.sources;
    } catch (err) {
      if (!(err instanceof ProviderError)) throw err;
      // Without a rule-based check we cannot grade: keep the question open for retry.
      if (!rule) return { session: await this.view(userId, sessionId), providerError: providerErrorBody(err) };
      providerError = providerErrorBody(err);
    }
    await this.addLearnerMessage(session, userId, display, q.id);

    const verdict: Verdict = rule && rule.verdict !== 'ambiguous' ? rule.verdict : (turn?.evaluation?.verdict ?? 'incorrect');
    const score = rule && rule.verdict !== 'ambiguous' ? rule.score : (turn?.evaluation?.score ?? 0);
    // The offline demo provider is not an AI model, so only claim AI checking for real providers.
    const aiChecked = Boolean(turn?.evaluation) && session.provider !== 'mock';
    const checkedBy: Evaluation['checkedBy'] =
      rule && rule.verdict !== 'ambiguous' ? (aiChecked ? 'rule+ai' : 'rule') : session.provider === 'mock' ? 'rule' : 'ai';
    const feedback = turn?.evaluation?.feedback || rule?.detail || '';
    const misconception = verdict === 'incorrect' ? (turn?.evaluation?.misconception ?? null) : null;
    const evaluation: Evaluation = { verdict, score, feedback, misconception, checkedBy };

    await this.db
      .insertInto('attempts')
      .values({
        id: uid(),
        question_id: q.id,
        user_id: userId,
        answer: answerText,
        verdict,
        score,
        hints_used: q.hints_shown,
        time_ms: input.timeMs ?? null,
        confidence: input.confidence ?? null,
        feedback,
        misconception,
        checked_by: checkedBy,
        created_at: now(),
      })
      .execute();

    const closes = diag || verdict === 'correct' || verdict === 'ambiguous' || attemptNumber >= 3 || Boolean(turn?.question);
    if (closes) await this.db.updateTable('questions').set({ status: 'answered' }).where('id', '=', q.id).execute();
    if (closes && state.openQuestionId === q.id) state.openQuestionId = null;

    await this.recordMastery(userId, enrollment, q, verdict, score, q.hints_shown);
    if (misconception) await this.recordMisconception(userId, enrollment.subject, q.concept, misconception);

    // Attach the evaluation to the tutor's reply (or a fallback message).
    const reply: TutorTurn =
      turn ??
      TutorTurn.parse({
        message: `${verdict === 'correct' ? '✅' : '❌'} ${rule?.detail ?? ''}\n\n_(Detailed feedback is unavailable because the AI provider could not be reached.)_`,
        phase: 'feedback',
      });

    if (diag) {
      state.diagnostic.scores.push(score);
      state.diagnostic.index += 1;
      await this.persistTurn(user, enrollment, session, state, lastDiag ? { ...reply, question: null } : reply, sources, evaluation);
      if (lastDiag) {
        state.diagnostic.active = false;
        const result = diagnosticLevel(enrollment.level as Level, state.diagnostic.scores);
        await this.db.updateTable('enrollments').set({ level: result.level, diagnostic_done: 1 }).where('id', '=', enrollment.id).execute();
        state.workingDifficulty = START_DIFFICULTY[result.level];
        await this.notice(enrollment, session, state, { kind: 'level_suggestion', reason: result.reason, suggestedLevel: result.level }, enrollment.level, result.level);
        await this.addSystemMessage(session, userId, result.reason, { kind: 'diagnostic_result', level: result.level });
        await this.saveState(session, state, { level: result.level });
        if (providerError) return { session: await this.view(userId, sessionId), providerError };
        return this.runAction(userId, sessionId, { action: 'start' });
      }
      await this.saveState(session, state);
      if (!reply.question && !providerError) {
        // The model forgot to ask the next diagnostic question: ask for it explicitly.
        return this.runAction(userId, sessionId, { action: 'diagnose', diagnosticIndex: state.diagnostic.index }, { diagnosticIndex: state.diagnostic.index });
      }
      return { session: await this.view(userId, sessionId), providerError };
    }

    // Adaptive difficulty with an explainable reason.
    state.recent = [...state.recent, { verdict, hintsUsed: q.hints_shown }].slice(-6);
    const adapt = adaptDifficulty(state.workingDifficulty, state.recent, session.level as Level);
    if (adapt.notice) {
      await this.notice(enrollment, session, state, adapt.notice, String(state.workingDifficulty), adapt.notice.suggestedLevel ?? String(adapt.difficulty));
      state.workingDifficulty = adapt.difficulty;
      if (adapt.resetWindow) state.recent = [];
    }
    await this.persistTurn(user, enrollment, session, state, reply, sources, evaluation);
    await this.saveState(session, state);
    return { session: await this.view(userId, sessionId), providerError };
  }

  async hint(userId: string, sessionId: string, questionId: string): Promise<TurnResult> {
    const { session, state } = await this.load(userId, sessionId);
    if (session.mode === 'exam') throw new HttpError(403, 'exam', 'Hints are not available in exam mode.');
    const q = await this.loadQuestion(userId, sessionId, questionId);
    if (q.status !== 'open') throw new HttpError(409, 'closed', 'This question is already closed.');
    const hints = parseJson<string[]>(q.hints_json, []);
    if (q.hints_shown >= hints.length) {
      await this.addSystemMessage(session, userId, 'No more hints for this question. Try your best answer, or ask to see the solution.', { kind: 'hint' });
    } else {
      await this.db.updateTable('questions').set({ hints_shown: q.hints_shown + 1 }).where('id', '=', q.id).execute();
    }
    await this.saveState(session, state);
    return { session: await this.view(userId, sessionId) };
  }

  async reveal(userId: string, sessionId: string, questionId: string): Promise<TurnResult> {
    const { session, enrollment, state } = await this.load(userId, sessionId);
    if (session.mode === 'exam') throw new HttpError(403, 'exam', 'Solutions are shown after the exam.');
    const q = await this.loadQuestion(userId, sessionId, questionId);
    if (q.status === 'revealed') return { session: await this.view(userId, sessionId) };
    const attempts = await this.db.selectFrom('attempts').select('verdict').where('question_id', '=', q.id).execute();
    const solvedAlready = attempts.some((a) => a.verdict === 'correct');
    await this.db.updateTable('questions').set({ status: 'revealed' }).where('id', '=', q.id).execute();
    if (state.openQuestionId === q.id) state.openQuestionId = null;
    if (!solvedAlready && !state.diagnostic.active) {
      await this.db
        .insertInto('attempts')
        .values({
          id: uid(),
          question_id: q.id,
          user_id: userId,
          answer: '',
          verdict: 'incorrect',
          score: 0,
          hints_used: q.hints_shown,
          time_ms: null,
          confidence: null,
          feedback: 'Solution revealed before a correct answer.',
          misconception: null,
          checked_by: 'rule',
          created_at: now(),
        })
        .execute();
      await this.recordMastery(userId, enrollment, q, 'incorrect', 0, q.hints_shown);
      state.recent = [...state.recent, { verdict: 'incorrect' as Verdict, hintsUsed: q.hints_shown, revealed: true }].slice(-6);
      const adapt = adaptDifficulty(state.workingDifficulty, state.recent, session.level as Level);
      if (adapt.notice) {
        await this.notice(enrollment, session, state, adapt.notice, String(state.workingDifficulty), String(adapt.difficulty));
        state.workingDifficulty = adapt.difficulty;
        if (adapt.resetWindow) state.recent = [];
      }
    }
    await this.saveState(session, state);
    return { session: await this.view(userId, sessionId) };
  }

  async setLevel(userId: string, sessionId: string, level: Level): Promise<TurnResult> {
    const { session, enrollment, state } = await this.load(userId, sessionId);
    if (!LEVELS.includes(level)) throw new HttpError(400, 'bad_level', 'Unknown level');
    await this.db.updateTable('enrollments').set({ level }).where('id', '=', enrollment.id).execute();
    state.workingDifficulty = START_DIFFICULTY[level];
    state.recent = [];
    await this.notice(enrollment, session, state, { kind: 'level_suggestion', reason: `You changed the level to ${level}.`, suggestedLevel: level }, session.level, level);
    await this.saveState(session, state, { level });
    return { session: await this.view(userId, sessionId) };
  }

  async switchProvider(userId: string, sessionId: string, provider: ProviderId, model?: string | null): Promise<TurnResult> {
    const { session, state } = await this.load(userId, sessionId);
    await this.providers.assertUsable(provider);
    const r = await this.providers.resolve({ provider, model });
    await this.saveState(session, state, { provider: r.provider, model: r.model });
    return { session: await this.view(userId, sessionId) };
  }

  async end(userId: string, sessionId: string) {
    const { session, state } = await this.load(userId, sessionId);
    await this.saveState(session, state, { ended_at: now() });
  }

  // ---------------------------------------------------------------- views

  async view(userId: string, sessionId: string): Promise<SessionView> {
    const s = await this.db.selectFrom('tutor_sessions').selectAll().where('id', '=', sessionId).where('user_id', '=', userId).executeTakeFirst();
    if (!s) throw new HttpError(404, 'not_found', 'Session not found.');
    const e = await this.db.selectFrom('enrollments').selectAll().where('id', '=', s.enrollment_id).executeTakeFirstOrThrow();
    const state = parseJson<SessionState>(s.state_json, null as unknown as SessionState);
    const msgs = await this.db.selectFrom('messages').selectAll().where('session_id', '=', s.id).orderBy('created_at').execute();
    const qids = msgs.map((m) => m.question_id).filter(Boolean) as string[];
    const qs = qids.length ? await this.db.selectFrom('questions').selectAll().where('id', 'in', qids).execute() : [];
    const qmap = new Map(qs.map((q) => [q.id, q]));
    const messages: ChatMessage[] = msgs.map((m) => {
      const meta = parseJson<{ evaluation?: Evaluation | null; sources?: SourceRef[] }>(m.meta_json, {});
      const q = m.question_id && m.role === 'tutor' ? qmap.get(m.question_id) : undefined;
      return {
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: m.created_at,
        question: q ? publicQuestion(q) : null,
        evaluation: meta.evaluation ?? null,
        sources: meta.sources ?? [],
      };
    });
    return {
      id: s.id,
      enrollmentId: e.id,
      subject: e.subject,
      topic: e.topic,
      mode: s.mode as Mode,
      level: s.level as Level,
      phase: s.phase as SessionView['phase'],
      provider: s.provider as ProviderId,
      model: s.model,
      plan: state.plan.map((name, i) => ({ name, status: i < state.conceptIndex ? 'done' : i === state.conceptIndex ? 'current' : 'pending' })),
      currentConcept: state.plan[state.conceptIndex] ?? null,
      workingDifficulty: state.workingDifficulty,
      messages,
      notices: state.notices,
      startedAt: s.started_at,
      endedAt: s.ended_at,
    };
  }
}

/** Never includes the answer key; the solution only once revealed/answered. */
export function publicQuestion(q: QuestionRow, opts: { revealSolution?: boolean } = {}): PublicQuestion {
  const hints = parseJson<string[]>(q.hints_json, []);
  const showSolution = opts.revealSolution ?? (q.status === 'revealed' || q.status === 'answered');
  return {
    id: q.id,
    type: q.type as PublicQuestion['type'],
    prompt: q.prompt,
    options: parseJson<string[] | null>(q.options_json, null),
    difficulty: q.difficulty,
    concept: q.concept,
    hintsAvailable: hints.length,
    hintsShown: hints.slice(0, q.hints_shown),
    solution: showSolution ? q.solution : null,
    status: q.status,
  };
}

function providerErrorBody(e: ProviderError) {
  return { code: `provider_${e.kind}`, message: describeProviderError(e), retryable: e.retryable };
}

function mergeRoles(msgs: ProviderMessage[]): ProviderMessage[] {
  const out: ProviderMessage[] = [];
  for (const m of msgs) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += `\n\n${m.content}`;
    else out.push({ ...m });
  }
  if (out[0]?.role === 'assistant') out.unshift({ role: 'user', content: '(Session started.)' });
  return out;
}

/** Converts ```plot blocks into pre-sampled data the client can draw safely. */
export function renderVisuals(markdown: string): string {
  return markdown.replace(/```plot\s*([\s\S]*?)```/g, (whole, body: string) => {
    try {
      const spec = JSON.parse(body) as { expr: string; xmin?: number; xmax?: number; title?: string };
      const pts = sampleFunction(String(spec.expr), Number(spec.xmin ?? -5), Number(spec.xmax ?? 5));
      if (!pts) return whole;
      return '```plotdata\n' + JSON.stringify({ title: spec.title ?? `y = ${spec.expr}`, points: pts }) + '\n```';
    } catch {
      return whole;
    }
  });
}
