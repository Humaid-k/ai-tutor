import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDb } from './db.js';
import { createPromptAi } from './llm.js';
import { createFalProvider } from './providers/fal.js';
import { createWorker } from './worker.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = resolve(root, process.env.DATA_DIR ?? 'data');
mkdirSync(join(dataDir, 'media'), { recursive: true });

const db = openDb(join(dataDir, 'studio.db'));
const falKey = process.env.FAL_KEY?.trim();
const fal = falKey && process.env.STUDIO_DEMO !== '1' ? createFalProvider({ key: falKey }) : null;
const promptAi = createPromptAi({
  anthropicKey: process.env.ANTHROPIC_API_KEY?.trim() || undefined,
  claudeModel: process.env.CLAUDE_MODEL?.trim() || undefined,
  fal,
  falLlmModel: process.env.FAL_LLM_MODEL?.trim() || undefined,
});
const int = (v, d) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : d);

const app = createApp({
  db,
  fal,
  promptAi,
  dataDir,
  config: {
    promptAiDefault: process.env.PROMPT_AI || 'auto',
    startingCredits: int(process.env.STARTING_CREDITS, 2000),
    newUserCredits: int(process.env.NEW_USER_CREDITS, 100),
    allowSignup: process.env.ALLOW_SIGNUP === 'true',
    secureCookies: process.env.SECURE_COOKIES === 'true',
    adminEmail: process.env.ADMIN_EMAIL || undefined,
    trustProxy: process.env.TRUST_PROXY === 'true',
    ephemeral: process.env.EPHEMERAL_STORAGE === 'true',
  },
});

const worker = createWorker({ db, fal, mediaDir: join(dataDir, 'media') });
worker.start();

const port = int(process.env.PORT, 4100);
const host = process.env.HOST ?? '127.0.0.1';
const server = app.listen(port, host, () => {
  console.log(`AI Studio running at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
  console.log(fal ? 'Provider: fal.ai (real generations, real cost)' : 'Provider: DEMO mode (set FAL_KEY in studio/.env for real generations)');
  console.log(`Prompt AI available: ${[promptAi.available.claude && 'Claude', promptAi.available.fal && 'fal.ai'].filter(Boolean).join(', ') || 'offline rules only'}`);
});

const shutdown = () => {
  worker.stop();
  server.close(() => {
    db.close();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
