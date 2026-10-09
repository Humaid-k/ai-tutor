import { z } from 'zod';
import { PHASES } from '../../../shared/src/types.js';

// The structured reply every AI provider is asked to produce. Validation is
// deliberately lenient (coercion + defaults) because models differ in how
// strictly they follow formats; anything essential is re-checked server-side.

const nullableString = z
  .string()
  .nullish()
  .catch(null)
  .transform((v) => (typeof v === 'string' && v.trim() ? v : null));

export const QuestionSpec = z.object({
  type: z.enum(['mcq', 'short', 'numeric', 'expression', 'code']).catch('short'),
  prompt: z.string().min(1),
  options: z.array(z.coerce.string()).nullish().transform((v) => v ?? null),
  correct_option: z.coerce.number().int().nullish().transform((v) => (v === undefined ? null : v)),
  answer: z.coerce.string().default(''),
  accepted_answers: z.array(z.coerce.string()).nullish().transform((v) => v ?? []),
  numeric_value: z.coerce.number().nullish().transform((v) => (v === undefined || Number.isNaN(v) ? null : v)),
  tolerance: z.coerce.number().nullish().transform((v) => (v === undefined ? null : v)),
  check_expression: nullableString,
  hints: z.array(z.coerce.string()).nullish().transform((v) => v ?? []),
  solution: z.coerce.string().default(''),
  difficulty: z.coerce.number().catch(3).transform((v) => Math.min(5, Math.max(1, Math.round(v)))),
  concept: nullableString,
});
export type QuestionSpec = z.infer<typeof QuestionSpec>;

export const EvaluationSpec = z.object({
  verdict: z.enum(['correct', 'partial', 'incorrect', 'careless', 'ambiguous']).catch('incorrect'),
  score: z.coerce.number().catch(0).transform((v) => Math.min(1, Math.max(0, v))),
  feedback: z.coerce.string().default(''),
  misconception: nullableString,
});

export const TutorTurn = z.object({
  message: z.coerce.string().default(''),
  phase: z.enum(PHASES).catch('explain'),
  plan: z.array(z.coerce.string()).nullish().transform((v) => v ?? null),
  concept: nullableString,
  question: QuestionSpec.nullish().catch(null).transform((v) => v ?? null),
  evaluation: EvaluationSpec.nullish().catch(null).transform((v) => v ?? null),
  flashcards: z
    .array(z.object({ front: z.coerce.string(), back: z.coerce.string() }))
    .nullish()
    .catch(null)
    .transform((v) => v ?? null),
});
export type TutorTurn = z.infer<typeof TutorTurn>;

export const ExamSpec = z.object({ questions: z.array(QuestionSpec).min(1) });
export const GradeBatchSpec = z.object({
  results: z.array(
    z.object({
      id: z.coerce.string(),
      verdict: z.enum(['correct', 'partial', 'incorrect', 'careless', 'ambiguous']).catch('incorrect'),
      score: z.coerce.number().catch(0),
      feedback: z.coerce.string().default(''),
      misconception: nullableString,
    }),
  ),
});

// JSON Schema mirror used when STRUCTURED_OUTPUTS=true. Every property is
// required and nullable where optional, which suits strict schema modes.
const nstr = { type: ['string', 'null'] };
const questionSchema = {
  type: ['object', 'null'],
  additionalProperties: false,
  required: [
    'type', 'prompt', 'options', 'correct_option', 'answer', 'accepted_answers', 'numeric_value',
    'tolerance', 'check_expression', 'hints', 'solution', 'difficulty', 'concept',
  ],
  properties: {
    type: { type: 'string', enum: ['mcq', 'short', 'numeric', 'expression', 'code'] },
    prompt: { type: 'string' },
    options: { type: ['array', 'null'], items: { type: 'string' } },
    correct_option: { type: ['integer', 'null'] },
    answer: { type: 'string' },
    accepted_answers: { type: 'array', items: { type: 'string' } },
    numeric_value: { type: ['number', 'null'] },
    tolerance: { type: ['number', 'null'] },
    check_expression: nstr,
    hints: { type: 'array', items: { type: 'string' } },
    solution: { type: 'string' },
    difficulty: { type: 'integer' },
    concept: nstr,
  },
};

export const tutorTurnJsonSchema: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['message', 'phase', 'plan', 'concept', 'question', 'evaluation', 'flashcards'],
  properties: {
    message: { type: 'string' },
    phase: { type: 'string', enum: [...PHASES] },
    plan: { type: ['array', 'null'], items: { type: 'string' } },
    concept: nstr,
    question: questionSchema,
    evaluation: {
      type: ['object', 'null'],
      additionalProperties: false,
      required: ['verdict', 'score', 'feedback', 'misconception'],
      properties: {
        verdict: { type: 'string', enum: ['correct', 'partial', 'incorrect', 'careless', 'ambiguous'] },
        score: { type: 'number' },
        feedback: { type: 'string' },
        misconception: nstr,
      },
    },
    flashcards: {
      type: ['array', 'null'],
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['front', 'back'],
        properties: { front: { type: 'string' }, back: { type: 'string' } },
      },
    },
  },
};

export const examJsonSchema: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['questions'],
  properties: { questions: { type: 'array', items: { ...questionSchema, type: 'object' } } },
};

export const gradeJsonSchema: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['results'],
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'verdict', 'score', 'feedback', 'misconception'],
        properties: {
          id: { type: 'string' },
          verdict: { type: 'string', enum: ['correct', 'partial', 'incorrect', 'careless', 'ambiguous'] },
          score: { type: 'number' },
          feedback: { type: 'string' },
          misconception: nstr,
        },
      },
    },
  },
};

/** Extracts the first top-level JSON object from model text (tolerates code
 * fences and leading prose). Returns null when nothing parseable is found. */
export function extractJson(text: string): unknown | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [text.trim(), fenced?.[1]?.trim()].filter(Boolean) as string[];
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {
      /* fall through */
    }
  }
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}
