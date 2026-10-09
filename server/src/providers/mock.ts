import { findSampleLesson, type SampleLesson } from '../content/sampleLessons.js';
import type { QuestionSpec } from '../engine/protocol.js';
import type { ChatProvider, GenerateRequest, GenerateResult } from './types.js';

/**
 * Offline demo provider. It does not use a language model: it replays the
 * hand-written sample lessons following the same JSON protocol real models use,
 * so the whole platform (grading, adaptation, progress) can be tried and tested
 * without an API key. For other topics it explains that a real provider is needed.
 */
export interface MockMeta {
  action: string;
  lang: string;
  subject: string;
  topic: string;
  level: string;
  conceptIndex: number;
  difficulty: number;
  diagnosticIndex?: number;
  askedPrompts: string[];
  learnerText?: string;
  question?: { prompt: string; answer: string; solution: string };
  ruleVerdict?: { verdict: string; detail: string } | null;
  attemptNumber?: number;
  examCount?: number;
  gradeItems?: { id: string; prompt: string; answer: string; learner: string }[];
}

const T = {
  en: {
    greet: (title: string) =>
      `Hello! 👋 Today we are learning **${title}**. First, 3 quick questions so I can find the right starting point for you. Don't worry about mistakes — they help me help you.`,
    diagNext: 'Thanks! Here is the next one.',
    correct: ['Excellent — that is correct! ✅', 'Well done, exactly right! ✅', 'Correct! Nice reasoning. ✅'],
    partial: 'You are very close — almost there.',
    careless: 'Your method looks right, but there is a small slip. Check your working carefully.',
    incorrect: 'Not quite yet — and that is okay.',
    tryAgain: 'Have another go! You can press **Hint** if you would like a clue.',
    solutionIntro: "Let's look at the solution together:",
    nextQ: 'Try this one:',
    readyNext: 'You have shown you understand this concept. Press **Next concept** when you are ready.',
    differently: 'Let me explain it another way.',
    anotherExample: 'Here is another example.',
    harder: 'Here is a more challenging question.',
    easier: "Let's take a smaller step.",
    remediate: (r: string) => `Before we move on: ${r}\n\nLet me recap the key idea.`,
    quiz: 'Quick quiz — apply what you learned:',
    allDone: 'You have covered every concept in this lesson. 🎉',
    unsupported: (topic: string) =>
      `**Demo mode.** The built-in demo tutor only contains three sample lessons: *Fractions* (mathematics), *Newton's second law* (physics) and *Recursion* (computer science).\n\nTo learn **${topic}**, an administrator needs to connect an AI provider (Claude, OpenAI, Gemini or a local model) in the server configuration, and you can then pick it in **Settings**.`,
    chat: 'Good question! In demo mode I can only follow the prepared lesson. Here is the key idea again:',
  },
  ar: {
    greet: (title: string) =>
      `مرحباً! 👋 سنتعلّم اليوم **${title}**. أولاً، ثلاثة أسئلة قصيرة لأعرف من أين نبدأ. لا تقلق من الأخطاء — فهي تساعدني على مساعدتك.`,
    diagNext: 'شكراً! إليك السؤال التالي.',
    correct: ['ممتاز — إجابة صحيحة! ✅', 'أحسنت، هذا صحيح تماماً! ✅', 'صحيح! تفكير رائع. ✅'],
    partial: 'أنت قريب جداً — بقي القليل.',
    careless: 'طريقتك صحيحة، لكن هناك خطأ صغير. راجع خطواتك بعناية.',
    incorrect: 'ليست صحيحة بعد — ولا بأس في ذلك.',
    tryAgain: 'حاول مرة أخرى! يمكنك الضغط على **تلميح** إذا أردت مساعدة.',
    solutionIntro: 'لنرَ الحل معاً:',
    nextQ: 'جرّب هذا السؤال:',
    readyNext: 'لقد أظهرت فهمك لهذا المفهوم. اضغط **المفهوم التالي** عندما تكون مستعداً.',
    differently: 'دعني أشرح بطريقة أخرى.',
    anotherExample: 'إليك مثالاً آخر.',
    harder: 'إليك سؤالاً أكثر تحدياً.',
    easier: 'لنأخذ خطوة أصغر.',
    remediate: (r: string) => `قبل أن ننتقل: ${r}\n\nلنراجع الفكرة الأساسية.`,
    quiz: 'اختبار قصير — طبّق ما تعلّمته:',
    allDone: 'لقد أنهيت جميع مفاهيم هذا الدرس. 🎉',
    unsupported: (topic: string) =>
      `**وضع العرض التجريبي.** يحتوي المعلّم التجريبي على ثلاثة دروس نموذجية فقط: *الكسور* و*قانون نيوتن الثاني* و*العودية*.\n\nلتعلّم **${topic}** يجب على المسؤول ربط مزوّد ذكاء اصطناعي (Claude أو OpenAI أو Gemini أو نموذج محلي)، ثم يمكنك اختياره من **الإعدادات**.`,
    chat: 'سؤال جيد! في الوضع التجريبي أتبع الدرس المُعدّ فقط. إليك الفكرة الأساسية مرة أخرى:',
  },
};

const pick = <X>(xs: X[], seed: number) => xs[Math.abs(seed) % xs.length];

function chooseQuestion(lesson: SampleLesson, conceptIndex: number, asked: string[], difficulty: number): QuestionSpec {
  const c = lesson.concepts[Math.min(conceptIndex, lesson.concepts.length - 1)];
  const fresh = c.questions.filter((q) => !asked.includes(q.prompt));
  const pool = fresh.length ? fresh : c.questions;
  const sorted = [...pool].sort((a, b) => Math.abs(a.difficulty - difficulty) - Math.abs(b.difficulty - difficulty));
  return { ...sorted[0], concept: c.name };
}

function keywordScore(answer: string, reference: string): number {
  const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
  const ref = words(reference);
  if (!ref.size) return 0;
  const got = words(answer);
  let hit = 0;
  for (const w of ref) if (got.has(w)) hit++;
  return hit / ref.size;
}

export class MockProvider implements ChatProvider {
  id = 'mock' as const;
  label = 'Demo tutor (offline, sample lessons only)';
  isConfigured() {
    return true;
  }
  defaultModel() {
    return 'demo-sample-lessons';
  }
  configuredModels() {
    return ['demo-sample-lessons'];
  }
  capabilities() {
    return { contextTokens: 100_000, jsonMode: 'json' as const };
  }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const m = (req.meta ?? {}) as unknown as MockMeta;
    const out = this.respond(m);
    return { text: JSON.stringify(out), model: 'demo-sample-lessons', stopReason: 'end_turn' };
  }

  respond(m: MockMeta): Record<string, unknown> {
    const lang = /^ar|arabic|عرب/i.test(m.lang ?? '') ? 'ar' : 'en';
    const t = T[lang];
    const lesson = findSampleLesson(m.subject ?? '', m.topic ?? '', lang);
    const base = { plan: null, concept: null, question: null, evaluation: null, flashcards: null };

    if (m.action === 'grade_batch') {
      return {
        results: (m.gradeItems ?? []).map((i) => {
          const s = keywordScore(i.learner, i.answer);
          const verdict = s >= 0.6 ? 'correct' : s >= 0.3 ? 'partial' : 'incorrect';
          return {
            id: i.id,
            verdict,
            score: verdict === 'correct' ? 1 : verdict === 'partial' ? 0.5 : 0,
            feedback: `Compared with the model answer (demo keyword check): ${Math.round(s * 100)}% of key ideas present.`,
            misconception: null,
          };
        }),
      };
    }

    if (!lesson) {
      if (m.action === 'exam') return { questions: [] };
      return { ...base, message: t.unsupported(m.topic || m.subject), phase: 'explain' };
    }

    const ci = Math.min(Math.max(0, m.conceptIndex ?? 0), lesson.concepts.length - 1);
    const concept = lesson.concepts[ci];
    const asked = m.askedPrompts ?? [];
    const diff = m.difficulty ?? 2;
    const seed = asked.length;

    switch (m.action) {
      case 'exam': {
        const n = m.examCount ?? 5;
        const all = lesson.concepts.flatMap((c) => c.questions.map((q) => ({ ...q, concept: c.name })));
        return { questions: all.slice(0, n) };
      }
      case 'diagnose': {
        const i = m.diagnosticIndex ?? 0;
        const conceptForDiag = Math.min(i, lesson.concepts.length - 1);
        const qn = chooseQuestion(lesson, conceptForDiag, asked, i + 1);
        return {
          ...base,
          message: i === 0 ? t.greet(lesson.title) : t.diagNext,
          phase: 'diagnose',
          plan: i === 0 ? lesson.concepts.map((c) => c.name) : null,
          concept: lesson.concepts[conceptForDiag].name,
          question: qn,
        };
      }
      case 'diagnose_answer': {
        const rv = m.ruleVerdict;
        const s = keywordScore(m.learnerText ?? '', m.question?.answer ?? '');
        const verdict = rv?.verdict ?? (s >= 0.5 ? 'correct' : s >= 0.25 ? 'partial' : 'incorrect');
        const i = m.diagnosticIndex ?? 1;
        const evaluation = { verdict, score: verdict === 'correct' ? 1 : verdict === 'partial' ? 0.5 : 0, feedback: lang === 'ar' ? 'شكراً، تم تسجيل إجابتك.' : 'Thanks, answer noted.', misconception: null };
        if (i >= 3) return { ...base, message: lang === 'ar' ? 'شكراً! انتهت أسئلة التشخيص.' : 'Thank you! That was the last diagnostic question.', phase: 'diagnose', evaluation };
        const conceptForDiag = Math.min(i, lesson.concepts.length - 1);
        return { ...base, message: t.diagNext, phase: 'diagnose', evaluation, concept: lesson.concepts[conceptForDiag].name, question: chooseQuestion(lesson, conceptForDiag, asked, i + 1) };
      }
      case 'start':
        return {
          ...base,
          message: `${concept.explain}\n\n${concept.example}\n\n${t.nextQ}`,
          phase: 'explain',
          plan: lesson.concepts.map((c) => c.name),
          concept: concept.name,
          question: chooseQuestion(lesson, ci, asked, diff),
        };
      case 'answer_feedback': {
        const rv = m.ruleVerdict;
        let verdict = rv?.verdict ?? null;
        let score = 0;
        if (!verdict) {
          const s = keywordScore(m.learnerText ?? '', m.question?.answer ?? '');
          verdict = s >= 0.5 ? 'correct' : s >= 0.25 ? 'partial' : 'incorrect';
        }
        score = verdict === 'correct' ? 1 : verdict === 'partial' ? 0.6 : verdict === 'careless' ? 0.5 : 0;
        const ok = verdict === 'correct';
        const feedbackText = ok
          ? pick(t.correct, seed)
          : verdict === 'partial'
            ? t.partial
            : verdict === 'careless'
              ? t.careless
              : t.incorrect;
        const showSolution = !ok && (m.attemptNumber ?? 1) >= 2;
        let message = feedbackText;
        if (rv?.detail && !ok && lang === 'en') message += ` (${rv.detail})`;
        if (showSolution) message += `\n\n${t.solutionIntro}\n\n${m.question?.solution ?? ''}`;
        else if (!ok) message += `\n\n${t.tryAgain}`;
        let question = null;
        if (ok || showSolution) {
          const remaining = concept.questions.filter((q) => !asked.includes(q.prompt));
          if (remaining.length) {
            question = { ...chooseQuestion(lesson, ci, asked, diff), concept: concept.name };
            message += `\n\n${t.nextQ}`;
          } else {
            message += `\n\n${t.readyNext}`;
          }
        }
        return {
          ...base,
          message,
          phase: 'feedback',
          concept: concept.name,
          evaluation: {
            verdict,
            score,
            feedback: feedbackText,
            misconception: verdict === 'incorrect' && m.question ? `Difficulty with: ${concept.name}` : null,
          },
          question,
        };
      }
      case 'explain_differently':
        return {
          ...base,
          message: `${t.differently}\n\n${concept.explainAlt}\n\n${t.nextQ}`,
          phase: 'explain',
          concept: concept.name,
          question: chooseQuestion(lesson, ci, asked, diff),
        };
      case 'another_example':
        return {
          ...base,
          message: `${t.anotherExample}\n\n${concept.example}\n\n${t.nextQ}`,
          phase: 'demonstrate',
          concept: concept.name,
          question: chooseQuestion(lesson, ci, asked, diff),
        };
      case 'harder':
      case 'easier': {
        const qn = chooseQuestion(lesson, ci, asked, m.action === 'harder' ? 5 : 1);
        return {
          ...base,
          message: m.action === 'harder' ? t.harder : `${t.easier}\n\n${concept.explainAlt}`,
          phase: m.action === 'harder' ? 'practice' : 'adapt',
          concept: concept.name,
          question: qn,
        };
      }
      case 'remediate':
        return {
          ...base,
          message: `${t.remediate(m.learnerText ?? '')}\n\n${concept.explainAlt}\n\n${t.nextQ}`,
          phase: 'adapt',
          concept: concept.name,
          question: chooseQuestion(lesson, ci, asked, Math.max(1, diff - 1)),
        };
      case 'next':
        return {
          ...base,
          message: `### ${concept.name}\n\n${concept.explain}\n\n${concept.example}\n\n${t.nextQ}`,
          phase: 'explain',
          concept: concept.name,
          question: chooseQuestion(lesson, ci, asked, diff),
        };
      case 'quiz': {
        const qi = seed % (ci + 1);
        return { ...base, message: t.quiz, phase: 'practice', concept: lesson.concepts[qi].name, question: chooseQuestion(lesson, qi, asked, diff) };
      }
      case 'summary':
      case 'all_done':
        return {
          ...base,
          message: `${m.action === 'all_done' ? t.allDone + '\n\n' : ''}${lesson.summary}`,
          phase: 'consolidate',
          flashcards: lesson.flashcards,
        };
      default:
        return { ...base, message: `${t.chat}\n\n${concept.explain}`, phase: 'explain', concept: concept.name };
    }
  }
}
