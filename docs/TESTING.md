# Testing and verification

Run everything: `npm test` (server + client). Typecheck: `npm run typecheck`.

## Automated tests (all passing at the time of writing)

| Suite | File | Tests | What it covers |
|---|---|---|---|
| Engine | `server/test/engine.test.ts` | 25 | Numeric/expression/MCQ grading, Arabic-Indic digits, units, careless-slip detection, sandbox refusal of unsafe input, **no answer leakage in feedback**, AI answer-key correction, mastery updates, bands, difficulty rules, diagnostic levels, SM-2, forgetting, JSON extraction, lenient parsing, prompt safety rules, sample-lesson answer keys, BM25 retrieval |
| Providers | `server/test/providers.test.ts` | 13 | Anthropic / OpenAI / Gemini / Ollama adapters against a local HTTP server speaking each wire format: request shape, headers, JSON mode, parsing, refusal, 401/403/404/429/5xx/529 mapping, timeouts, retry with `Retry-After` |
| API | `server/test/api.test.ts` | 22 | Register/login/logout, CSRF, under-13 consent, validation, diagnostic → level change, prerequisite gate, hints, reveal, difficulty adaptation, all toolbar actions, flashcards, progress, bookmarks, **learner isolation**, exams (timer, scoring, no early solutions, no resubmit), documents reaching the prompt as `[S1]`, rule-vs-model disagreement, JSON repair/degradation, provider failure + switch, admin controls, export, account deletion cascade |
| Client | `client/test/components.test.tsx` | 8 | Question card (submit, confidence, hints, exam mode), Markdown sanitisation (no raw HTML, no `javascript:`), charts, RTL switch, EN/AR dictionary parity, math preview |

The API suite runs on SQLite by default. It was also run against **PostgreSQL 16**:
`TEST_DATABASE_URL=postgres://user@host:5432/db npm test --workspace server` (22/22 passed).

## Manual / end-to-end verification performed

* Browser run (Playwright + Chromium) against the production build: sign-up → onboarding → diagnostic →
  hint → wrong answer → explain differently → blocked “next concept” → summary → exam → report →
  flashcard review → progress → dashboard → Arabic RTL switch → mobile (390 px) under-13 Arabic sign-up →
  admin provider test. No console errors. Screenshots: `docs/screenshots/`.
* Issues found this way and fixed: wrong-answer feedback revealed the expected number; demo grading was
  labelled “AI”; mobile RTL horizontal overflow; screen-reader live region read raw Markdown.
* Production bundle on PostgreSQL: migrations up → down → up; sample lessons recorded (`SAMPLE_LESSONS.md`).

## Not verified (be aware)

* **Live calls to Claude, OpenAI, Gemini or a real Ollama server** — no keys/network access to those
  services in the build environment. After configuring keys use Admin → *Test connection*, then run a short
  lesson per provider. Small local models may not follow the JSON format reliably; the server will repair or
  fall back to plain text, but grading quality depends on the model.
* Docker image build (no Docker daemon available); the equivalent build steps were run directly.
* Screen-reader testing with real assistive technology (semantic HTML, labels, `aria-live`, focus styles and
  keyboard operation were implemented and spot-checked, not audited).
* Learning effectiveness with real learners. The adaptive thresholds are reasonable defaults, not validated
  research parameters.
