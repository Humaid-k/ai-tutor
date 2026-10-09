import { ProviderError } from './types.js';

export interface RetryOptions {
  retries: number;
  timeoutMs: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs `fn` with a per-attempt timeout and exponential backoff on retryable
 * provider errors. Honors Retry-After when the provider sends one (capped). */
export async function withRetry<T>(fn: (signal: AbortSignal) => Promise<T>, opts: RetryOptions): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;
  const base = opts.baseDelayMs ?? 500;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs);
    try {
      return await fn(ctrl.signal);
    } catch (e) {
      lastErr = e;
      if (!(e instanceof ProviderError) || !e.retryable || attempt === opts.retries) throw e;
      const backoff = base * 2 ** attempt + Math.random() * base;
      await sleep(Math.min(e.retryAfterMs ?? backoff, 20000));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}
