import { create, all } from 'mathjs';
import type { Verdict } from '../../../shared/src/types.js';
import type { QuestionSpec } from './protocol.js';

// A restricted mathjs instance: no import/createUnit/evaluate-in-scope abuse.
const math = create(all, {});
const limitedParse = math.parse.bind(math);
math.import(
  {
    import: () => {
      throw new Error('disabled');
    },
    createUnit: () => {
      throw new Error('disabled');
    },
    evaluate: () => {
      throw new Error('disabled');
    },
    parse: () => {
      throw new Error('disabled');
    },
    simplify: () => {
      throw new Error('disabled');
    },
    derivative: () => {
      throw new Error('disabled');
    },
    resolve: () => {
      throw new Error('disabled');
    },
  },
  { override: true },
);

const MAX_EXPR = 120;
const SAFE_EXPR = /^[0-9a-zA-Z+\-*/^().,\s%πθ√=]*$/;
const ALLOWED_FUNCS = new Set(['sqrt', 'sin', 'cos', 'tan', 'log', 'ln', 'exp', 'abs', 'pi', 'e', 'asin', 'acos', 'atan']);

export interface RuleResult {
  verdict: Verdict;
  score: number;
  detail: string;
}

/** Normalises common learner notations: "x = 3", "3,5" (decimal comma),
 * Arabic-Indic digits, unicode minus, "75%". */
export function normaliseMathInput(raw: string): string {
  let s = raw.trim();
  s = s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  s = s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  s = s.replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/√/g, 'sqrt');
  s = s.replace(/\\cdot|\\times/g, '*').replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)');
  s = s.replace(/\\sqrt\{([^}]*)\}/g, 'sqrt($1)').replace(/[{}$\\]/g, '');
  s = s.replace(/^[a-zA-Z]\s*=\s*/, ''); // "x = 3" -> "3"
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  s = s.replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)');
  return s;
}

function safeNode(expr: string) {
  if (expr.length > MAX_EXPR || !SAFE_EXPR.test(expr)) return null;
  try {
    const node = limitedParse(expr);
    let ok = true;
    node.traverse((n: any) => {
      if (n.type === 'FunctionNode' && !ALLOWED_FUNCS.has(n.fn?.name)) ok = false;
      if (n.type === 'AssignmentNode' || n.type === 'FunctionAssignmentNode' || n.type === 'AccessorNode') ok = false;
      if (n.type === 'OperatorNode' && n.fn === 'factorial') ok = false;
    });
    return ok ? node : null;
  } catch {
    return null;
  }
}

// "12 m/s", "3.5 kg", "40 km/h" -> numeric part only.
const TRAILING_UNIT = /^(.*\d\)?)\s*([a-zA-Z]{1,4})((?:\/[a-zA-Z]{1,3}[²³2]?)?[²³]?)$/;

export function evalNumber(raw: string): number | null {
  let expr = normaliseMathInput(raw);
  const unit = expr.match(TRAILING_UNIT);
  if (unit && !/[a-zA-Z]/.test(unit[1]) && !(ALLOWED_FUNCS.has(unit[2]) && !unit[3])) expr = unit[1];
  const node = safeNode(expr);
  if (!node) return null;
  try {
    const symbols = new Set<string>();
    node.traverse((n: any) => {
      if (n.type === 'SymbolNode' && !ALLOWED_FUNCS.has(n.name)) symbols.add(n.name);
    });
    if (symbols.size) return null;
    const v = node.compile().evaluate({ ln: Math.log });
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

const close = (a: number, b: number, tol: number) => Math.abs(a - b) <= Math.max(tol, 1e-9 * Math.max(1, Math.abs(b)));

/** Numeric answers, with detection of typical careless slips. */
export function gradeNumeric(answer: string, expected: number, tolerance: number | null): RuleResult {
  const v = evalNumber(answer);
  if (v === null) return { verdict: 'incorrect', score: 0, detail: 'Could not read a number from the answer.' };
  const tol = tolerance ?? Math.max(1e-6, Math.abs(expected) * 1e-4);
  if (close(v, expected, tol)) return { verdict: 'correct', score: 1, detail: 'Correct value.' };
  if (close(Math.round(v * 100) / 100, Math.round(expected * 100) / 100, 0.011))
    return { verdict: 'partial', score: 0.8, detail: 'Correct up to rounding.' };
  if (expected !== 0 && close(-v, expected, tol))
    return { verdict: 'careless', score: 0.5, detail: 'Correct size but wrong sign.' };
  for (const f of [10, 100, 1000, 0.1, 0.01, 0.001]) {
    if (expected !== 0 && close(v, expected * f, tol * Math.abs(f)))
      return { verdict: 'careless', score: 0.5, detail: 'Off by a power of ten (check units or the decimal point).' };
  }
  // Never put the expected value here: this text can reach the learner before the solution is revealed.
  return { verdict: 'incorrect', score: 0, detail: 'The value is not correct yet.' };
}

/** Algebraic equivalence by evaluating both expressions at random points. */
export function gradeExpression(answer: string, expected: string): RuleResult {
  const a = safeNode(normaliseMathInput(answer));
  const b = safeNode(normaliseMathInput(expected));
  if (!a || !b) return { verdict: 'incorrect', score: 0, detail: 'Could not read the expression.' };
  const symbols = new Set<string>();
  for (const n of [a, b])
    n.traverse((x: any) => {
      if (x.type === 'SymbolNode' && !ALLOWED_FUNCS.has(x.name)) symbols.add(x.name);
    });
  const ca = a.compile();
  const cb = b.compile();
  let checked = 0;
  for (let i = 0; i < 12; i++) {
    const scope: Record<string, number> = { ln: Math.log as unknown as number };
    for (const s of symbols) scope[s] = Math.round((Math.random() * 6 - 3) * 1000) / 1000 + 0.37;
    try {
      const va = ca.evaluate(scope);
      const vb = cb.evaluate(scope);
      if (typeof va !== 'number' || typeof vb !== 'number' || !Number.isFinite(vb)) continue;
      if (!close(va, vb, 1e-6 * Math.max(1, Math.abs(vb)))) {
        return { verdict: 'incorrect', score: 0, detail: 'Not equivalent to the expected expression.' };
      }
      checked++;
    } catch {
      return { verdict: 'incorrect', score: 0, detail: 'Could not evaluate the expression.' };
    }
  }
  return checked >= 3
    ? { verdict: 'correct', score: 1, detail: 'Equivalent to the expected expression.' }
    : { verdict: 'ambiguous', score: 0, detail: 'Could not confirm equivalence automatically.' };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[ً-ْ]/g, '') // Arabic diacritics
    .replace(/[.,;:!?'"`()[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export interface StoredAnswer {
  correct_option: number | null;
  answer: string;
  accepted_answers: string[];
  numeric_value: number | null;
  tolerance: number | null;
}

/** Deterministic grading where it is reliable. Returns null when the answer
 * needs judgement (open-ended short answers, code), in which case the AI grades. */
export function ruleGrade(type: string, ans: StoredAnswer, learner: string): RuleResult | null {
  const text = learner.trim();
  if (!text) return { verdict: 'incorrect', score: 0, detail: 'No answer given.' };
  switch (type) {
    case 'mcq': {
      if (ans.correct_option === null) return null;
      const idx = Number(text);
      if (!Number.isInteger(idx)) return null;
      return idx === ans.correct_option
        ? { verdict: 'correct', score: 1, detail: 'Correct option.' }
        : { verdict: 'incorrect', score: 0, detail: 'A different option is correct.' };
    }
    case 'numeric':
      if (ans.numeric_value === null) return null;
      return gradeNumeric(text, ans.numeric_value, ans.tolerance);
    case 'expression':
      if (!ans.answer) return null;
      return gradeExpression(text, ans.answer);
    default: {
      const n = norm(text);
      if ([ans.answer, ...ans.accepted_answers].some((a) => a && norm(a) === n)) {
        return { verdict: 'correct', score: 1, detail: 'Matches an accepted answer.' };
      }
      return null;
    }
  }
}

/** Verifies AI-generated answer keys. For numeric questions with a
 * check_expression, the calculator result wins over the model's stated value. */
export function verifyAnswerKey(q: QuestionSpec): { question: QuestionSpec; warnings: string[] } {
  const warnings: string[] = [];
  const out = { ...q };
  if (out.type === 'mcq') {
    if (!out.options || out.options.length < 2) {
      out.type = 'short';
      warnings.push('MCQ without options converted to short answer.');
    } else if (out.correct_option === null || out.correct_option < 0 || out.correct_option >= out.options.length) {
      const i = out.options.findIndex((o) => norm(o) === norm(out.answer));
      if (i >= 0) out.correct_option = i;
      else {
        out.type = 'short';
        out.options = null;
        warnings.push('MCQ answer key did not match an option; grading as short answer.');
      }
    }
  }
  if (out.type === 'numeric') {
    const fromCheck = out.check_expression ? evalNumber(out.check_expression) : null;
    const stated = out.numeric_value ?? evalNumber(out.answer);
    if (fromCheck !== null && stated !== null && !close(fromCheck, stated, Math.max(1e-6, Math.abs(fromCheck) * 1e-4))) {
      warnings.push(`Answer key corrected by calculator: model said ${stated}, calculation gives ${fromCheck}.`);
      out.numeric_value = fromCheck;
      out.answer = String(fromCheck);
    } else {
      out.numeric_value = fromCheck ?? stated;
    }
    if (out.numeric_value === null) {
      out.type = 'short';
      warnings.push('Numeric question without a usable answer; grading as short answer.');
    }
  }
  if (out.type === 'expression' && !safeNode(normaliseMathInput(out.answer))) {
    out.type = 'short';
    warnings.push('Expression answer could not be parsed; grading as short answer.');
  }
  return { question: out, warnings };
}

/** Samples y = f(x) for "plot" blocks in tutor messages. */
export function sampleFunction(expr: string, xmin: number, xmax: number, n = 60): { x: number; y: number | null }[] | null {
  const node = safeNode(normaliseMathInput(expr));
  if (!node || !(xmax > xmin)) return null;
  const c = node.compile();
  const pts: { x: number; y: number | null }[] = [];
  for (let i = 0; i <= n; i++) {
    const x = xmin + ((xmax - xmin) * i) / n;
    try {
      const y = c.evaluate({ x, ln: Math.log });
      pts.push({ x, y: typeof y === 'number' && Number.isFinite(y) ? y : null });
    } catch {
      pts.push({ x, y: null });
    }
  }
  return pts;
}

