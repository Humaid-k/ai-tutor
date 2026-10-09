# Deployment guide

The app is one Node.js process that serves the API **and** the built React site (`SERVE_CLIENT=true`), backed
by PostgreSQL. Any host that runs a Docker container or Node 22 works.

## Checklist before going public

1. `NODE_ENV=production`, a random `JWT_SECRET` (≥ 32 chars):
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`
2. `DATABASE_URL=postgres://…` (managed PostgreSQL recommended; add `?sslmode=require` if your host needs TLS).
3. `APP_ORIGIN=https://your-domain` and serve over **HTTPS** (cookies are `Secure` in production).
4. `ADMIN_EMAILS=you@your-domain` — sign up with that email to get the Admin page.
5. At least one provider key (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) or `OLLAMA_BASE_URL`,
   and `DEFAULT_PROVIDER` set to it. Keys belong in the host’s secret manager, never in the repository.
6. After deploying: Admin → *Test connection* for each provider; disable the demo provider if you do not
   want it offered.
7. Read `SECURITY_PRIVACY.md` and publish a privacy notice that names the AI providers you enabled.

Migrations run automatically at start-up (`dist/index.js`). You can also run them explicitly:
`node dist/migrate.js` (or `npm run migrate` in development).

## Option 0 — Render Blueprint (fastest)

`render.yaml` uses Render's **free** plans so you can test at no cost. For real learners, change the web
plan to `starter` and the database plan to a paid one (e.g. `basic-256mb`): free web services sleep when
idle, and free databases are deleted after a trial period.

1. In Render: **New → Blueprint**, connect GitHub and select this repository. Render reads `render.yaml`.
2. Enter `ADMIN_EMAILS` (your email) and click **Apply**. The app starts in demo mode.
3. Open the `onrender.com` URL and sign up with your admin email.
4. To enable Claude: service → **Environment** → add `ANTHROPIC_API_KEY` → save (it redeploys), then
   **Admin → Test connection** on Anthropic Claude.

`JWT_SECRET` is generated and `DATABASE_URL` is wired automatically; `APP_ORIGIN` defaults to the Render URL
(set it explicitly if you add a custom domain). Every push to `main` redeploys.

## Option A — Docker Compose on a VPS (app + PostgreSQL)

```bash
git clone <your repo> ustadh && cd ustadh
cp .env.example .env            # edit: JWT_SECRET, ADMIN_EMAILS, APP_ORIGIN, provider keys
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" >> .env
docker compose up -d --build    # app on :8080
docker compose logs -f app
```

Put a TLS reverse proxy in front, e.g. Caddy (`/etc/caddy/Caddyfile`):

```
tutor.example.com {
  reverse_proxy localhost:8080
}
```

Local models: `docker compose --profile local-ai up -d`, then `docker compose exec ollama ollama pull llama3.1`
and set `OLLAMA_BASE_URL=http://ollama:11434`.

Backups: `docker compose exec db pg_dump -U tutor tutor > backup.sql` (schedule daily; store encrypted).

## Option B — Managed platforms (Render, Railway, Fly.io, Google Cloud Run, Azure Container Apps…)

1. Create a managed PostgreSQL database; copy its connection string into `DATABASE_URL`.
2. Create a web service from this repository using the **Dockerfile** (port 8080, health check `/api/health`).
3. Add the environment variables from `.env.example` as secrets.
4. Attach your domain; the platform provides HTTPS.

## Option C — Plain Node.js

```bash
npm ci && npm run build
cd server && NODE_ENV=production SERVE_CLIENT=true node --env-file=../.env dist/index.js
```
Use a process manager (systemd or pm2) and a TLS reverse proxy.

## Scaling notes

* The server is stateless (sessions in the database, auth in a signed cookie) — run several instances behind a
  load balancer. Rate limits are in-memory per instance; use a shared store if you need global limits.
* AI calls dominate latency and cost. Keep `AI_TIMEOUT_MS` ≥ 60 s for large models; choose smaller models for
  Practice/Revision via Admin model lists.
* SQLite is for single-user/local use only; use PostgreSQL for anything public.

## What was verified in this repository

* Production bundle (`npm ci` → `npm run build` → `npm prune --omit=dev`) started against PostgreSQL 16;
  migrations up/down/up; full learning sessions recorded (`SAMPLE_LESSONS.md`).
* The Docker image itself was **not** built here (no Docker daemon in the build environment). The Dockerfile
  follows exactly the commands above.
