import type { ExamReport, ExamView, Level, ProviderId, Verdict } from '../../../shared/src/types.js';
import type { Database } from '../db/index.js';
import { HttpError, now, parseJson, uid } from '../lib/util.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { ProviderError } from '../providers/types.js';
import { ruleGrade, verifyAnswerKey, type StoredAnswer } from './grading.js';
import { buildSystemPrompt, examPrompt, gradePrompt } from './prompts.js';
import { ExamSpec, examJsonSchema, extractJson, GradeBatchSpec, gradeJsonSchema } from './protocol.js';
import { publicQuestion, type TutorService } from './tutor.js';
import { START_DIFFICULTY } from './adaptive.js';

const GRACE_SEC = 30;

export class ExamService {
  constructor(
    private db: Database,
    private providers: ProviderRegistry,
    private tutor: TutorService,
  ) {}

  async create(
    userId: string,
    input: { enrollmentId: string; questionCount: number; durationMin: number; level?: Level; provider?: ProviderId | null; model?: string | null },
  ): Promise<ExamView> {
    const e = await this.db.selectFrom('enrollments').selectAll().where('id', '=', input.enrollmentId).where('user_id', '=', userId).executeTakeFirst();
    if (!e) throw new HttpError(404, 'not_found', 'Subject not found.');
    const user = await this.db.selectFrom('users').selectAll().where('id', '=', userId).executeTakeFirstOrThrow();
    const level = input.level ?? (e.level as Level);
    const { provider, model } = await this.providers.resolve({ provider: input.provider, model: input.model });
    const system = buildSystemPrompt({
      learnerName: null,
      ageGroup: user.age_group as never,
      teachingLanguage: user.teaching_language,
      teachingStyle: user.teaching_style as never,
      sessionMinutes: input.durationMin,
      subject: e.subject,
      topic: e.topic,
      goals: e.goals,
      level,
      mode: 'exam',
      workingDifficulty: START_DIFFICULTY[level],
      plan: [],
      currentConcept: null,
      masterySummary: '',
      misconceptions: [],
      sources: [],
    });
    const res = await this.providers.generate(provider, {
      model,
      system,
      messages: [{ role: 'user', content: examPrompt(input.questionCount, 'multiple choice, numeric and short answer') }],
      maxTokens: 8000,
      json: { schema: examJsonSchema },
      meta: { action: 'exam', examCount: input.questionCount, subject: e.subject, topic: e.topic, lang: user.teaching_language, level },
    });
    const parsed = ExamSpec.safeParse(extractJson(res.text));
    if (!parsed.success || !parsed.data.questions.length) {
      throw new ProviderError(provider, 'bad_output', 'The model did not return exam questions.');
    }
    const examId = uid();
    await this.db
      .insertInto('exams')
      .values({
        id: examId,
        user_id: userId,
        enrollment_id: e.id,
        subject: e.subject,
        topic: e.topic,
        level,
        duration_sec: Math.round(input.durationMin * 60),
        started_at: now(),
        submitted_at: null,
        report_json: null,
      })
      .execute();
    for (const q of parsed.data.questions.slice(0, input.questionCount)) {
      const { question } = verifyAnswerKey(q);
      await this.tutor.insertQuestion(userId, e, { sessionId: null, examId }, question, question.concept ?? e.topic);
    }
    return this.view(userId, examId);
  }

  async view(userId: string, examId: string): Promise<ExamView> {
    const ex = await this.db.selectFrom('exams').selectAll().where('id', '=', examId).where('user_id', '=', userId).executeTakeFirst();
    if (!ex) throw new HttpError(404, 'not_found', 'Exam not found.');
    const qs = await this.db.selectFrom('questions').selectAll().where('exam_id', '=', examId).orderBy('created_at').execute();
    const submitted = Boolean(ex.submitted_at);
    return {
      id: ex.id,
      subject: ex.subject,
      topic: ex.topic,
      level: ex.level as Level,
      durationSec: ex.duration_sec,
      startedAt: ex.started_at,
      submittedAt: ex.submitted_at,
      // No hints and no solutions until the exam is submitted.
      questions: qs.map((q) => ({ ...publicQuestion(q, { revealSolution: submitted }), hintsAvailable: 0, hintsShown: [] })),
      report: parseJson<ExamReport | null>(ex.report_json, null),
    };
  }

  async submit(userId: string, examId: string, answers: Record<string, string>): Promise<ExamView> {
    const ex = await this.db.selectFrom('exams').selectAll().where('id', '=', examId).where('user_id', '=', userId).executeTakeFirst();
    if (!ex) throw new HttpError(404, 'not_found', 'Exam not found.');
    if (ex.submitted_at) throw new HttpError(409, 'submitted', 'This exam was already submitted.');
    const e = await this.db.selectFrom('enrollments').selectAll().where('id', '=', ex.enrollment_id).executeTakeFirstOrThrow();
    const qs = await this.db.selectFrom('questions').selectAll().where('exam_id', '=', examId).orderBy('created_at').execute();
    const elapsed = (Date.now() - Date.parse(ex.started_at)) / 1000;
    const late = elapsed > ex.duration_sec + GRACE_SEC;

    type Result = { verdict: Verdict; score: number; feedback: string; misconception: string | null; by: string };
    const results = new Map<string, Result>();
    const needAi: { id: string; prompt: string; answer: string; learner: string }[] = [];
    for (const q of qs) {
      const learner = (answers[q.id] ?? '').slice(0, 4000);
      const stored = parseJson<StoredAnswer>(q.answer_json, { correct_option: null, answer: '', accepted_answers: [], numeric_value: null, tolerance: null });
      const rule = ruleGrade(q.type, stored, learner);
      if (rule && rule.verdict !== 'ambiguous') results.set(q.id, { verdict: rule.verdict, score: rule.score, feedback: rule.detail, misconception: null, by: 'rule' });
      else needAi.push({ id: q.id, prompt: q.prompt, answer: stored.answer, learner });
    }
    if (needAi.length) {
      const { provider, model } = await this.providers.resolve();
      try {
        const r = await this.providers.generate(provider, {
          model,
          system: 'You are a fair, careful examiner. Grade strictly against the reference but accept equivalent correct answers.',
          messages: [{ role: 'user', content: gradePrompt(needAi) }],
          maxTokens: 4000,
          json: { schema: gradeJsonSchema },
          meta: { action: 'grade_batch', gradeItems: needAi },
        });
        const parsed = GradeBatchSpec.safeParse(extractJson(r.text));
        if (parsed.success) {
          for (const g of parsed.data.results) {
            if (needAi.some((n) => n.id === g.id)) {
              results.set(g.id, { verdict: g.verdict, score: Math.min(1, Math.max(0, g.score)), feedback: g.feedback, misconception: g.misconception, by: 'ai' });
            }
          }
        }
      } catch (err) {
        if (!(err instanceof ProviderError)) throw err;
      }
      for (const n of needAi) {
        if (!results.has(n.id)) {
          results.set(n.id, { verdict: 'ambiguous', score: 0, feedback: 'Could not be graded automatically; please review with your teacher.', misconception: null, by: 'none' });
        }
      }
    }

    const perQuestion: ExamReport['perQuestion'] = [];
    const byConcept = new Map<string, { s: number; n: number }>();
    for (const q of qs) {
      const r = results.get(q.id)!;
      perQuestion.push({ questionId: q.id, verdict: r.verdict, score: r.score, feedback: r.feedback, solution: q.solution });
      await this.db
        .insertInto('attempts')
        .values({
          id: uid(),
          question_id: q.id,
          user_id: userId,
          answer: answers[q.id] ?? '',
          verdict: r.verdict,
          score: r.score,
          hints_used: 0,
          time_ms: null,
          confidence: null,
          feedback: r.feedback,
          misconception: r.misconception,
          checked_by: r.by,
          created_at: now(),
        })
        .execute();
      await this.db.updateTable('questions').set({ status: 'answered' }).where('id', '=', q.id).execute();
      await this.tutor.recordMastery(userId, e, q, r.verdict, r.score, 0);
      if (r.misconception) await this.tutor.recordMisconception(userId, e.subject, q.concept, r.misconception);
      const c = byConcept.get(q.concept) ?? { s: 0, n: 0 };
      byConcept.set(q.concept, { s: c.s + r.score, n: c.n + 1 });
    }
    const score = perQuestion.reduce((a, p) => a + p.score, 0);
    const report: ExamReport = {
      score: Math.round(score * 100) / 100,
      maxScore: qs.length,
      percent: qs.length ? Math.round((score / qs.length) * 100) : 0,
      timeTakenSec: Math.round(elapsed),
      perQuestion,
      strengths: [...byConcept].filter(([, v]) => v.s / v.n >= 0.75).map(([k]) => k),
      weaknesses: [...byConcept].filter(([, v]) => v.s / v.n < 0.5).map(([k]) => k),
    };
    if (late) report.weaknesses.push('(Submitted after the time limit)');
    await this.db.updateTable('exams').set({ submitted_at: now(), report_json: JSON.stringify(report) }).where('id', '=', examId).execute();
    return this.view(userId, examId);
  }
}
