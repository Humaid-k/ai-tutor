import OpenAI from 'openai';
import type { Config } from '../config.js';
import { list } from '../config.js';
import {
  ProviderError,
  kindFromStatus,
  type ChatProvider,
  type GenerateRequest,
  type GenerateResult,
} from './types.js';

/** OpenAI Chat Completions adapter. Setting OPENAI_BASE_URL points it at any
 * OpenAI-compatible server (vLLM, LM Studio, OpenRouter, Ollama's /v1, ...). */
export class OpenAIProvider implements ChatProvider {
  id = 'openai' as const;
  label = 'OpenAI (or compatible)';
  private client: OpenAI | null = null;

  constructor(private cfg: Config) {}

  isConfigured() {
    return Boolean(this.cfg.OPENAI_API_KEY);
  }
  defaultModel() {
    return this.cfg.OPENAI_DEFAULT_MODEL;
  }
  configuredModels() {
    const m = list(this.cfg.OPENAI_MODELS);
    return m.length ? m : [this.defaultModel()];
  }
  capabilities(_model: string) {
    return {
      contextTokens: 128_000,
      jsonMode: this.cfg.STRUCTURED_OUTPUTS ? ('schema' as const) : ('json' as const),
    };
  }

  private sdk(): OpenAI {
    if (!this.cfg.OPENAI_API_KEY) throw new ProviderError('openai', 'not_configured', 'OPENAI_API_KEY missing');
    this.client ??= new OpenAI({
      apiKey: this.cfg.OPENAI_API_KEY,
      baseURL: this.cfg.OPENAI_BASE_URL || undefined,
      maxRetries: 0,
    });
    return this.client;
  }

  async discoverModels(): Promise<string[]> {
    const out: string[] = [];
    for await (const m of this.sdk().models.list()) out.push(m.id);
    return out;
  }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const client = this.sdk();
    const responseFormat = req.json
      ? this.cfg.STRUCTURED_OUTPUTS
        ? ({
            type: 'json_schema',
            json_schema: { name: 'tutor_turn', schema: req.json.schema },
          } as const)
        : ({ type: 'json_object' } as const)
      : undefined;
    try {
      const r = await client.chat.completions.create(
        {
          model: req.model,
          max_completion_tokens: req.maxTokens,
          messages: [{ role: 'system', content: req.system }, ...req.messages],
          ...(responseFormat ? { response_format: responseFormat } : {}),
        },
        { signal: req.signal },
      );
      const choice = r.choices[0];
      if (choice?.message?.refusal) throw new ProviderError('openai', 'refusal', choice.message.refusal);
      return {
        text: (choice?.message?.content ?? '').trim(),
        model: r.model,
        stopReason: choice?.finish_reason ?? null,
        usage: { inputTokens: r.usage?.prompt_tokens, outputTokens: r.usage?.completion_tokens },
      };
    } catch (e) {
      throw this.normalise(e);
    }
  }

  private normalise(e: unknown): ProviderError {
    if (e instanceof ProviderError) return e;
    if (e instanceof OpenAI.APIUserAbortError) return new ProviderError('openai', 'timeout', 'Request timed out');
    if (e instanceof OpenAI.APIConnectionTimeoutError) return new ProviderError('openai', 'timeout', 'Request timed out');
    if (e instanceof OpenAI.APIConnectionError) return new ProviderError('openai', 'network', e.message);
    if (e instanceof OpenAI.APIError) {
      const ra = e.headers?.get?.('retry-after');
      let kind = kindFromStatus(e.status);
      if (e.code === 'context_length_exceeded') kind = 'context_too_long';
      return new ProviderError('openai', kind, e.message, ra ? Number(ra) * 1000 : undefined, e.status);
    }
    return new ProviderError('openai', 'network', e instanceof Error ? e.message : String(e));
  }
}
