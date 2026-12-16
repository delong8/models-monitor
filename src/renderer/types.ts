export type ProviderKind = 'openai' | 'openai-responses' | 'anthropic';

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

export type McpTransport = 'stdio' | 'sse' | 'http';

export interface McpServerConfig {
  id: string;
  name: string;
  description: string;
  transport: McpTransport;
  command: string;
  args: string[];
  env: Record<string, string>;
  url: string;
  headers: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface McpServerInput {
  name: string;
  description: string;
  transport: McpTransport;
  command: string;
  args: string[];
  env: Record<string, string>;
  url: string;
  headers: Record<string, string>;
}

export interface McpServersResponse {
  servers: McpServerConfig[];
}

export interface McpImportResult {
  imported: number;
  skipped: number;
}

export interface McpHandshake {
  ok: boolean;
  protocolVersion?: string;
  sessionId?: string;
  serverInfo?: unknown;
  error?: string;
}

export interface McpCallRequestDetail {
  transport: McpTransport;
  httpMethod?: string;
  url?: string;
  command?: string;
  args?: string[];
  headers?: Record<string, string>;
  body?: unknown;
  rawBody?: string;
}

export interface McpCallRecord {
  id: string;
  mcpServerId: string;
  mcpServerName: string;
  ok: boolean;
  testedAt: string;
  latencyMs: number;
  method: string;
  status?: number;
  result?: unknown;
  error?: string;
  request: McpCallRequestDetail;
  responseHeaders?: Record<string, string>;
  responseBody?: string;
  responseTruncated?: boolean;
  handshake?: McpHandshake;
}

export interface McpTestResponse {
  record: McpCallRecord;
}

export interface PiAgentMacroPrompt {
  id: string;
  title: string;
  prompt: string;
}

export interface PiAgentConfig {
  providerId: string | null;
  model: string;
  mcpServerIds: string[];
  systemPrompt: string;
  macroPrompts: PiAgentMacroPrompt[];
}

export interface PiAgentSettingsResponse {
  config: PiAgentConfig;
}

export interface PiAgentHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type PiAgentStreamEvent =
  | { type: 'status'; stage: 'mcp' }
  | { type: 'warning'; message: string }
  | { type: 'text_delta'; delta: string }
  | {
      type: 'tool_start';
      callId: string;
      name: string;
      label: string;
      serverName: string;
    }
  | {
      type: 'tool_end';
      callId: string;
      name: string;
      ok: boolean;
      durationMs?: number;
      message?: string;
    }
  | {
      type: 'done';
      text: string;
      usage?: { input: number; output: number; total: number };
    }
  | { type: 'error'; message: string };

export interface McpHistoryResponse {
  history: McpCallRecord[];
  total: number;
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

export type LimitSource = 'metadata' | 'catalog' | 'inferred' | 'unknown';

export interface ModelCapabilities {
  chat: boolean;
  text: boolean;
  image: boolean;
  audio: boolean;
  video: boolean;
  json: boolean | null;
  source: 'metadata' | 'catalog' | 'inferred';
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
  catalog: ModelCatalogRef | null;
  configNotes: string[];
  notes: string[];
}

export interface ModelCatalogRef {
  id: string;
  vendor: string;
  family: string;
  matchedName: string;
  matchKind: 'canonical' | 'alias' | 'pattern';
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

/** Latest deep-identification run for one model in the current session. */
export interface DeepProbeRun {
  testedAt: string;
  probes: DeepProbeResult[];
}
export type PiAgentHttpState = 'streaming' | 'done' | 'error';

export interface PiAgentHttpSummary {
  id: string;
  startedAt: string;
  method: string;
  url: string;
  status?: number;
  statusText?: string;
  state: PiAgentHttpState;
  requestChars: number;
  responseChars: number;
  durationMs?: number;
  error?: string;
}

export interface PiAgentHttpRecord extends PiAgentHttpSummary {
  requestHeaders: Record<string, string>;
  requestBody: string;
  requestBodyTruncated: boolean;
  responseHeaders?: Record<string, string>;
  responseBody: string;
  responseBodyTruncated: boolean;
  endedAt?: string;
}

export type PiAgentHttpEvent =
  | { type: 'snapshot'; records: PiAgentHttpSummary[] }
  | { type: 'record_start'; record: PiAgentHttpSummary }
  | { type: 'record_status'; record: PiAgentHttpSummary }
  | {
      type: 'record_delta';
      id: string;
      offset: number;
      delta: string;
      responseChars: number;
    }
  | { type: 'record_end'; record: PiAgentHttpSummary }
  | { type: 'cleared' };
