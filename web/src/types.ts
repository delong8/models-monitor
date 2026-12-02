export type ProviderKind = 'openai' | 'anthropic';

export type RequestType = 'chat' | 'model-list' | 'embedding' | 'rerank' | 'probe';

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
  responseHeaders?: Record<string, string>;
  responseBody?: string;
  responseTruncated?: boolean;
}

export interface HistoryResult extends TestResult {
  models?: string[];
}

export interface ProviderCheck {
  ok: boolean;
  checkedAt: string;
  latencyMs: number;
  status?: number;
  modelCount?: number;
  error?: string;
}

export interface ModelConfig {
  id: string;
  providerId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  lastTest?: TestResult;
}

export interface PublicProvider {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  createdAt: string;
  updatedAt: string;
  lastCheck?: ProviderCheck;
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

export interface RequestDetail {
  kind: ProviderKind;
  method: string;
  url: string;
  baseUrl: string;
  timeoutMs: number;
  headers: Record<string, string>;
  hasApiKey: boolean;
  model?: string;
  prompt?: string;
  maxTokens?: number;
  body?: Record<string, unknown>;
  rawBody?: string;
}

export interface TestRecord {
  id: string;
  type?: RequestType;
  providerId: string | null;
  providerName: string;
  model?: string;
  result: HistoryResult;
  request?: RequestDetail;
}

export interface ModelParam {
  name: string;
  note: string;
}

export type LimitSource = 'metadata' | 'inferred' | 'unknown';

export interface ModelCapabilities {
  text: boolean;
  image: boolean;
  audio: boolean;
  video: boolean;
  source: 'metadata' | 'inferred';
}

export interface ModelLimits {
  maxInputTokens: number | null;
  maxOutputTokens: number | null;
  contextWindow: number | null;
  sources: {
    maxInput: LimitSource;
    maxOutput: LimitSource;
    context: LimitSource;
  };
}

export type ReasoningKind = 'levels' | 'toggle' | 'budget' | 'always' | 'none' | 'unknown';

export interface ModelReasoning {
  supported: boolean;
  kind: ReasoningKind;
  levels: string[];
  parameter: string | null;
  source: LimitSource;
}

export interface ModelProfile {
  category: string;
  categoryLabel: string;
  interfacePath: string;
  contentTypes: string[];
  optionalParams: ModelParam[];
  capabilities: ModelCapabilities;
  limits: ModelLimits;
  reasoning: ModelReasoning;
  responseFields: string[];
  metadataProvided: boolean;
  notes: string[];
}

export interface ModelTypeSummary {
  category: string;
  label: string;
}

export interface ModelInfo {
  providerName: string;
  model: string;
  kind: ProviderKind;
  baseUrl: string;
  metadata: Record<string, unknown> | null;
  modelsCount: number;
  listOk: boolean;
  listError: string | null;
  profile: ModelProfile;
}

export interface ProvidersResponse {
  providers: PublicProvider[];
}

export interface HistoryResponse {
  history: TestRecord[];
  total: number;
}

export interface ProviderCheckResponse {
  check: ProviderCheck;
  models: string[];
  modelTypes: Record<string, ModelTypeSummary>;
  modelProfiles: Record<string, ModelProfile>;
  provider: PublicProvider | null;
}

export interface TestResponse {
  result: TestResult;
  request: RequestDetail | null;
  provider: PublicProvider | null;
}

export interface ModelInfoResponse {
  info: ModelInfo;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  models: number;
}

export interface AddModelResponse {
  model: ModelConfig;
  provider: PublicProvider;
  created: boolean;
}

export type ProbeId = 'baseline' | 'json' | 'tools' | 'image' | 'stream' | 'reasoning';

export interface DeepProbeResult {
  id: ProbeId;
  label: string;
  ok: boolean;
  supported: boolean | null;
  latencyMs: number;
  status?: number;
  detail?: string;
  skipped?: boolean;
  note?: string;
}

export interface DeepInfoResponse {
  model: string;
  providerName: string;
  probes: DeepProbeResult[];
}
