import type { ProviderId, ProviderInfo } from '../../../shared/src/types.js';
import type { Config } from '../config.js';
import { list } from '../config.js';
import type { Database } from '../db/index.js';
import { now, parseJson } from '../lib/util.js';
import { AnthropicProvider } from './anthropic.js';
import { GeminiProvider } from './gemini.js';
import { MockProvider } from './mock.js';
import { OllamaProvider } from './ollama.js';
import { OpenAIProvider } from './openai.js';
import { withRetry } from './retry.js';
import { ProviderError, type ChatProvider, type GenerateRequest, type GenerateResult } from './types.js';

const NOTES: Record<ProviderId, string> = {
  anthropic: 'Claude models. Strong at step-by-step explanation and JSON-following. Refusal fallback enabled where supported.',
  openai: 'OpenAI or any OpenAI-compatible server (set OPENAI_BASE_URL). JSON mode used for structured replies.',
  gemini: 'Google Gemini. Large context; JSON response mode used for structured replies.',
  ollama: 'Runs locally, no data leaves your server. Small models may follow the tutoring format less reliably.',
  mock: 'Offline demo with three sample lessons. No AI model is used.',
};

export class ProviderRegistry {
  readonly providers: Map<ProviderId, ChatProvider>;

  constructor(
    private cfg: Config,
    private db: Database,
    overrides: Partial<Record<ProviderId, ChatProvider>> = {},
  ) {
    const all: ChatProvider[] = [
      overrides.anthropic ?? new AnthropicProvider(cfg),
      overrides.openai ?? new OpenAIProvider(cfg),
      overrides.gemini ?? new GeminiProvider(cfg),
      overrides.ollama ?? new OllamaProvider(cfg),
      overrides.mock ?? new MockProvider(),
    ];
    this.providers = new Map(all.map((p) => [p.id, p]));
  }

  get(id: ProviderId): ChatProvider {
    const p = this.providers.get(id);
    if (!p) throw new ProviderError(id, 'not_configured', `Unknown provider ${id}`);
    return p;
  }

  private async settings() {
    const rows = await this.db.selectFrom('provider_settings').selectAll().execute();
    return new Map(rows.map((r) => [r.provider as ProviderId, r]));
  }

  async info(): Promise<ProviderInfo[]> {
    const settings = await this.settings();
    const envEnabled = new Set(list(this.cfg.ENABLED_PROVIDERS));
    return [...this.providers.values()].map((p) => {
      const s = settings.get(p.id);
      const models = parseJson<string[] | null>(s?.models_json, null) ?? p.configuredModels();
      return {
        id: p.id,
        label: p.label,
        enabled: s ? s.enabled === 1 : envEnabled.has(p.id),
        configured: p.isConfigured(),
        defaultModel: s?.default_model ?? p.defaultModel(),
        models,
        notes: NOTES[p.id],
      };
    });
  }

  async updateSettings(id: ProviderId, patch: { enabled?: boolean; defaultModel?: string; models?: string[] }) {
    const current = (await this.info()).find((p) => p.id === id);
    if (!current) throw new ProviderError(id, 'not_configured', 'Unknown provider');
    const row = {
      provider: id,
      enabled: (patch.enabled ?? current.enabled) ? 1 : 0,
      default_model: patch.defaultModel ?? current.defaultModel,
      models_json: JSON.stringify(patch.models ?? current.models),
      updated_at: now(),
    };
    await this.db
      .insertInto('provider_settings')
      .values(row)
      .onConflict((oc) => oc.column('provider').doUpdateSet(row))
      .execute();
  }

  /** Resolves a usable provider/model, falling back to the server default and
   * finally to the offline demo so the app always works. */
  async resolve(preferred?: { provider?: ProviderId | null; model?: string | null }) {
    const infos = await this.info();
    const usable = (id: ProviderId | null | undefined) => {
      const i = infos.find((x) => x.id === id);
      return i && i.enabled && i.configured ? i : null;
    };
    const chosen = usable(preferred?.provider) ?? usable(this.cfg.DEFAULT_PROVIDER) ?? infos.find((i) => i.enabled && i.configured) ?? infos.find((i) => i.id === 'mock')!;
    const model = preferred?.model && chosen.id === preferred.provider && chosen.models.includes(preferred.model) ? preferred.model : chosen.defaultModel;
    return { provider: chosen.id, model };
  }

  async assertUsable(id: ProviderId) {
    const i = (await this.info()).find((x) => x.id === id);
    if (!i || !i.enabled) throw new ProviderError(id, 'not_configured', `${id} is disabled by the administrator.`);
    if (!i.configured) throw new ProviderError(id, 'not_configured', `${id} is not configured.`);
  }

  async generate(id: ProviderId, req: Omit<GenerateRequest, 'signal'>): Promise<GenerateResult> {
    await this.assertUsable(id);
    const p = this.get(id);
    return withRetry((signal) => p.generate({ ...req, signal }), {
      retries: this.cfg.AI_MAX_RETRIES,
      timeoutMs: this.cfg.AI_TIMEOUT_MS,
      baseDelayMs: this.cfg.NODE_ENV === 'test' ? 1 : 500,
    });
  }
}
