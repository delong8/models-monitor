import { randomUUID } from 'node:crypto';
import type { FetchFunction } from '@earendil-works/pi-ai';
import { maskApiKey } from './util.js';

const MAX_RECORDS = 50;
const MAX_BODY_CHARS = 256 * 1024;

const SENSITIVE_HEADERS = new Set([
  'authorization',
  'proxy-authorization',
  'api-key',
  'x-api-key',
  'cookie',
  'set-cookie',
]);

const SENSITIVE_QUERY_PARAMS = new Set(['key', 'api_key', 'api-key', 'token', 'access_token']);

export type PiAgentHttpState = 'streaming' | 'done' | 'error';

export interface PiAgentHttpRecord {
  id: string;
  startedAt: string;
  method: string;
  url: string;
  requestHeaders: Record<string, string>;
  requestBody: string;
  requestBodyTruncated: boolean;
  status?: number;
  statusText?: string;
  responseHeaders?: Record<string, string>;
  responseBody: string;
  responseBodyTruncated: boolean;
  requestChars: number;
  responseChars: number;
  state: PiAgentHttpState;
  error?: string;
  endedAt?: string;
  durationMs?: number;
}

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

function toSummary(record: PiAgentHttpRecord): PiAgentHttpSummary {
  return {
    id: record.id,
    startedAt: record.startedAt,
    method: record.method,
    url: record.url,
    ...(record.status !== undefined ? { status: record.status } : {}),
    ...(record.statusText ? { statusText: record.statusText } : {}),
    state: record.state,
    requestChars: record.requestChars,
    responseChars: record.responseChars,
    ...(record.durationMs !== undefined ? { durationMs: record.durationMs } : {}),
    ...(record.error ? { error: record.error } : {}),
  };
}

function capText(text: string): { text: string; truncated: boolean } {
  return text.length > MAX_BODY_CHARS
    ? { text: text.slice(0, MAX_BODY_CHARS), truncated: true }
    : { text, truncated: false };
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.name === 'AbortError' ? 'Request aborted' : error.message;
  }
  return String(error);
}

/** Masks credentials so the raw history can be shown without exposing API keys. */
function headersToRecord(
  headers?: ConstructorParameters<typeof Headers>[0] | null,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headers) return result;
  new Headers(headers).forEach((value, name) => {
    result[name] = SENSITIVE_HEADERS.has(name.toLowerCase()) ? maskApiKey(value) : value;
  });
  return result;
}

function maskUrl(raw: string): string {
  try {
    const url = new URL(raw);
    for (const name of [...url.searchParams.keys()]) {
      if (!SENSITIVE_QUERY_PARAMS.has(name.toLowerCase())) continue;
      url.searchParams.set(name, maskApiKey(url.searchParams.get(name) ?? ''));
    }
    return url.toString();
  } catch {
    return raw;
  }
}

async function readRequestBody(
  body: unknown,
): Promise<{ text: string; truncated: boolean }> {
  if (body === undefined || body === null) return { text: '', truncated: false };
  if (typeof body === 'string') return capText(body);
  if (body instanceof URLSearchParams) return capText(body.toString());
  if (body instanceof ArrayBuffer) return capText(new TextDecoder().decode(body));
  if (ArrayBuffer.isView(body)) {
    return capText(
      new TextDecoder().decode(
        new Uint8Array(body.buffer, body.byteOffset, body.byteLength),
      ),
    );
  }
  if (typeof Blob !== 'undefined' && body instanceof Blob) return capText(await body.text());
  // Reading a stream body would consume the request; keep a marker instead.
  return { text: '[streaming body]', truncated: false };
}

/**
 * In-memory log of the raw HTTP traffic pi agent produces while talking to the
 * provider. Kept out of the JSON store: responses can be large and contain the
 * full prompt, and the log is only useful while the desktop app is running.
 */
export class PiAgentHttpHistory {
  private records: PiAgentHttpRecord[] = [];
  private readonly listeners = new Set<(event: PiAgentHttpEvent) => void>();

  subscribe(listener: (event: PiAgentHttpEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  list(): PiAgentHttpSummary[] {
    return this.records.map(toSummary);
  }

  get(id: string): PiAgentHttpRecord | undefined {
    return this.records.find((record) => record.id === id);
  }

  clear(): number {
    const count = this.records.length;
    this.records = [];
    if (count > 0) this.emit({ type: 'cleared' });
    return count;
  }

  start(input: {
    method: string;
    url: string;
    requestHeaders: Record<string, string>;
    requestBody: string;
    requestBodyTruncated: boolean;
  }): PiAgentHttpRecord {
    const record: PiAgentHttpRecord = {
      id: randomUUID(),
      startedAt: new Date().toISOString(),
      method: input.method,
      url: input.url,
      requestHeaders: input.requestHeaders,
      requestBody: input.requestBody,
      requestBodyTruncated: input.requestBodyTruncated,
      responseBody: '',
      responseBodyTruncated: false,
      requestChars: input.requestBody.length,
      responseChars: 0,
      state: 'streaming',
    };
    this.records.unshift(record);
    if (this.records.length > MAX_RECORDS) this.records.length = MAX_RECORDS;
    this.emit({ type: 'record_start', record: toSummary(record) });
    return record;
  }

  setResponse(id: string, response: Response): void {
    const record = this.get(id);
    if (!record) return;
    record.status = response.status;
    if (response.statusText) record.statusText = response.statusText;
    record.responseHeaders = headersToRecord(response.headers);
    this.emit({ type: 'record_status', record: toSummary(record) });
  }

  append(id: string, chunk: string): void {
    if (!chunk) return;
    const record = this.get(id);
    if (!record || record.state !== 'streaming') return;

    const offset = record.responseBody.length;
    record.responseChars += chunk.length;
    let delta = '';
    if (offset < MAX_BODY_CHARS) {
      const remaining = MAX_BODY_CHARS - offset;
      delta = chunk.length <= remaining ? chunk : chunk.slice(0, remaining);
      record.responseBody += delta;
      if (delta.length < chunk.length) record.responseBodyTruncated = true;
    } else {
      record.responseBodyTruncated = true;
    }

    this.emit({
      type: 'record_delta',
      id,
      offset,
      delta,
      responseChars: record.responseChars,
    });
  }

  finish(id: string, state: 'done' | 'error', error?: string): void {
    const record = this.get(id);
    if (!record || record.state !== 'streaming') return;
    record.state = state;
    if (error) record.error = error;
    record.endedAt = new Date().toISOString();
    record.durationMs = Math.max(
      0,
      Date.parse(record.endedAt) - Date.parse(record.startedAt),
    );
    this.emit({ type: 'record_end', record: toSummary(record) });
  }

  private emit(event: PiAgentHttpEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // A closed SSE connection must not break the provider request.
      }
    }
  }
}

async function mirrorResponse(
  stream: ReadableStream<Uint8Array>,
  history: PiAgentHttpHistory,
  id: string,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        history.append(id, decoder.decode(value, { stream: true }));
      }
    }
    const tail = decoder.decode();
    if (tail) history.append(id, tail);
    history.finish(id, 'done');
  } catch (error) {
    history.finish(id, 'error', errorMessage(error));
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Already released.
    }
  }
}

/**
 * Wraps fetch so every provider request and its raw response (including SSE
 * chunks) is mirrored into the history while the SDK keeps consuming the
 * original stream.
 */
export function createRecordingFetch(history: PiAgentHttpHistory): FetchFunction {
  return async (input, init) => {
    const request = input instanceof Request ? input : null;
    const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : (request?.url ?? String(input));
    const headers = headersToRecord(init?.headers ?? request?.headers);

    let body = { text: '', truncated: false };
    if (init?.body !== undefined) {
      body = await readRequestBody(init.body);
    } else if (request?.body) {
      body = capText(await request.clone().text());
    }

    const record = history.start({
      method,
      url: maskUrl(rawUrl),
      requestHeaders: headers,
      requestBody: body.text,
      requestBodyTruncated: body.truncated,
    });

    let response: Response;
    try {
      response = await fetch(input, init);
    } catch (error) {
      history.finish(record.id, 'error', errorMessage(error));
      throw error;
    }

    history.setResponse(record.id, response);

    if (!response.body || response.status === 204 || response.status === 304) {
      history.finish(record.id, 'done');
      return response;
    }

    const [stream, mirror] = response.body.tee();
    void mirrorResponse(mirror, history, record.id);
    return new Response(stream, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  };
}
