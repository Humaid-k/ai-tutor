import { ApiError, GoogleGenAI } from '@google/genai';
import type { Config } from '../config.js';
import { list } from '../config.js';
import {
  ProviderError,
  kindFromStatus,
  type ChatProvider,
  type GenerateRequest,
  type GenerateResult,
} from './types.js';

export class GeminiProvider implements ChatProvider {
  id = 'gemini' as const;
  label = 'Google Gemini';
  private client: GoogleGenAI | null = null;

  constructor(private cfg: Config) {}

  isConfigured() {
    return Boolean(this.cfg.GEMINI_API_KEY);
  }
  defaultModel() {
    return this.cfg.GEMINI_DEFAULT_MODEL;
  }
  configuredModels() {
    const m = list(this.cfg.GEMINI_MODELS);
    return m.length ? m : [this.defaultModel()];
  }
  capabilities(_model: string) {
    return {
      contextTokens: 1_000_000,
      jsonMode: this.cfg.STRUCTURED_OUTPUTS ? ('schema' as const) : ('json' as const),
    };
  }

  private sdk(): GoogleGenAI {
    if (!this.cfg.GEMINI_API_KEY) throw new ProviderError('gemini', 'not_configured', 'GEMINI_API_KEY missing');
    this.client ??= new GoogleGenAI({
      apiKey: this.cfg.GEMINI_API_KEY,
      ...(this.cfg.GEMINI_BASE_URL ? { httpOptions: { baseUrl: this.cfg.GEMINI_BASE_URL } } : {}),
    });
    return this.client;
  }

  async discoverModels(): Promise<string[]> {
    const out: string[] = [];
    const pager = await this.sdk().models.list();
    for await (const m of pager) if (m.name) out.push(m.name.replace(/^models\//, ''));
    return out;
  }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const ai = this.sdk();
    try {
      const r = await ai.models.generateContent({
        model: req.model,
        // Gemini uses "model" instead of "assistant" for prior turns.
        contents: req.messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        config: {
          systemInstruction: req.system,
          maxOutputTokens: req.maxTokens,
          abortSignal: req.signal,
          ...(req.json ? { responseMimeType: 'application/json' } : {}),
          ...(req.json && this.cfg.STRUCTURED_OUTPUTS ? { responseJsonSchema: req.json.schema } : {}),
        },
      });
      if (r.promptFeedback?.blockReason) {
        throw new ProviderError('gemini', 'refusal', `Blocked: ${r.promptFeedback.blockReason}`);
      }
      const finish = r.candidates?.[0]?.finishReason ?? null;
      if (finish === 'SAFETY' || finish === 'PROHIBITED_CONTENT') {
        throw new ProviderError('gemini', 'refusal', `Blocked: ${finish}`);
      }
      return {
        text: (r.text ?? '').trim(),
        model: r.modelVersion ?? req.model,
        stopReason: finish,
        usage: {
          inputTokens: r.usageMetadata?.promptTokenCount,
          outputTokens: r.usageMetadata?.candidatesTokenCount,
        },
      };
    } catch (e) {
      throw this.normalise(e, req.signal);
    }
  }

  private normalise(e: unknown, signal?: AbortSignal): ProviderError {
    if (e instanceof ProviderError) return e;
    if (signal?.aborted) return new ProviderError('gemini', 'timeout', 'Request timed out');
    if (e instanceof ApiError) return new ProviderError('gemini', kindFromStatus(e.status), e.message, undefined, e.status);
    return new ProviderError('gemini', 'network', e instanceof Error ? e.message : String(e));
  }
}
