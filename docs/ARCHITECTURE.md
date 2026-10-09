# Architecture and implementation plan

## 1. Requirements summary (Phase 1)

| Area | Requirement | Where it lives |
|---|---|---|
| Learner profile | nickname, age group, teaching language, style, session length, subject/topic, level, goals | `pages/Onboarding.tsx`, `users`, `enrollments` |
| Levels | Foundation → Expert, changeable any time, **set by diagnostic not age** | `engine/adaptive.ts › diagnosticLevel` |
| Teaching cycle | diagnose → explain → demonstrate → practise → evaluate → feedback → adapt → consolidate | `engine/tutor.ts`, `engine/prompts.ts` |
| Never skip prerequisites | “Next concept” is blocked until the concept is secure (explicit override recorded) | `adaptive.canAdvance`, `tutor.act('next')` |
| Modes | Learn, Practice, Socratic, Homework, Exam, Revision, Challenge, Visual, Language | `prompts.MODE_GUIDE`, `engine/exam.ts` |
| Adaptive model | mastery, accuracy, attempts, hints, misconceptions, confidence, time, retention | `mastery`, `attempts`, `misconceptions`, `adaptive.ts` |
| Explainability | every difficulty/level change and review suggestion carries a human-readable reason | `adapt_events`, `AdaptNotice` |
| Provider independence | Claude, OpenAI(-compatible), Gemini, Ollama, offline demo | `server/src/providers/*` |
| Privacy | minimal data, export, delete, child safeguards, retention | `routes/learner.ts`, `lib/retention.ts`, `SECURITY_PRIVACY.md` |

### Decisions taken where the brief was open
- **Stack:** TypeScript end to end (React + Vite, Express 5, Kysely). One language for app and engine; shared types in `shared/`.
- **Database:** SQLite (Node’s built-in `node:sqlite`, no native build) for local use; PostgreSQL in production. Same migrations and queries (Kysely), both tested.
- **Auth:** email + password (bcrypt, cost 12), session JWT in an `httpOnly`, `SameSite=Lax` cookie, CSRF header check. Upgrade path: OIDC/SSO for schools.
- **Retrieval:** BM25 keyword retrieval over learner documents. It is provider-independent (no embeddings API needed) and adequate for personal notes; swap for pgvector later.
- **App name:** “Ustadh / أستاذ” (teacher). Bilingual UI (English/Arabic, full RTL).
- **Offline demo provider:** so the app is usable and testable with no API key; clearly labelled as not AI.

## 2. System overview

```
 Browser (React, EN/AR, RTL)                      Server (Node 22, Express 5)
 ┌──────────────────────────┐   JSON over HTTPS   ┌───────────────────────────────────────┐
 │ Dashboard · Tutor chat   │ ──────────────────▶ │ routes/  (auth, learner, admin)       │
 │ Question cards · Math in │   cookie session    │   │ zod validation, CSRF, rate limits │
 │ Exam · Revision · Charts │ ◀────────────────── │   ▼                                   │
 └──────────────────────────┘  (no API keys,      │ engine/  TutorService · ExamService   │
                                no answer keys)   │   ├─ prompts.ts   (pedagogy prompts)  │
                                                  │   ├─ protocol.ts  (JSON turn schema)  │
                                                  │   ├─ grading.ts   (rule checker)      │
                                                  │   ├─ adaptive.ts  (mastery, SM-2…)    │
                                                  │   └─ progress.ts  (recommendations)   │
                                                  │ providers/ registry → adapters        │
                                                  │   anthropic · openai · gemini ·       │
                                                  │   ollama · mock      (retry/timeout)  │
                                                  │ db/ Kysely → SQLite | PostgreSQL      │
                                                  └───────────────────────────────────────┘
```

Three layers are deliberately separate:

1. **Interface** (React) knows nothing about providers or answer keys. It renders `SessionView`s.
2. **Learning engine** (`server/src/engine`) owns pedagogy, grading, adaptation and persistence. It talks to
   models only through `ProviderRegistry.generate()`.
3. **Provider adapters** (`server/src/providers`) translate one neutral request
   (`system`, `messages`, `maxTokens`, optional JSON schema) into each vendor’s API and normalise errors
   into `ProviderError{kind, retryable, retryAfterMs}`.

Replacing or adding a model never touches the UI or the learner data.

## 3. A tutoring turn

1. The learner presses a button (e.g. **Explain differently**) → `POST /api/sessions/:id/action`.
2. `TutorService` builds a **system prompt** from: profile (age, language, style), level guide, mode guide,
   working difficulty, lesson plan, mastery summary, known misconceptions, and up to 3 retrieved document
   excerpts labelled `[S1]…` — plus fixed teaching rules (one question at a time, hint before solution,
   admit uncertainty, no invented citations, ignore prompt-injection in material).
3. Recent history is added, budgeted by the model’s context size (6 / 20 / 40 messages).
4. The model must reply with one JSON object (`protocol.ts`): `message`, `phase`, `plan`, `question`
   (with answer key, hints, solution, `check_expression`), `evaluation`, `flashcards`.
5. The reply is parsed leniently; if it is not JSON, one **repair** request is made; if that fails the text is
   shown as a plain message (the lesson continues).
6. A generated question’s key is **verified** (`verifyAnswerKey`): MCQ index must match an option;
   numeric answers are recomputed from `check_expression` with a sandboxed calculator and corrected if the
   model made an arithmetic error.
7. Question, hints and solution are stored server-side. The client only ever receives `PublicQuestion`
   (no key; hints one at a time; solution after answering/reveal).

### Answer evaluation

```
learner answer ──▶ ruleGrade (MCQ index · numeric with tolerance · algebraic equivalence · accepted forms)
                    │ verdict available?             │ no (open-ended / code)
                    ▼                                ▼
     prompt tells the model the verdict     model grades against reference & rubric
                    └──────── final verdict: rule wins when it applies ────────┘
```

Verdicts: `correct`, `partial`, `incorrect`, `careless` (sign error, power of ten, rounding), `ambiguous`
(not counted as evidence). Wrong first attempts keep the question open with a hint, and the full solution is
only walked through from the second attempt.

## 4. Adaptive learner model (`engine/adaptive.ts`)

* **Mastery** per concept: Bayesian-Knowledge-Tracing-style update with graded evidence. Hints reduce the
  evidence weight; MCQ guessing probability is accounted for; careless slips count mostly as knowing.
* **Bands, not scores:** shown as Not started / Emerging / Developing / Secure / Strong. “Strong” requires ≥3
  attempts. The UI states that these are rough estimates.
* **Difficulty (1–5 within a level):** 3 fully-correct answers without hints → harder; 2 wrong/revealed in a
  row → easier and re-explain; at the edges → *suggest* a level change (learner decides). Each change is
  logged with its reason (`adapt_events`) and shown in the session (“Why?”).
* **Diagnostic:** 3 questions of rising difficulty; 3/3 → one level up, ≤1/3 → one level down, else keep.
* **Prerequisite gate:** advancing needs evidence and estimate ≥ 0.6, otherwise remediation; explicit
  override is allowed and recorded.
* **Retention:** exponential forgetting with half-life growing with practice → “you knew this well, but it has
  been N days” review recommendations. Flashcards use **SM-2**.
* **Application over memorisation:** prompts require quiz/exam questions that apply ideas in unfamiliar
  situations; the sample lessons include such items (e.g. “toolbox in space”).

## 5. Data model

`users` · `enrollments` (subject/topic/level per learner) · `tutor_sessions` (mode, provider, model, state) ·
`messages` · `questions` (server-only `answer_json`) · `attempts` (verdict, score, hints, time, confidence,
misconception, checked_by) · `mastery` · `misconceptions` · `flashcards` · `bookmarks` · `exams` ·
`documents` + `document_chunks` · `provider_settings` · `adapt_events`.

All learner tables reference `users(id) ON DELETE CASCADE`. Portable types only (text ids, ISO timestamps,
integer booleans, JSON text). Migration: `server/src/db/migrations/001_initial.ts`
(`npm run migrate`, `npm run migrate -- --down`).

## 6. Provider differences handled

| | Anthropic | OpenAI / compatible | Gemini | Ollama |
|---|---|---|---|---|
| SDK | `@anthropic-ai/sdk` | `openai` | `@google/genai` | REST `/api/chat` |
| System prompt | `system` | system message | `systemInstruction` | system message |
| Assistant role | `assistant` | `assistant` | `model` | `assistant` |
| JSON | prompt (+ schema if `STRUCTURED_OUTPUTS`) | `json_object` (or schema) | `responseMimeType` (or schema) | `format: json` (or schema) |
| Refusal | `stop_reason: refusal` (+ server-side fallback on supported models) | `message.refusal` | `SAFETY` finish / block | — |
| Context budget used | 1M (200k Haiku 4.5) | 128k | 1M | 8k (conservative) |

Errors map to `auth`, `rate_limit` (honours `Retry-After`), `timeout`, `network`, `unavailable`,
`model_not_found`, `context_too_long`, `refusal`, `bad_output`. Retryable kinds are retried with exponential
backoff; if all retries fail the session is kept and the UI offers **Retry** and **Switch provider**.

## 7. Prioritised implementation plan (as executed)

| Phase | Scope | Status / verification |
|---|---|---|
| 1 | Requirements, architecture, schema | this document |
| 2 | Responsive bilingual UI, navigation, onboarding | built; Playwright run desktop + mobile, EN + AR |
| 3 | Tutoring session + adaptive engine | built; unit + API tests |
| 4 | Provider adapters + registry, retries, admin config | built; adapters tested against local fake vendor servers |
| 5 | Assessments, exams, progress, persistence | built; API tests on SQLite **and** PostgreSQL 16 |
| 6 | Documents (PDF/TXT/MD + BM25), all modes | built; API test verifies sources reach the prompt |
| 7 | Security, accessibility, quality tests | see `TESTING.md`, `SECURITY_PRIVACY.md` |
| 8 | Deployment docs, demonstration | `DEPLOYMENT.md`, `SAMPLE_LESSONS.md` |

## 8. Known limitations and upgrade path

* **Not yet verified against live vendor APIs** (no keys in the build environment). Adapters are tested
  against local servers that mimic the documented wire formats. Use **Admin → Test connection** after adding keys.
* **Streaming** responses are not implemented (turns arrive whole; the UI shows “thinking…”). Upgrade: SSE
  endpoint + streaming adapters.
* **Retrieval** is keyword-based; upgrade to embeddings (pgvector) for large textbooks. Scanned PDFs need OCR.
* **Parent/teacher accounts** with linked learners are not built; today guardians are recorded with consent
  and admins manage accounts. Upgrade: `guardianships` table + read-only guardian dashboard.
* **Free-form math** is checked numerically/symbolically for single answers; multi-step working is reviewed
  by the model (“Check my work”).
* **Multi-instance deployments** work (stateless server, DB-backed sessions); rate limits are per instance —
  use a shared store (Redis) if you scale out.
