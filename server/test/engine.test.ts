import { describe, expect, it } from 'vitest';
import {
  adaptDifficulty,
  band,
  canAdvance,
  diagnosticLevel,
  retention,
  sm2,
  updateMastery,
  type MasteryState,
} from '../src/engine/adaptive.js';
import {
  evalNumber,
  gradeExpression,
  gradeNumeric,
  normaliseMathInput,
  ruleGrade,
  sampleFunction,
  verifyAnswerKey,
} from '../src/engine/grading.js';
import { extractJson, QuestionSpec, TutorTurn } from '../src/engine/protocol.js';
import { buildSystemPrompt } from '../src/engine/prompts.js';
import { renderVisuals } from '../src/engine/tutor.js';
import { SAMPLE_LESSONS } from '../src/content/sampleLessons.js';
import { chunkText, rankChunks } from '../src/documents/documents.js';

const fresh: MasteryState = { estimate: 0.2, attempts: 0, correct: 0, partial: 0, hintsUsed: 0, streak: 0 };

describe('grading', () => {
  it('reads numbers in common learner notations', () => {
    expect(evalNumber('3/4')).toBeCloseTo(0.75);
    expect(evalNumber('x = 12')).toBe(12);
    expect(evalNumber('٣٥')).toBe(35); // Arabic-Indic digits
    expect(evalNumber('2,5')).toBe(2.5); // decimal comma
    expect(evalNumber('75%')).toBeCloseTo(0.75);
    expect(evalNumber('12 m/s')).toBe(12);
    expect(evalNumber('9000 N')).toBe(9000);
    expect(evalNumber('2 pi')).toBeCloseTo(2 * Math.PI);
    expect(evalNumber('\\frac{1}{2}')).toBe(0.5);
  });

  it('refuses unsafe or non-numeric input', () => {
    expect(evalNumber('import({a:1})')).toBeNull();
    expect(evalNumber('createUnit("x")')).toBeNull();
    expect(evalNumber('a.b')).toBeNull();
    expect(evalNumber('100000!')).toBeNull();
    expect(evalNumber('x + 1')).toBeNull();
    expect(evalNumber('1'.repeat(500))).toBeNull();
  });

  it('distinguishes correct, rounding, careless and incorrect numeric answers', () => {
    expect(gradeNumeric('0.75', 0.75, null).verdict).toBe('correct');
    expect(gradeNumeric('3.33', 10 / 3, null).verdict).toBe('partial');
    expect(gradeNumeric('-12', 12, null).verdict).toBe('careless');
    expect(gradeNumeric('120', 12, null).verdict).toBe('careless');
    expect(gradeNumeric('13', 12, null).verdict).toBe('incorrect');
    expect(gradeNumeric('12.4', 12, 0.5).verdict).toBe('correct');
  });

  it('never reveals the expected value in feedback for a wrong answer', () => {
    const r = gradeNumeric('13', 4217, null);
    expect(r.verdict).toBe('incorrect');
    expect(r.detail).not.toContain('4217');
    expect(gradeNumeric('4217', 4217, null).detail).not.toContain('4217');
  });

  it('accepts algebraically equivalent expressions', () => {
    expect(gradeExpression('3 + 2x', '2*x+3').verdict).toBe('correct');
    expect(gradeExpression('(x+1)^2', 'x^2+2x+1').verdict).toBe('correct');
    expect(gradeExpression('n+1', 'n+1').verdict).toBe('correct');
    expect(gradeExpression('x^2+1', 'x^2+2x+1').verdict).toBe('incorrect');
  });

  it('grades MCQ by index and short answers by accepted forms only', () => {
    const key = { correct_option: 2, answer: 'Paris', accepted_answers: ['paris, france'], numeric_value: null, tolerance: null };
    expect(ruleGrade('mcq', key, '2')?.verdict).toBe('correct');
    expect(ruleGrade('mcq', key, '1')?.verdict).toBe('incorrect');
    expect(ruleGrade('short', key, '  paris ')?.verdict).toBe('correct');
    expect(ruleGrade('short', key, 'The capital is Paris')).toBeNull(); // needs judgement -> AI
    expect(ruleGrade('short', key, '')?.verdict).toBe('incorrect');
  });

  it('corrects AI answer keys with the calculator and downgrades broken questions', () => {
    const base = QuestionSpec.parse({ type: 'numeric', prompt: 'p', answer: '40', numeric_value: 40, check_expression: '6*7', solution: 's' });
    const v = verifyAnswerKey(base);
    expect(v.question.numeric_value).toBe(42);
    expect(v.warnings[0]).toMatch(/corrected/);

    const mcq = QuestionSpec.parse({ type: 'mcq', prompt: 'p', options: ['a', 'b'], correct_option: 7, answer: 'b', solution: 's' });
    expect(verifyAnswerKey(mcq).question.correct_option).toBe(1);

    const bad = QuestionSpec.parse({ type: 'mcq', prompt: 'p', options: ['a', 'b'], correct_option: 9, answer: 'zzz', solution: 's' });
    expect(verifyAnswerKey(bad).question.type).toBe('short');
  });

  it('normalises unicode math symbols', () => {
    expect(normaliseMathInput('3 × 4 − 2 ÷ 1')).toBe('3 * 4 - 2 / 1');
  });

  it('samples plot functions and renders plot blocks to data', () => {
    expect(sampleFunction('x^2', -1, 1, 2)).toEqual([
      { x: -1, y: 1 },
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ]);
    const md = renderVisuals('See:\n```plot\n{"expr":"2*x","xmin":0,"xmax":1}\n```');
    expect(md).toContain('```plotdata');
    expect(renderVisuals('```plot\nnot json\n```')).toContain('```plot\n');
  });
});

describe('adaptive model', () => {
  it('raises mastery after correct answers and lowers it after wrong ones', () => {
    const up = updateMastery(fresh, { verdict: 'correct', score: 1, hintsUsed: 0, questionType: 'short' });
    const down = updateMastery(fresh, { verdict: 'incorrect', score: 0, hintsUsed: 0, questionType: 'short' });
    expect(up.estimate).toBeGreaterThan(fresh.estimate);
    expect(down.estimate).toBeLessThan(fresh.estimate);
    expect(up.streak).toBe(1);
  });

  it('gives less credit for hint-assisted and guessable answers', () => {
    const noHint = updateMastery(fresh, { verdict: 'correct', score: 1, hintsUsed: 0, questionType: 'short' });
    const hinted = updateMastery(fresh, { verdict: 'correct', score: 1, hintsUsed: 2, questionType: 'short' });
    const mcq = updateMastery(fresh, { verdict: 'correct', score: 1, hintsUsed: 0, questionType: 'mcq', optionCount: 2 });
    expect(hinted.estimate).toBeLessThan(noHint.estimate);
    expect(mcq.estimate).toBeLessThan(noHint.estimate);
  });

  it('ignores ambiguous questions as evidence', () => {
    expect(updateMastery(fresh, { verdict: 'ambiguous', score: 0, hintsUsed: 0, questionType: 'short' })).toEqual(fresh);
  });

  it('maps estimates to bands and requires evidence for "strong"', () => {
    expect(band({ estimate: 0.9, attempts: 0 })).toBe('not_started');
    expect(band({ estimate: 0.9, attempts: 1 })).toBe('secure');
    expect(band({ estimate: 0.9, attempts: 5 })).toBe('strong');
    expect(band({ estimate: 0.3, attempts: 5 })).toBe('emerging');
  });

  it('blocks advancing until a concept is practised and secure', () => {
    expect(canAdvance(undefined).ok).toBe(false);
    expect(canAdvance({ ...fresh, attempts: 2, estimate: 0.3 }).ok).toBe(false);
    expect(canAdvance({ ...fresh, attempts: 2, estimate: 0.7 }).ok).toBe(true);
  });

  it('adjusts difficulty with explainable reasons', () => {
    const ok = { verdict: 'correct' as const, hintsUsed: 0 };
    const bad = { verdict: 'incorrect' as const, hintsUsed: 0 };
    const up = adaptDifficulty(2, [ok, ok, ok], 'beginner');
    expect(up.difficulty).toBe(3);
    expect(up.notice?.reason).toMatch(/3 questions correctly/);
    expect(adaptDifficulty(2, [ok, ok, { ...ok, hintsUsed: 1 }], 'beginner').difficulty).toBe(2);
    expect(adaptDifficulty(3, [bad, bad], 'beginner').difficulty).toBe(2);
    const sugg = adaptDifficulty(5, [ok, ok, ok], 'beginner');
    expect(sugg.notice?.kind).toBe('level_suggestion');
    expect(sugg.notice?.suggestedLevel).toBe('intermediate');
    expect(adaptDifficulty(1, [bad, bad], 'beginner').notice?.suggestedLevel).toBe('foundation');
    expect(adaptDifficulty(3, [ok, bad], 'beginner').notice).toBeNull();
  });

  it('sets the starting level from the diagnostic, not from age', () => {
    expect(diagnosticLevel('beginner', [1, 1, 1]).level).toBe('intermediate');
    expect(diagnosticLevel('beginner', [1, 1, 0]).level).toBe('beginner');
    expect(diagnosticLevel('beginner', [0, 0.5, 0]).level).toBe('foundation');
    expect(diagnosticLevel('expert', [1, 1, 1]).level).toBe('expert');
  });

  it('schedules spaced repetition with SM-2', () => {
    let c = { ease: 2.5, intervalDays: 0, repetitions: 0 };
    c = sm2(c, 4);
    expect(c.intervalDays).toBe(1);
    c = sm2(c, 4);
    expect(c.intervalDays).toBe(3);
    c = sm2(c, 5);
    expect(c.intervalDays).toBeGreaterThanOrEqual(7);
    const forgot = sm2(c, 1);
    expect(forgot.repetitions).toBe(0);
    expect(forgot.intervalDays).toBeLessThan(0.01);
    expect(forgot.ease).toBeGreaterThanOrEqual(1.3);
  });

  it('models forgetting over time', () => {
    const t0 = Date.parse('2026-01-01T00:00:00Z');
    expect(retention(0.8, '2026-01-01T00:00:00Z', 3, t0)).toBeCloseTo(0.8);
    expect(retention(0.8, '2026-01-01T00:00:00Z', 3, t0 + 30 * 86_400_000)).toBeLessThan(0.3);
  });
});

describe('model output protocol', () => {
  it('extracts JSON from fences and surrounding prose', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! Here it is: {"message":"hi {x}","phase":"explain"} hope this helps')).toEqual({ message: 'hi {x}', phase: 'explain' });
    expect(extractJson('no json here')).toBeNull();
  });

  it('parses imperfect model replies leniently', () => {
    const t = TutorTurn.parse({
      message: 'Hello',
      phase: 'weird-phase',
      question: { type: 'numeric', prompt: 'What is 2+2?', numeric_value: '4', hints: ['add'], difficulty: '9' },
    });
    expect(t.phase).toBe('explain');
    expect(t.question?.numeric_value).toBe(4);
    expect(t.question?.difficulty).toBe(5);
    expect(t.evaluation).toBeNull();
    // A broken question does not break the whole turn.
    expect(TutorTurn.parse({ message: 'x', phase: 'practice', question: { foo: 1 } }).question).toBeNull();
  });
});

describe('prompts', () => {
  const ctx = {
    learnerName: null,
    ageGroup: 'under13' as const,
    teachingLanguage: 'Arabic',
    teachingStyle: 'visual' as const,
    sessionMinutes: 20,
    subject: 'mathematics',
    topic: 'fractions',
    goals: null,
    level: 'foundation' as const,
    mode: 'socratic' as const,
    workingDifficulty: 1,
    plan: [],
    currentConcept: null,
    masterySummary: '',
    misconceptions: [],
    sources: [{ label: 'S1', filename: 'notes.pdf', text: 'Fractions are parts of a whole.' }],
  };
  it('includes safety, language, mode and source rules', () => {
    const p = buildSystemPrompt(ctx);
    expect(p).toMatch(/child \(under 13\)/);
    expect(p).toMatch(/Teach in: Arabic/);
    expect(p).toMatch(/SOCRATIC MODE/);
    expect(p).toMatch(/\[S1\]/);
    expect(p).toMatch(/Never invent citations/);
  });
  it('adds a professional-guidance note for high-stakes topics', () => {
    expect(buildSystemPrompt({ ...ctx, subject: 'medicine', topic: 'drug dosage' })).toMatch(/qualified professional/);
    expect(buildSystemPrompt(ctx)).not.toMatch(/qualified professional/);
  });
});

describe('sample lessons', () => {
  it('have verified answer keys', () => {
    for (const lesson of SAMPLE_LESSONS) {
      expect(lesson.concepts.length).toBeGreaterThanOrEqual(2);
      for (const c of lesson.concepts) {
        for (const q of c.questions) {
          const { question, warnings } = verifyAnswerKey(q);
          expect(warnings, `${lesson.key} / ${q.prompt}`).toEqual([]);
          if (q.type === 'mcq') expect(q.options![q.correct_option!]).toBe(q.answer);
          if (q.type === 'numeric') expect(ruleGrade('numeric', question, String(q.numeric_value))?.verdict).toBe('correct');
          if (q.type === 'expression') expect(ruleGrade('expression', question, q.answer)?.verdict).toBe('correct');
        }
      }
    }
  });

  it('cover at least three proficiency levels', () => {
    expect(new Set(SAMPLE_LESSONS.map((l) => l.level)).size).toBeGreaterThanOrEqual(3);
  });
});

describe('document retrieval', () => {
  it('chunks text and ranks relevant chunks first', () => {
    const text = Array.from({ length: 30 }, (_, i) => `Paragraph ${i} about photosynthesis and chlorophyll in leaves.`).join('\n\n') + '\n\nNewton second law force mass acceleration.';
    const chunks = chunkText(text, 300, 50).map((t) => ({ text: t }));
    expect(chunks.length).toBeGreaterThan(3);
    const top = rankChunks(chunks, 'force and acceleration', 1);
    expect(top[0].text).toMatch(/Newton/);
    expect(rankChunks(chunks, 'the and of', 3)).toEqual([]);
  });
});
