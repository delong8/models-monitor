import type {
  ModelListResult,
  ProviderKind,
  RequestDetail,
  TestResult,
  TokenUsage,
} from '../types.js';
import { maskApiKey } from '../util.js';

import { t } from '../i18n.js';

export function defaultTestPrompt(): string {
  return t('llm.defaultPrompt');
}
export const DEFAULT_TIMEOUT_MS = 20_000;
/** Cap on the response body kept in history, to keep the JSON store bounded. */
export const MAX_RESPONSE_BODY_CHARS = 256 * 1024;

const ANTHROPIC_VERSION = '2023-06-01';
const USER_AGENT = 'models-monitor/0.1';

export interface ConnectionConfig {
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface TestOptions {
  prompt?: string;
  timeoutMs?: number;
  maxTokens?: number;
}

export interface ModelListOptions {
  timeoutMs?: number;
}

export interface TestOutcome {
  result: TestResult;
  request: RequestDetail;
}

export interface ModelListOutcome {
  result: ModelListResult;
  request: RequestDetail;
}

/** Everything needed to talk to an API, minus the model id. */
export type ConnectionAuth = Pick<ConnectionConfig, 'kind' | 'baseUrl' | 'apiKey'>;

interface PreparedRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export function endpointUrl(kind: ProviderKind, baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  const suffix =
    kind === 'anthropic'
      ? '/messages'
      : kind === 'openai-responses'
        ? '/responses'
        : '/chat/completions';
  // Tolerate users pasting the full endpoint instead of the API root.
  return base.endsWith(suffix) ? base : `${base}${suffix}`;
}

function modelsUrl(kind: ProviderKind, baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  return base.endsWith('/models') ? base : `${base}/models`;
}

/** Headers shared by every request: auth plus protocol-specific versioning. */
function authHeaders(config: ConnectionAuth): Record<string, string> {
  const headers: Record<string, string> = { 'user-agent': USER_AGENT };

  if (config.kind === 'anthropic') {
    headers['anthropic-version'] = ANTHROPIC_VERSION;
  }
  if (config.apiKey) {
    if (config.kind === 'anthropic') {
      headers['x-api-key'] = config.apiKey;
    } else {
      headers.authorization = `Bearer ${config.apiKey}`;
    }
  }
  return headers;
}

/** Header snapshot kept in history: credentials are replaced by a mask. */
function describeHeaders(
  headers: Record<string, string>,
  config: ConnectionAuth,
): Record<string, string> {
  const copy = { ...headers };
  if (config.apiKey) {
    const masked = maskApiKey(config.apiKey);
    if (copy.authorization) copy.authorization = `Bearer ${masked}`;
    if (copy['x-api-key']) copy['x-api-key'] = masked;
  }
  return copy;
}

function prepareRequest(
  config: ConnectionConfig,
  prompt: string,
  maxTokens: number,
): PreparedRequest {
  const headers: Record<string, string> = {
    ...authHeaders(config),
    'content-type': 'application/json',
  };

  if (config.kind === 'anthropic') {
    return {
      url: endpointUrl(config.kind, config.baseUrl),
      headers,
      body: {
        model: config.model,
        max_tokens: maxTokens,
        temperature: 0,
        messages: [{ role: 'user', content: prompt }],
      },
    };
  }

  if (config.kind === 'openai-responses') {
    return {
      url: endpointUrl(config.kind, config.baseUrl),
      headers,
      body: {
        model: config.model,
        input: prompt,
        max_output_tokens: maxTokens,
      },
    };
  }

  return {
    url: endpointUrl(config.kind, config.baseUrl),
    headers,
    body: {
      model: config.model,
      max_tokens: maxTokens,
      temperature: 0,
      stream: false,
      messages: [{ role: 'user', content: prompt }],
    },
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
}

function extractReply(kind: ProviderKind, payload: unknown): string | undefined {
  const data = asRecord(payload);
  if (!data) return undefined;

  if (kind === 'anthropic') {
    const blocks = data.content;
    if (!Array.isArray(blocks)) return undefined;
    const text = blocks
      .map((block) => asRecord(block))
      .filter((block): block is Record<string, unknown> => !!block && block.type === 'text')
      .map((block) => (typeof block.text === 'string' ? block.text : ''))
      .join('')
      .trim();
    return text || undefined;
  }

  if (kind === 'openai-responses') {
    const output = data.output;
    if (Array.isArray(output)) {
      const text = output
        .map((item) => asRecord(item))
        .filter((item): item is Record<string, unknown> => !!item && item.type === 'message')
        .flatMap((item) => (Array.isArray(item.content) ? item.content : []))
        .map((part) => asRecord(part))
        .filter(
          (part): part is Record<string, unknown> =>
            !!part && (part.type === 'output_text' || part.type === 'text'),
        )
        .map((part) => (typeof part.text === 'string' ? part.text : ''))
        .join('')
        .trim();
      if (text) return text;
    }
    if (typeof data.output_text === 'string') return data.output_text.trim() || undefined;
    return undefined;
  }

  const choices = data.choices;
  if (!Array.isArray(choices)) return undefined;
  const first = asRecord(choices[0]);
  const message = asRecord(first?.message);

  if (typeof message?.content === 'string') return message.content.trim() || undefined;
  if (Array.isArray(message?.content)) {
    const text = message.content
      .map((part) => asRecord(part))
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
    if (text) return text;
  }
  if (typeof first?.text === 'string') return first.text.trim() || undefined;
  return undefined;
}

function extractUsage(kind: ProviderKind, payload: unknown): TokenUsage | undefined {
  const usage = asRecord(asRecord(payload)?.usage);
  if (!usage) return undefined;

  const responsesLike = kind === 'anthropic' || kind === 'openai-responses';
  const inputTokens = responsesLike
    ? (usage.input_tokens ?? usage.prompt_tokens)
    : usage.prompt_tokens;
  const outputTokens = responsesLike
    ? (usage.output_tokens ?? usage.completion_tokens)
    : usage.completion_tokens;

  if (typeof inputTokens !== 'number' && typeof outputTokens !== 'number') {
    return undefined;
  }
  return {
    ...(typeof inputTokens === 'number' ? { inputTokens } : {}),
    ...(typeof outputTokens === 'number' ? { outputTokens } : {}),
  };
}

interface CapturedResponse {
  responseHeaders: Record<string, string>;
  responseBody: string;
  responseTruncated?: boolean;
}

function captureResponse(response: Response, raw: string): CapturedResponse {
  const responseHeaders: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    responseHeaders[key] = value;
  });

  const responseTruncated = raw.length > MAX_RESPONSE_BODY_CHARS;
  return {
    responseHeaders,
    responseBody: responseTruncated ? raw.slice(0, MAX_RESPONSE_BODY_CHARS) : raw,
    ...(responseTruncated ? { responseTruncated: true } : {}),
  };
}

function extractErrorMessage(status: number, payload: unknown, raw: string): string {
  const data = asRecord(payload);
  const error = asRecord(data?.error);

  const candidates = [
    error?.message,
    data?.error,
    data?.message,
    data?.msg,
    data?.detail,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return t('llm.httpError', { status, message: candidate.trim().slice(0, 500) });
    }
  }

  const snippet = raw.trim().slice(0, 300);
  return snippet ? t('llm.httpSnippet', { status, snippet }) : `HTTP ${status}`;
}

function describeNetworkError(err: unknown, timeoutMs: number): string {
  if (!(err instanceof Error)) return t('llm.requestFailedDetail', { detail: String(err) });

  const cause = asRecord(err.cause);
  const code = typeof cause?.code === 'string' ? cause.code : undefined;

  if (err.name === 'TimeoutError' || err.name === 'AbortError') {
    return t('llm.timeout', { ms: timeoutMs });
  }
  if (code === 'ECONNREFUSED') return t('llm.connectionRefused');
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return t('llm.dns');
  if (code === 'CERT_HAS_EXPIRED' || code === 'DEPTH_ZERO_SELF_SIGNED_CERT') {
    return t('llm.tls', { code });
  }
  if (code === 'UND_ERR_CONNECT_TIMEOUT') return t('llm.tcpTimeout');

  const detail = typeof cause?.message === 'string' ? cause.message : err.message;
  return t('llm.requestFailedDetail', { detail: `${code ? `${code} ` : ''}${detail}` });
}

/**
 * Sends one minimal chat request and reports what happened.
 * Never throws: every failure is folded into a TestResult.
 */
export async function testConnection(
  config: ConnectionConfig,
  options: TestOptions = {},
): Promise<TestOutcome> {
  const prompt = options.prompt?.trim() || defaultTestPrompt();
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, 1_000), 120_000);
  const maxTokens = Math.min(Math.max(options.maxTokens ?? 64, 1), 4_096);
  const testedAt = new Date().toISOString();
  const startedAt = performance.now();

  const request = prepareRequest(config, prompt, maxTokens);
  const rawBody = JSON.stringify(request.body);
  const requestDetail: RequestDetail = {
    kind: config.kind,
    method: 'POST',
    url: request.url,
    baseUrl: config.baseUrl,
    model: config.model,
    prompt,
    timeoutMs,
    maxTokens,
    headers: describeHeaders(request.headers, config),
    body: request.body,
    rawBody,
    hasApiKey: config.apiKey.length > 0,
  };

  const finish = (
    result: Omit<TestResult, 'testedAt' | 'latencyMs'>,
  ): TestOutcome => ({
    result: {
      testedAt,
      latencyMs: Math.round(performance.now() - startedAt),
      ...result,
    },
    request: requestDetail,
  });

  try {
    const response = await fetch(request.url, {
      method: 'POST',
      headers: request.headers,
      body: rawBody,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const raw = await response.text();
    const captured = captureResponse(response, raw);
    let payload: unknown;
    try {
      payload = raw ? JSON.parse(raw) : undefined;
    } catch {
      payload = undefined;
    }

    if (!response.ok) {
      return finish({
        ok: false,
        status: response.status,
        model: config.model,
        error: extractErrorMessage(response.status, payload, raw),
        ...captured,
      });
    }

    const reply = extractReply(config.kind, payload);
    if (!reply) {
      return finish({
        ok: false,
        status: response.status,
        model: config.model,
        error: t('llm.noText', {
          status: response.status,
          raw: raw.slice(0, 300) || t('llm.emptyResponse'),
        }),
        ...captured,
      });
    }

    const usage = extractUsage(config.kind, payload);
    return finish({
      ok: true,
      status: response.status,
      model: config.model,
      reply,
      ...(usage ? { usage } : {}),
      ...captured,
    });
  } catch (err) {
    return finish({
      ok: false,
      model: config.model,
      error: describeNetworkError(err, timeoutMs),
    });
  }
}

export interface AvailabilityTestOptions {
  timeoutMs?: number;
}

function modelEndpoint(baseUrl: string, suffix: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  return base.endsWith(suffix) ? base : `${base}${suffix}`;
}

function extractInputTokens(payload: unknown): TokenUsage | undefined {
  const usage = asRecord(asRecord(payload)?.usage);
  if (!usage) return undefined;

  const input = usage.prompt_tokens ?? usage.input_tokens ?? usage.total_tokens;
  return typeof input === 'number' ? { inputTokens: input } : undefined;
}

function extractVector(payload: unknown): number[] | undefined {
  const root = asRecord(payload);
  const data = root?.data ?? root?.embeddings;

  if (Array.isArray(data)) {
    if (typeof data[0] === 'number') return data as number[];
    const first = asRecord(data[0]);
    const vector = first?.embedding ?? first?.vector;
    if (Array.isArray(vector) && typeof vector[0] === 'number') return vector as number[];
  }

  const vector = root?.embedding;
  if (Array.isArray(vector) && typeof vector[0] === 'number') return vector as number[];
  return undefined;
}

function extractRerank(payload: unknown): { count: number; topScore?: number } | undefined {
  const root = asRecord(payload);
  const bucket = Array.isArray(root?.results)
    ? root.results
    : Array.isArray(root?.data)
      ? root.data
      : undefined;
  if (!bucket) return undefined;

  const scores = bucket
    .map((item) => asRecord(item))
    .map((item) => item?.relevance_score ?? item?.score)
    .filter((value): value is number => typeof value === 'number');

  return {
    count: bucket.length,
    ...(scores.length > 0 ? { topScore: Math.max(...scores) } : {}),
  };
}

/**
 * Embedding availability test: POST {baseUrl}/embeddings with a short input.
 * Succeeds when the response contains a numeric vector.
 */
export async function testEmbedding(
  config: ConnectionConfig,
  options: AvailabilityTestOptions = {},
): Promise<TestOutcome> {
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, 1_000), 120_000);
  const url = modelEndpoint(config.baseUrl, '/embeddings');
  const headers = { ...authHeaders(config), 'content-type': 'application/json' };
  const body = { model: config.model, input: t('llm.embeddingInput') };
  const rawBody = JSON.stringify(body);
  const testedAt = new Date().toISOString();
  const startedAt = performance.now();

  const requestDetail: RequestDetail = {
    kind: config.kind,
    method: 'POST',
    url,
    baseUrl: config.baseUrl,
    model: config.model,
    timeoutMs,
    headers: describeHeaders(headers, config),
    body,
    rawBody,
    hasApiKey: config.apiKey.length > 0,
  };

  const finish = (
    result: Omit<TestResult, 'testedAt' | 'latencyMs'>,
  ): TestOutcome => ({
    result: {
      testedAt,
      latencyMs: Math.round(performance.now() - startedAt),
      ...result,
    },
    request: requestDetail,
  });

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: rawBody,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const raw = await response.text();
    const captured = captureResponse(response, raw);
    let payload: unknown;
    try {
      payload = raw ? JSON.parse(raw) : undefined;
    } catch {
      payload = undefined;
    }

    if (!response.ok) {
      return finish({
        ok: false,
        status: response.status,
        model: config.model,
        error: extractErrorMessage(response.status, payload, raw),
        ...captured,
      });
    }

    const vector = extractVector(payload);
    if (!vector) {
      return finish({
        ok: false,
        status: response.status,
        model: config.model,
        error: t('llm.noVector', {
          status: response.status,
          raw: raw.slice(0, 300) || t('llm.emptyResponse'),
        }),
        ...captured,
      });
    }

    const usage = extractInputTokens(payload);
    return finish({
      ok: true,
      status: response.status,
      model: config.model,
      reply: t('llm.vectorDimension', { count: vector.length }),
      ...(usage ? { usage } : {}),
      ...captured,
    });
  } catch (err) {
    return finish({
      ok: false,
      model: config.model,
      error: describeNetworkError(err, timeoutMs),
    });
  }
}

/**
 * Rerank availability test: POST {baseUrl}/rerank with a query and two documents.
 */
export async function testRerank(
  config: ConnectionConfig,
  options: AvailabilityTestOptions = {},
): Promise<TestOutcome> {
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, 1_000), 120_000);
  const url = modelEndpoint(config.baseUrl, '/rerank');
  const headers = { ...authHeaders(config), 'content-type': 'application/json' };
  const body = {
    model: config.model,
    query: t('llm.rerankQuery'),
    documents: [t('llm.rerankDoc1'), t('llm.rerankDoc2')],
    top_n: 1,
  };
  const rawBody = JSON.stringify(body);
  const testedAt = new Date().toISOString();
  const startedAt = performance.now();

  const requestDetail: RequestDetail = {
    kind: config.kind,
    method: 'POST',
    url,
    baseUrl: config.baseUrl,
    model: config.model,
    timeoutMs,
    headers: describeHeaders(headers, config),
    body,
    rawBody,
    hasApiKey: config.apiKey.length > 0,
  };

  const finish = (
    result: Omit<TestResult, 'testedAt' | 'latencyMs'>,
  ): TestOutcome => ({
    result: {
      testedAt,
      latencyMs: Math.round(performance.now() - startedAt),
      ...result,
    },
    request: requestDetail,
  });

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: rawBody,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const raw = await response.text();
    const captured = captureResponse(response, raw);
    let payload: unknown;
    try {
      payload = raw ? JSON.parse(raw) : undefined;
    } catch {
      payload = undefined;
    }

    if (!response.ok) {
      return finish({
        ok: false,
        status: response.status,
        model: config.model,
        error: extractErrorMessage(response.status, payload, raw),
        ...captured,
      });
    }

    const rerank = extractRerank(payload);
    if (!rerank) {
      return finish({
        ok: false,
        status: response.status,
        model: config.model,
        error: t('llm.noRerank', {
          status: response.status,
          raw: raw.slice(0, 300) || t('llm.emptyResponse'),
        }),
        ...captured,
      });
    }

    const usage = extractInputTokens(payload);
    const score =
      rerank.topScore !== undefined
        ? t('llm.rerankScore', { score: Number(rerank.topScore.toFixed(4)) })
        : '';
    return finish({
      ok: true,
      status: response.status,
      model: config.model,
      reply: `${t('llm.rerankReply', { count: rerank.count })}${score}`,
      ...(usage ? { usage } : {}),
      ...captured,
    });
  } catch (err) {
    return finish({
      ok: false,
      model: config.model,
      error: describeNetworkError(err, timeoutMs),
    });
  }
}

export interface ProbeChatOptions {
  timeoutMs?: number;
}

/**
 * Runs an arbitrary chat-completions body (used by capability probes).
 * Returns the same outcome shape as testConnection so probes can be recorded.
 */
export async function probeChat(
  config: ConnectionConfig,
  body: Record<string, unknown>,
  options: ProbeChatOptions = {},
): Promise<TestOutcome> {
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, 1_000), 120_000);
  const url = endpointUrl(config.kind, config.baseUrl);
  const headers = { ...authHeaders(config), 'content-type': 'application/json' };
  const rawBody = JSON.stringify(body);
  const testedAt = new Date().toISOString();
  const startedAt = performance.now();

  const requestDetail: RequestDetail = {
    kind: config.kind,
    method: 'POST',
    url,
    baseUrl: config.baseUrl,
    model: config.model,
    timeoutMs,
    headers: describeHeaders(headers, config),
    body,
    rawBody,
    hasApiKey: config.apiKey.length > 0,
  };

  const finish = (
    result: Omit<TestResult, 'testedAt' | 'latencyMs'>,
  ): TestOutcome => ({
    result: {
      testedAt,
      latencyMs: Math.round(performance.now() - startedAt),
      ...result,
    },
    request: requestDetail,
  });

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: rawBody,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const raw = await response.text();
    const captured = captureResponse(response, raw);
    let payload: unknown;
    try {
      payload = raw ? JSON.parse(raw) : undefined;
    } catch {
      payload = undefined;
    }

    if (!response.ok) {
      return finish({
        ok: false,
        status: response.status,
        model: config.model,
        error: extractErrorMessage(response.status, payload, raw),
        ...captured,
      });
    }

    const reply = extractReply(config.kind, payload);
    return finish({
      ok: true,
      status: response.status,
      model: config.model,
      ...(reply ? { reply } : {}),
      ...captured,
    });
  } catch (err) {
    return finish({
      ok: false,
      model: config.model,
      error: describeNetworkError(err, timeoutMs),
    });
  }
}

/** Pulls model ids out of the varying shapes different gateways return. */
function extractModelIds(payload: unknown): string[] {
  const root = asRecord(payload);
  const buckets = [root?.data, root?.models, asRecord(root?.data)?.models];
  const ids = new Set<string>();

  for (const bucket of buckets) {
    if (!Array.isArray(bucket)) continue;
    for (const entry of bucket) {
      if (typeof entry === 'string') {
        if (entry.trim()) ids.add(entry.trim());
        continue;
      }
      const record = asRecord(entry);
      if (!record) continue;
      const id = record.id ?? record.name ?? record.model;
      if (typeof id === 'string' && id.trim()) ids.add(id.trim());
    }
  }

  return [...ids].sort((a, b) => a.localeCompare(b));
}

/**
 * Calls the provider's model listing endpoint.
 * OpenAI-compatible: GET {baseUrl}/models, Anthropic: GET {baseUrl}/models.
 * Never throws: failures are folded into a ModelListResult.
 */
export async function listModels(
  config: ConnectionAuth,
  options: ModelListOptions = {},
): Promise<ModelListOutcome> {
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, 1_000), 120_000);
  const fetchedAt = new Date().toISOString();
  const startedAt = performance.now();

  const url = modelsUrl(config.kind, config.baseUrl);
  const headers = { ...authHeaders(config), accept: 'application/json' };
  const requestDetail: RequestDetail = {
    kind: config.kind,
    method: 'GET',
    url,
    baseUrl: config.baseUrl,
    timeoutMs,
    headers: describeHeaders(headers, config),
    hasApiKey: config.apiKey.length > 0,
  };

  const finish = (
    result: Omit<ModelListResult, 'fetchedAt' | 'latencyMs'>,
  ): ModelListOutcome => ({
    result: {
      fetchedAt,
      latencyMs: Math.round(performance.now() - startedAt),
      ...result,
    },
    request: requestDetail,
  });

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const raw = await response.text();
    const captured = captureResponse(response, raw);
    let payload: unknown;
    try {
      payload = raw ? JSON.parse(raw) : undefined;
    } catch {
      payload = undefined;
    }

    if (!response.ok) {
      return finish({
        ok: false,
        status: response.status,
        models: [],
        error: extractErrorMessage(response.status, payload, raw),
        ...captured,
      });
    }

    return finish({
      ok: true,
      status: response.status,
      models: extractModelIds(payload),
      ...captured,
    });
  } catch (err) {
    return finish({
      ok: false,
      models: [],
      error: describeNetworkError(err, timeoutMs),
    });
  }
}
