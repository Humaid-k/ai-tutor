import type { ProviderId } from '../../../shared/src/types.js';

export interface ProviderMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface GenerateRequest {
  model: string;
  system: string;
  messages: ProviderMessage[];
  maxTokens: number;
  /** When set, the adapter asks for JSON output. Adapters that support schema-
   * constrained output use the schema if STRUCTURED_OUTPUTS is enabled. */
  json?: { schema: Record<string, unknown> };
  signal?: AbortSignal;
  /** Opaque hints for the offline demo provider. Real providers ignore this. */
  meta?: Record<string, unknown>;
}

export interface GenerateResult {
  text: string;
  model: string;
  stopReason: string | null;
  usage?: { inputTokens?: number; outputTokens?: number };
}

export interface ModelCapabilities {
  /** Rough context window in tokens. Used to budget history and documents. */
  contextTokens: number;
  jsonMode: 'schema' | 'json' | 'prompt';
}

export interface ChatProvider {
  id: ProviderId;
  label: string;
  /** True when credentials / base URL are present. */
  isConfigured(): boolean;
  defaultModel(): string;
  /** Models from configuration; `discoverModels` may extend this live. */
  configuredModels(): string[];
  discoverModels?(): Promise<string[]>;
  capabilities(model: string): ModelCapabilities;
  generate(req: GenerateRequest): Promise<GenerateResult>;
}

export type ProviderErrorKind =
  | 'not_configured'
  | 'auth'
  | 'rate_limit'
  | 'timeout'
  | 'network'
  | 'unavailable'
  | 'model_not_found'
  | 'bad_request'
  | 'context_too_long'
  | 'refusal'
  | 'bad_output';

export class ProviderError extends Error {
  constructor(
    public provider: ProviderId,
    public kind: ProviderErrorKind,
    message: string,
    public retryAfterMs?: number,
    public status?: number,
  ) {
    super(message);
  }
  get retryable(): boolean {
    return ['rate_limit', 'timeout', 'network', 'unavailable', 'bad_output'].includes(this.kind);
  }
}

/** Maps an HTTP status to a provider-neutral error kind. */
export function kindFromStatus(status: number | undefined): ProviderErrorKind {
  if (status === undefined) return 'network';
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'model_not_found';
  if (status === 408) return 'timeout';
  if (status === 413) return 'context_too_long';
  if (status === 429) return 'rate_limit';
  if (status >= 500) return 'unavailable';
  return 'bad_request';
}

export function retryAfterFromHeaders(get: (name: string) => string | null | undefined): number | undefined {
  const ms = get('retry-after-ms');
  if (ms && !Number.isNaN(Number(ms))) return Number(ms);
  const s = get('retry-after');
  if (!s) return undefined;
  if (!Number.isNaN(Number(s))) return Number(s) * 1000;
  const date = Date.parse(s);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

/** Human-readable explanations, safe to show learners (no secrets). */
export function describeProviderError(e: ProviderError): string {
  switch (e.kind) {
    case 'not_configured':
      return `${e.provider} is not configured on the server. An administrator needs to add its API key or URL.`;
    case 'auth':
      return `${e.provider} rejected the server's credentials. An administrator should check the API key.`;
    case 'rate_limit':
      return `${e.provider} is rate-limiting requests. Please wait a moment and retry, or switch provider.`;
    case 'timeout':
      return `${e.provider} took too long to respond. Retry, or choose a faster model.`;
    case 'network':
      return `Could not reach ${e.provider}. Check the network or the provider URL.`;
    case 'unavailable':
      return `${e.provider} is temporarily unavailable. Retry shortly or switch provider.`;
    case 'model_not_found':
      return `The selected model is not available on ${e.provider}. Choose another model.`;
    case 'context_too_long':
      return `The conversation is too long for this model. Start a new session or choose a model with a larger context.`;
    case 'refusal':
      return `The model declined to answer this request. Try rephrasing.`;
    case 'bad_output':
      return `The model returned a response the tutor could not read. Please retry.`;
    default:
      return `The AI provider rejected the request (${e.message}).`;
  }
}
