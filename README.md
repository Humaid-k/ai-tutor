# Ustadh · أستاذ — Adaptive AI Tutor

A provider-independent, bilingual (English / العربية) AI tutor that teaches interactively: it diagnoses what you
know, explains one concept at a time, gives practice, grades your answers (automatically where possible), explains
mistakes with hints before solutions, adapts difficulty with a stated reason, and tracks progress with spaced
repetition. Works with **Claude, OpenAI (and compatible servers), Gemini, or a local model via Ollama** — and has
an offline demo mode with three sample lessons, so it runs without any API key.

![Tutor](docs/screenshots/06-tutor-adaptive.png)

## Features

- **Onboarding**: nickname (optional), age group, teaching language, learning style, session length, subject, topic, level, goal.
- **Five levels** (Foundation → Expert) set by a 3-question **diagnostic**, changeable any time.
- **Teaching cycle**: diagnose → explain → demonstrate → practise → evaluate → feedback → adapt → consolidate; you cannot skip an unsecured prerequisite without explicitly choosing to.
- **Modes**: Learn, Practice, Socratic, Homework help, Exam (timer + report), Revision (spaced repetition), Challenge, Visual (tables, graphs), Language.
- **Workspace buttons**: Hint, Explain differently, Another example, Check my work, Harder/Easier question, Quiz me, Next concept, Summary, Show solution.
- **Question types**: multiple choice, short answer, numeric, algebraic expression (math input with live LaTeX preview), code.
- **Grading you can trust**: rule-based checking for MCQ/numeric/expressions (with careless-slip detection), AI grading for open answers, calculator verification of AI answer keys, answer keys never sent to the browser.
- **Progress**: mastery bands per concept, accuracy chart, hints, active time, misconceptions, explained adaptations, recommendations, flashcards (SM-2), history, bookmarks.
- **Your materials**: upload PDF/TXT/Markdown; the tutor prioritises and cites them as `[S1]`.
- **Admin**: enable/disable providers, choose models, test connections, discover models, manage users.
- **Privacy**: minimal data, export, full deletion, child safeguards, transcript retention.

## Quick start (local computer)

Requirements: **Node.js 22.5+** (uses the built-in SQLite). No database server needed for local use.

```bash
cd ai-tutor
npm install
cp .env.example .env          # optional: add an API key, e.g. ANTHROPIC_API_KEY=... and DEFAULT_PROVIDER=anthropic
npm run dev                   # API on http://localhost:8080, web app on http://localhost:5173
```

Open http://localhost:5173, create an account, and pick one of the demo lessons (Fractions, Newton’s second law,
Recursion) — or add a provider key to learn any topic. Put your email in `ADMIN_EMAILS` to see the Admin page.

Single-process production-style run: `npm run build && cd server && SERVE_CLIENT=true npm start` → http://localhost:8080

### بدء سريع (بالعربية)

1. ثبّت **Node.js 22.5** أو أحدث.
2. داخل مجلد المشروع: `npm install` ثم انسخ `.env.example` إلى `.env`.
3. (اختياري) أضف مفتاح مزوّد ذكاء اصطناعي مثل `ANTHROPIC_API_KEY` واجعل `DEFAULT_PROVIDER=anthropic`.
4. شغّل `npm run dev` وافتح http://localhost:5173 ثم أنشئ حساباً واختر «العربية» من زر اللغة.
5. بدون مفتاح يعمل المعلّم التجريبي بثلاثة دروس نموذجية (منها درس «الكسور» بالعربية).

## Connecting AI providers

| Provider | Set in `.env` | Notes |
|---|---|---|
| Anthropic Claude | `ANTHROPIC_API_KEY` (default model `claude-opus-5-5`) | Effort configurable (`ANTHROPIC_EFFORT`); server-side refusal fallback enabled on supported models |
| OpenAI / compatible | `OPENAI_API_KEY`, optional `OPENAI_BASE_URL`, `OPENAI_DEFAULT_MODEL` | Works with vLLM, LM Studio, OpenRouter, etc. |
| Google Gemini | `GEMINI_API_KEY`, `GEMINI_DEFAULT_MODEL` | |
| Ollama (local) | `OLLAMA_BASE_URL=http://localhost:11434`, `OLLAMA_DEFAULT_MODEL` | Data stays on your machine |

Model names for OpenAI/Gemini/Ollama change often — use **Admin → Discover models** to load your account’s list.
Learners choose among enabled providers in **Settings** or switch mid-lesson; their progress is kept.

## Project layout

```
shared/src/types.ts        types shared by server and client
server/src/
  providers/               adapters (anthropic, openai, gemini, ollama, mock), registry, retry
  engine/                  tutor orchestration, prompts, JSON protocol, grading, adaptive model, exams, progress
  documents/               text extraction, chunking, BM25 retrieval
  db/                      Kysely setup, node:sqlite dialect, migrations, schema types
  routes/                  auth, learner, admin HTTP APIs
  content/sampleLessons.ts three verified demo lessons (+ Arabic version)
client/src/                React app (pages, components, i18n EN/AR)
docs/                      architecture, deployment, security & privacy, testing, sample lessons, screenshots
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | API + web app with hot reload |
| `npm test` | all automated tests (server + client) |
| `npm run typecheck` | TypeScript checks |
| `npm run build` | production build (client → `client/dist`, server → `server/dist`) |
| `npm run migrate` | apply database migrations (`-- --down` to roll back) |

## Documentation

- [Architecture & plan](docs/ARCHITECTURE.md) — requirements, design decisions, adaptive model, provider differences, upgrade path
- [Deployment](docs/DEPLOYMENT.md) — Docker Compose + PostgreSQL, managed platforms, HTTPS
- [Security & privacy checklist](docs/SECURITY_PRIVACY.md)
- [Testing](docs/TESTING.md) — what is tested, and what is **not** yet verified
- [Sample lessons](docs/SAMPLE_LESSONS.md) — recorded sessions at Foundation, Intermediate and Advanced levels

## Important limitations

- Adapters were tested against local mock servers of each vendor API, **not** against the live services (no keys were available while building). Use Admin → *Test connection* first.
- Mastery bands are rough estimates to guide practice, not scientific measurements.
- For medical, legal or financial topics the tutor teaches concepts only and recommends qualified professionals.

## AI Studio (separate app)

`studio/` contains a standalone, Higgsfield-style AI video and image studio (fal.ai models, camera-motion presets,
gallery and credits). See [studio/README.md](studio/README.md).
