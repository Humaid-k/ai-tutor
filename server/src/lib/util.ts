import { randomUUID } from 'node:crypto';

export const uid = () => randomUUID();
let lastTs = 0;
/** Monotonic ISO timestamp so rows written in the same millisecond keep order. */
export const now = () => {
  lastTs = Math.max(Date.now(), lastTs + 1);
  return new Date(lastTs).toISOString();
};

export function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: { retryable?: boolean; retryAfterMs?: number } = {},
  ) {
    super(message);
  }
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
