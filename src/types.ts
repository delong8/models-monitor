export type ProviderKind = 'openai' | 'anthropic';

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
}

export interface TestResult {
  ok: boolean;
  testedAt: string;
  latencyMs: number;
  status?: number;
  model?: string;
  reply?: string;
  usage?: TokenUsage;
  error?: string;
  /** Raw response headers as returned by the provider. */
  responseHeaders?: Record<string, string>;
  /** Raw response body; truncated at the server's size limit. */
  responseBody?: string;
  responseTruncated?: boolean;
}

export interface ModelListResult {
  ok: boolean;
  fetchedAt: string;
  latencyMs: number;
  status?: number;
  models: string[];
  error?: string;
  /** Raw response headers as returned by the provider. */
  responseHeaders?: Record<string, string>;
  /** Raw response body; truncated at the server's size limit. */
  responseBody?: string;
  responseTruncated?: boolean;
}

export interface ProviderCheck {
  ok: boolean;
  checkedAt: string;
  latencyMs: number;
  status?: number;
  modelCount?: number;
  error?: string;
}

/** A model exposed by a provider. Created when the user selects or tests it. */
export interface ModelConfig {
  id: string;
  providerId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  lastTest?: TestResult;
}

export interface Provider {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  apiKey: string;
  createdAt: string;
  updatedAt: string;
  lastCheck?: ProviderCheck;
}

/** A provider as exposed to the browser: the key itself never leaves the server. */
export interface PublicProvider extends Omit<Provider, 'apiKey'> {
  apiKeyMasked: string;
  hasApiKey: boolean;
  models: ModelConfig[];
}

export interface ProviderInput {
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  apiKey?: string;
}

export interface ImportProviderInput extends ProviderInput {
  models: string[];
}

/** Every outbound request made to a provider is kept in history. */
export type RequestType = 'chat' | 'model-list' | 'embedding' | 'rerank' | 'probe';

/** Chat results and model-list results share these fields. */
export interface HistoryResult extends TestResult {
  /** Present for model-list requests. */
  models?: string[];
}

export interface TestRecord {
  id: string;
  /** Absent on records written by older versions (always chat requests). */
  type?: RequestType;
  providerId: string | null;
  providerName: string;
  /** Only for chat requests. */
  model?: string;
  result: HistoryResult;
  /** Absent on records written by older versions. */
  request?: RequestDetail;
}

/** Everything that was sent upstream, with credentials masked. */
export interface RequestDetail {
  kind: ProviderKind;
  method: string;
  url: string;
  baseUrl: string;
  timeoutMs: number;
  headers: Record<string, string>;
  hasApiKey: boolean;
  /** Chat-only. */
  model?: string;
  prompt?: string;
  maxTokens?: number;
  body?: Record<string, unknown>;
  /** Exact request body string that was sent upstream (chat-only). */
  rawBody?: string;
}
