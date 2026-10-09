import type { Config } from '../config.js';
import { list } from '../config.js';
import {
  ProviderError,
  kindFromStatus,
  retryAfterFromHeaders,
  type ChatProvider,
  type GenerateRequest,
  type GenerateResult,
} from './types.js';

/** Local models through Ollama's native REST API (https://ollama.com). */
export class OllamaProvider implements ChatProvider {
  id = 'ollama' as const;
  label = 'Local model (Ollama)';

  constructor(private cfg: Config) {}

  private base() {
    if (!this.cfg.OLLAMA_BASE_URL) throw new ProviderError('ollama', 'not_configured', 'OLLAMA_BASE_URL missing');
    return this.cfg.OLLAMA_BASE_URL.replace(/\/$/, '');
  }

  isConfigured() {
    return Boolean(this.cfg.OLLAMA_BASE_URL);
  }
  defaultModel() {
    return this.cfg.OLLAMA_DEFAULT_MODEL;
  }
  configuredModels() {
    const m = list(this.cfg.OLLAMA_MODELS);
    return m.length ? m : [this.defaultModel()];
  }
  capabilities(_model: string) {
    // Local models vary widely; assume a small window and budget accordingly.
    return { contextTokens: 8_000, jsonMode: this.cfg.STRUCTURED_OUTPUTS ? ('schema' as const) : ('json' as const) };
  }

  async discoverModels(): Promise<string[]> {
    const r = await this.request('/api/tags', undefined, undefined);
    const body = (await r.json()) as { models?: { name: string }[] };
    return (body.models ?? []).map((m) => m.name);
  }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const r = await this.request(
      '/api/chat',
      {
        model: req.model,
        stream: false,
        messages: [{ role: 'system', content: req.system }, ...req.messages],
        options: { num_predict: req.maxTokens },
        ...(req.json ? { format: this.cfg.STRUCTURED_OUTPUTS ? req.json.schema : 'json' } : {}),
      },
      req.signal,
    );
    const body = (await r.json()) as {
      model?: string;
      message?: { content?: string };
      done_reason?: string;
      prompt_eval_count?: number;
      eval_count?: number;
    };
    return {
      text: (body.message?.content ?? '').trim(),
      model: body.model ?? req.model,
      stopReason: body.done_reason ?? null,
      usage: { inputTokens: body.prompt_eval_count, outputTokens: body.eval_count },
    };
  }

  private async request(path: string, body: unknown, signal: AbortSignal | undefined): Promise<Response> {
    let r: Response;
    try {
      r = await fetch(this.base() + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      if (signal?.aborted) throw new ProviderError('ollama', 'timeout', 'Request timed out');
      throw new ProviderError('ollama', 'network', e instanceof Error ? e.message : String(e));
    }
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      const kind = r.status === 404 ? 'model_not_found' : kindFromStatus(r.status);
      throw new ProviderError('ollama', kind, text.slice(0, 300) || r.statusText, retryAfterFromHeaders((h) => r.headers.get(h)), r.status);
    }
    return r;
  }
}
