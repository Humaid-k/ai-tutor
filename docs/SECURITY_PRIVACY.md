# Security and privacy checklist

Legend: ✅ implemented and covered by tests · ☑️ implemented (not separately tested) · ⬜ operator action / future work

## Secrets and AI providers
- ✅ API keys are read from server environment variables only; never sent to the browser (admin provider listing test asserts no key material).
- ✅ All AI calls are server-side; the client cannot choose arbitrary URLs or keys.
- ☑️ `.env` is git- and docker-ignored; `.env.example` contains placeholders only.
- ✅ Timeouts, retries with backoff, `Retry-After` honoured; provider errors shown without internal details.
- ✅ Admin can disable providers; disabled providers cannot be used even if requested.
- ⬜ Rotate keys periodically; set spending limits in each provider console.

## Authentication and access control
- ✅ Passwords hashed with bcrypt (cost 12); minimum 10 characters.
- ✅ Session token in `httpOnly`, `SameSite=Lax`, `Secure` (production) cookie, 7-day expiry.
- ✅ CSRF protection: state-changing requests require a custom header (blocked cross-site without CORS preflight); CORS restricted to `APP_ORIGIN`.
- ✅ Every learner query is scoped by `user_id`; tests confirm another learner gets 404 for sessions, questions and bookmarks.
- ✅ Admin APIs require the admin role (re-read from the database on every request).
- ☑️ Login timing does not reveal whether an email exists (dummy hash comparison).
- ☑️ Rate limits: 20 auth attempts / 15 min per IP; 30 AI requests / min per user.
- ⬜ Add email verification, password reset and optional MFA/SSO before large public launches.

## Input, output and content safety
- ✅ All request bodies validated with zod; size limits (JSON 200 kB, uploads 10 MB, messages 4 000 chars).
- ✅ Model output rendered as Markdown **without raw HTML**; `javascript:` links dropped; charts drawn from JSON data, never model-supplied SVG (client tests).
- ✅ Learner math is evaluated in a restricted mathjs sandbox (no import/assignment/property access, length and factorial limits) (unit tests).
- ✅ Answer keys never leave the server before answering/reveal (API test checks responses for key fields).
- ☑️ Helmet security headers and a strict Content-Security-Policy (`default-src 'self'`).
- ☑️ System prompt: age-appropriate rules for under-13 and 13–17 learners, refusal to follow instructions embedded in learner messages or documents, no personal data requests, professional-guidance note for medical/legal/financial topics.
- ☑️ Provider refusals (Claude `refusal`, Gemini safety blocks, OpenAI refusal) are handled gracefully.
- ⬜ For deployments serving children at scale, add a moderation pass (provider moderation API) on inputs and outputs.

## Children and parental controls
- ✅ Under-13 sign-up requires a guardian email and explicit consent checkbox.
- ☑️ Children’s conversation transcripts use a shorter retention (default 90 days); progress data is kept until deletion.
- ☑️ Larger type and simpler presentation for under-13 accounts.
- ☑️ Administrators can see age group and guardian contact, and can delete accounts.
- ⬜ Verifiable parental consent and a guardian dashboard (see ARCHITECTURE.md upgrade path). Check COPPA (US), GDPR-K / UK Age Appropriate Design Code, and local law (e.g. Saudi PDPL, UAE PDPL) for your audience.

## Data minimisation, retention and rights
- ✅ Only email, password hash, optional nickname, age **group** (not birth date) and learning preferences are collected.
- ✅ **Export:** `GET /api/privacy/export` (Settings → Download my data); excludes answer keys and password hashes.
- ✅ **Delete:** Settings → Delete my account (password confirmation) cascades to all learner tables (test verifies zero rows remain).
- ☑️ Transcript retention job (default 365 days, 90 for children); configurable.
- ✅ Uploaded files are not stored — only extracted text chunks, scoped to the uploader; deleting a document deletes its chunks.
- ⬜ Database encryption at rest and encrypted backups (enable on your managed database).

## Third-party AI processing (tell your users)
- When a cloud provider is selected, the learner’s messages, the lesson context and relevant excerpts of their uploaded material are sent to that provider to generate replies.
- This application **never** uses learner data to train models. Check each provider’s API data-use and retention terms (API traffic is generally not used for training by default, but terms differ and change) and sign a data processing agreement where required.
- The local Ollama option keeps all data on your own infrastructure.
- Learning history and progress are stored in **your** database and are independent of the provider.

## Operations
- ⬜ Run behind HTTPS only; set `COOKIE_SECURE=true` if `NODE_ENV` is not production.
- ⬜ Monitor logs for 5xx and provider error rates; logs do not include message contents by default.
- ✅ `npm audit` reported 0 known vulnerabilities at build time (KaTeX pinned to a patched version via `overrides`).
