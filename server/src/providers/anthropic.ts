import Anthropic from '@anthropic-ai/sdk';
import type { Config } from '../config.js';
import { list } from '../config.js';
import {
  ProviderError,
  kindFromStatus,
  type ChatProvider,
  type GenerateRequest,
  type GenerateResult,
} from './types.js';

// Models that accept the server-side refusal fallback in its "default" form.
const FALLBACK_MODELS = new Set(['claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);
// Models that accept `output_config.effort`.
const EFFORT_MODELS = /^claude-(fable|mythos|opus-5|opus-4-[5-9]|sonnet-5|haiku-5|sonnet-4-6|opus-4-6)/;

export class AnthropicProvider implements ChatProvider {
  id = 'anthropic' as const;
  label = 'Anthropic Claude';
  private client: Anthropic | null = null;

  constructor(private cfg: Config) {}

  isConfigured() {
    return Boolean(this.cfg.ANTHROPIC_API_KEY);
  }
  defaultModel() {
    return this.cfg.ANTHROPIC_DEFAULT_MODEL;
  }
  configuredModels() {
    return list(this.cfg.ANTHROPIC_MODELS);
  }
  capabilities(model: string) {
    return {
      contextTokens: model.startsWith('claude-haiku-4') ? 200_000 : 1_000_000,
      jsonMode: this.cfg.STRUCTURED_OUTPUTS ? ('schema' as const) : ('prompt' as const),
    };
  }

  private sdk(): Anthropic {
    if (!this.cfg.ANTHROPIC_API_KEY) throw new ProviderError('anthropic', 'not_configured', 'ANTHROPIC_API_KEY missing');
    // Retries are handled by our provider-neutral retry wrapper.
    this.client ??= new Anthropic({
      apiKey: this.cfg.ANTHROPIC_API_KEY,
      baseURL: this.cfg.ANTHROPIC_BASE_URL || undefined,
      maxRetries: 0,
    });
    return this.client;
  }

  async discoverModels(): Promise<string[]> {
    const out: string[] = [];
    for await (const m of this.sdk().models.list({ limit: 100 })) out.push(m.id);
    return out;
  }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const client = this.sdk();
    const useFallback = this.cfg.ANTHROPIC_REFUSAL_FALLBACK && FALLBACK_MODELS.has(req.model);
    const outputConfig: Anthropic.Beta.BetaOutputConfig = {};
    if (EFFORT_MODELS.test(req.model)) outputConfig.effort = this.cfg.ANTHROPIC_EFFORT;
    if (req.json && this.cfg.STRUCTURED_OUTPUTS) outputConfig.format = { type: 'json_schema', schema: req.json.schema };

    try {
      const response = await client.beta.messages.create(
        {
          model: req.model,
          max_tokens: req.maxTokens,
          system: req.system,
          messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
          ...(Object.keys(outputConfig).length ? { output_config: outputConfig } : {}),
          ...(useFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
        },
        { signal: req.signal },
      );
      if (response.stop_reason === 'refusal') {
        throw new ProviderError('anthropic', 'refusal', 'The model declined this request.');
      }
      const text = response.content
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('')
        .trim();
      return {
        text,
        model: response.model,
        stopReason: response.stop_reason ?? null,
        usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
      };
    } catch (e) {
      throw this.normalise(e);
    }
  }

  private normalise(e: unknown): ProviderError {
    if (e instanceof ProviderError) return e;
    if (e instanceof Anthropic.APIUserAbortError) return new ProviderError('anthropic', 'timeout', 'Request timed out');
    if (e instanceof Anthropic.APIConnectionTimeoutError)
      return new ProviderError('anthropic', 'timeout', 'Request timed out');
    if (e instanceof Anthropic.APIConnectionError) return new ProviderError('anthropic', 'network', e.message);
    if (e instanceof Anthropic.APIError) {
      const retryAfter = e.headers?.get('retry-after');
      return new ProviderError(
        'anthropic',
        // 529 = overloaded
        kindFromStatus(e.status),
        e.message,
        retryAfter ? Number(retryAfter) * 1000 : undefined,
        e.status,
      );
    }
    return new ProviderError('anthropic', 'network', e instanceof Error ? e.message : String(e));
  }
}
