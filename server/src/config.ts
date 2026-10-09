import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(8080),
  APP_ORIGIN: z.string().default('http://localhost:5173'),
  // sqlite:./data/tutor.db  |  sqlite::memory:  |  postgres://user:pass@host:5432/db
  DATABASE_URL: z.string().default('sqlite:./data/tutor.db'),
  JWT_SECRET: z.string().min(1).default('dev-only-insecure-secret-change-me'),
  ADMIN_EMAILS: z.string().default(''),
  COOKIE_SECURE: bool,
  SERVE_CLIENT: bool,
  CLIENT_DIST: z.string().default('../client/dist'),
  UPLOAD_MAX_MB: z.coerce.number().default(10),

  DEFAULT_PROVIDER: z.enum(['anthropic', 'openai', 'gemini', 'ollama', 'mock']).default('mock'),
  ENABLED_PROVIDERS: z.string().default('anthropic,openai,gemini,ollama,mock'),
  AI_TIMEOUT_MS: z.coerce.number().default(90000),
  AI_MAX_RETRIES: z.coerce.number().default(2),
  STRUCTURED_OUTPUTS: bool,

  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_BASE_URL: z.string().optional(),
  ANTHROPIC_DEFAULT_MODEL: z.string().default('claude-opus-5-5'),
  ANTHROPIC_MODELS: z.string().default('claude-opus-5-5,claude-sonnet-5-5,claude-haiku-5-5'),
  ANTHROPIC_EFFORT: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).default('medium'),
  ANTHROPIC_REFUSAL_FALLBACK: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),

  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().optional(),
  OPENAI_DEFAULT_MODEL: z.string().default('gpt-5-mini'),
  OPENAI_MODELS: z.string().default(''),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_BASE_URL: z.string().optional(),
  GEMINI_DEFAULT_MODEL: z.string().default('gemini-2.5-flash'),
  GEMINI_MODELS: z.string().default(''),

  OLLAMA_BASE_URL: z.string().optional(),
  OLLAMA_DEFAULT_MODEL: z.string().default('llama3.1'),
  OLLAMA_MODELS: z.string().default(''),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // On Render, the public URL is provided automatically.
  const withDefaults = { ...env, APP_ORIGIN: env.APP_ORIGIN || env.RENDER_EXTERNAL_URL || undefined };
  const cfg = schema.parse(withDefaults);
  if (cfg.NODE_ENV === 'production' && cfg.JWT_SECRET === 'dev-only-insecure-secret-change-me') {
    throw new Error('JWT_SECRET must be set to a long random value in production.');
  }
  if (cfg.NODE_ENV === 'production' && cfg.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production.');
  }
  return cfg;
}

export const list = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
