// Exercises each provider adapter against a local fake HTTP server that speaks
// the vendor's wire format. This verifies request shape, response parsing and
// error mapping. It does NOT prove compatibility with the live vendor APIs.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { AnthropicProvider } from '../src/providers/anthropic.js';
import { GeminiProvider } from '../src/providers/gemini.js';
import { OllamaProvider } from '../src/providers/ollama.js';
import { OpenAIProvider } from '../src/providers/openai.js';
import { withRetry } from '../src/providers/retry.js';
import { ProviderError } from '../src/providers/types.js';

interface Captured {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: any;
}
type Handler = (req: Captured) => { status: number; body: unknown; headers?: Record<string, string>; delayMs?: number };

let server: http.Server;
let base = '';
let handler: Handler;
let seen: Captured[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const cap: Captured = { method: req.method!, url: req.url!, headers: req.headers, body: raw ? JSON.parse(raw) : null };
      seen.push(cap);
      const out = handler(cap);
      setTimeout(() => {
        if (res.destroyed) return;
        res.writeHead(out.status, { 'content-type': 'application/json', ...(out.headers ?? {}) });
        res.end(JSON.stringify(out.body));
      }, out.delayMs ?? 0);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});
beforeEach(() => {
  seen = [];
});

const cfg = () =>
  loadConfig({
    NODE_ENV: 'test',
    ANTHROPIC_API_KEY: 'sk-test',
    ANTHROPIC_BASE_URL: base,
    OPENAI_API_KEY: 'sk-test',
    OPENAI_BASE_URL: `${base}/v1`,
    GEMINI_API_KEY: 'g-test',
    GEMINI_BASE_URL: base,
    OLLAMA_BASE_URL: base,
  } as NodeJS.ProcessEnv);

const req = { model: 'm', system: 'SYS', messages: [{ role: 'user' as const, content: 'hello' }], maxTokens: 100, json: { schema: { type: 'object' } } };

describe('Anthropic adapter', () => {
  it('sends a Messages API request and parses text blocks', async () => {
    handler = () => ({
      status: 200,
      body: {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'text', text: '{"message":"hi"}' }],
        stop_reason: 'end_turn',
        usage: { input_tokens: 10, output_tokens: 5 },
      },
    });
    const p = new AnthropicProvider(cfg());
    const r = await p.generate({ ...req, model: 'claude-opus-5-5' });
    expect(r.text).toBe('{"message":"hi"}');
    const c = seen[0];
    expect(c.url).toMatch(/\/v1\/messages/);
    expect(c.headers['x-api-key']).toBe('sk-test');
    expect(c.headers['anthropic-version']).toBeTruthy();
    expect(c.headers['anthropic-beta']).toContain('server-side-fallback-2026-07-01');
    expect(c.body.system).toBe('SYS');
    expect(c.body.max_tokens).toBe(100);
    expect(c.body.fallbacks).toBe('default');
    expect(c.body.output_config.effort).toBe('medium');
    expect(c.body.output_config.format).toBeUndefined(); // structured outputs off by default
  });

  it('maps refusals, auth errors and rate limits', async () => {
    const p = new AnthropicProvider(cfg());
    handler = () => ({
      status: 200,
      body: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: 'refusal', usage: { input_tokens: 1, output_tokens: 0 } },
    });
    await expect(p.generate(req)).rejects.toMatchObject({ kind: 'refusal' });
    handler = () => ({ status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'bad key' } } });
    await expect(p.generate(req)).rejects.toMatchObject({ kind: 'auth', retryable: false });
    handler = () => ({ status: 429, headers: { 'retry-after': '2' }, body: { type: 'error', error: { type: 'rate_limit_error', message: 'slow' } } });
    await expect(p.generate(req)).rejects.toMatchObject({ kind: 'rate_limit', retryAfterMs: 2000, retryable: true });
    handler = () => ({ status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'busy' } } });
    await expect(p.generate(req)).rejects.toMatchObject({ kind: 'unavailable' });
  });

  it('is not configured without a key', () => {
    const p = new AnthropicProvider(loadConfig({ NODE_ENV: 'test' } as NodeJS.ProcessEnv));
    expect(p.isConfigured()).toBe(false);
  });
});

describe('OpenAI adapter', () => {
  it('sends chat completions with JSON mode', async () => {
    handler = () => ({
      status: 200,
      body: {
        id: 'c1',
        object: 'chat.completion',
        model: 'gpt-x',
        choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: '{"message":"ok"}' } }],
        usage: { prompt_tokens: 3, completion_tokens: 2 },
      },
    });
    const r = await new OpenAIProvider(cfg()).generate(req);
    expect(r.text).toBe('{"message":"ok"}');
    const c = seen[0];
    expect(c.url).toBe('/v1/chat/completions');
    expect(c.headers.authorization).toBe('Bearer sk-test');
    expect(c.body.messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(c.body.response_format).toEqual({ type: 'json_object' });
  });

  it('maps server errors as retryable', async () => {
    handler = () => ({ status: 503, body: { error: { message: 'down' } } });
    await expect(new OpenAIProvider(cfg()).generate(req)).rejects.toMatchObject({ kind: 'unavailable', retryable: true });
  });
});

describe('Gemini adapter', () => {
  it('sends generateContent with system instruction and JSON mime type', async () => {
    handler = () => ({
      status: 200,
      body: {
        candidates: [{ content: { role: 'model', parts: [{ text: '{"message":"g"}' }] }, finishReason: 'STOP' }],
        usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2 },
        modelVersion: 'gemini-test',
      },
    });
    const r = await new GeminiProvider(cfg()).generate({ ...req, messages: [...req.messages, { role: 'assistant', content: 'prev' }, { role: 'user', content: 'again' }] });
    expect(r.text).toBe('{"message":"g"}');
    const c = seen[0];
    expect(c.url).toMatch(/models\/m:generateContent/);
    expect(c.body.contents.map((x: any) => x.role)).toEqual(['user', 'model', 'user']);
    expect(JSON.stringify(c.body.systemInstruction)).toContain('SYS');
    expect(c.body.generationConfig.responseMimeType).toBe('application/json');
  });

  it('treats safety blocks as refusals', async () => {
    handler = () => ({ status: 200, body: { candidates: [{ content: { parts: [] }, finishReason: 'SAFETY' }] } });
    await expect(new GeminiProvider(cfg()).generate(req)).rejects.toMatchObject({ kind: 'refusal' });
  });

  it('maps HTTP errors', async () => {
    handler = () => ({ status: 403, body: { error: { code: 403, message: 'denied', status: 'PERMISSION_DENIED' } } });
    await expect(new GeminiProvider(cfg()).generate(req)).rejects.toMatchObject({ kind: 'auth' });
  });
});

describe('Ollama adapter', () => {
  it('calls /api/chat without streaming and requests JSON', async () => {
    handler = () => ({ status: 200, body: { model: 'llama3.1', message: { role: 'assistant', content: '{"message":"local"}' }, done_reason: 'stop' } });
    const r = await new OllamaProvider(cfg()).generate(req);
    expect(r.text).toBe('{"message":"local"}');
    expect(seen[0].url).toBe('/api/chat');
    expect(seen[0].body.stream).toBe(false);
    expect(seen[0].body.format).toBe('json');
  });

  it('reports a missing model and unreachable servers', async () => {
    handler = () => ({ status: 404, body: { error: 'model not found' } });
    await expect(new OllamaProvider(cfg()).generate(req)).rejects.toMatchObject({ kind: 'model_not_found' });
    const off = new OllamaProvider(loadConfig({ NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' } as NodeJS.ProcessEnv));
    await expect(off.generate(req)).rejects.toMatchObject({ kind: 'network' });
  });

  it('times out slow responses through the retry wrapper', async () => {
    handler = () => ({ status: 200, body: {}, delayMs: 500 });
    const p = new OllamaProvider(cfg());
    await expect(withRetry((signal) => p.generate({ ...req, signal }), { retries: 0, timeoutMs: 50 })).rejects.toMatchObject({ kind: 'timeout' });
  });
});

describe('retry wrapper', () => {
  it('retries retryable errors, honouring Retry-After, then succeeds', async () => {
    const delays: number[] = [];
    let n = 0;
    const out = await withRetry(
      async () => {
        n++;
        if (n < 3) throw new ProviderError('openai', 'rate_limit', 'slow', 1234);
        return 'done';
      },
      { retries: 3, timeoutMs: 1000, sleep: async (ms) => void delays.push(ms) },
    );
    expect(out).toBe('done');
    expect(delays).toEqual([1234, 1234]);
  });

  it('does not retry non-retryable errors', async () => {
    let n = 0;
    await expect(
      withRetry(
        async () => {
          n++;
          throw new ProviderError('openai', 'auth', 'no');
        },
        { retries: 3, timeoutMs: 1000, sleep: async () => {} },
      ),
    ).rejects.toBeInstanceOf(ProviderError);
    expect(n).toBe(1);
  });
});
