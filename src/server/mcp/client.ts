import { spawn } from 'node:child_process';
import type {
  McpCallOutcome,
  McpCallRequestDetail,
  McpHandshake,
  McpServerConfig,
} from '../types.js';
import { t } from '../i18n.js';
import { buildSpawnEnv } from './spawn-env.js';

const MAX_RESPONSE_BODY_CHARS = 256 * 1024;
const CLIENT_INFO = { name: 'models-monitor', version: '1.0.0' };
const PROTOCOL_VERSION = '2025-06-18';
const DEFAULT_TIMEOUT_MS = 60_000;
const SECRET_HEADER = /authorization|api[-_]?key|token|secret|cookie/i;

export interface McpTestOptions {
  method: string;
  params?: unknown;
  timeoutMs?: number;
}

interface JsonRpcError {
  code?: number;
  message?: string;
  data?: unknown;
}

interface JsonRpcResponse {
  jsonrpc?: string;
  id?: number | string | null;
  result?: unknown;
  error?: JsonRpcError | string;
}

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: number;
  method: string;
  params?: unknown;
}

function rpcErrorMessage(response: JsonRpcResponse | undefined): string | null {
  if (!response) return t('mcp.noRpcResponse');
  if (!response.error) return null;
  if (typeof response.error === 'string') return response.error;
  return response.error.message || JSON.stringify(response.error);
}

function truncateBody(raw: string): { body: string; truncated: boolean } {
  if (raw.length <= MAX_RESPONSE_BODY_CHARS) return { body: raw, truncated: false };
  return { body: raw.slice(0, MAX_RESPONSE_BODY_CHARS), truncated: true };
}

function maskHeaders(headers: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (!SECRET_HEADER.test(key)) {
      result[key] = value;
      continue;
    }
    result[key] = /^bearer\s+/i.test(value) ? 'Bearer ••••' : '••••••';
  }
  return result;
}

function maskUrl(url: string): string {
  try {
    const parsed = new URL(url);
    for (const key of parsed.searchParams.keys()) {
      if (SECRET_HEADER.test(key)) parsed.searchParams.set(key, '***');
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

function responseHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    result[key] = SECRET_HEADER.test(key)
      ? /^bearer\s+/i.test(value)
        ? 'Bearer ••••'
        : '••••••'
      : value;
  });
  return result;
}

function initRequest(): JsonRpcRequest {
  return {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: CLIENT_INFO,
    },
  };
}

function buildRequest(id: number, method: string, params: unknown): JsonRpcRequest {
  return params === undefined
    ? { jsonrpc: '2.0', id, method }
    : { jsonrpc: '2.0', id, method, params };
}

function parseMessages(raw: string): JsonRpcResponse[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as JsonRpcResponse | JsonRpcResponse[];
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // Streamable HTTP servers may still return an SSE body without a clear content type.
    }
  }

  const messages: JsonRpcResponse[] = [];
  for (const event of trimmed.split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^\s/, ''))
      .join('\n')
      .trim();
    if (!data) continue;
    try {
      const parsed = JSON.parse(data) as JsonRpcResponse | JsonRpcResponse[];
      messages.push(...(Array.isArray(parsed) ? parsed : [parsed]));
    } catch {
      // Ignore keep-alive/comment events.
    }
  }
  return messages;
}

function pickResponse(
  messages: JsonRpcResponse[],
  id: number,
): JsonRpcResponse | undefined {
  return (
    messages.find((message) => message.id === id) ??
    messages.find((message) => message.result !== undefined || message.error !== undefined)
  );
}

interface HttpExchange {
  status: number;
  headers: Record<string, string>;
  rawBody: string;
  messages: JsonRpcResponse[];
  sessionId?: string;
}

async function readRpcStream(response: Response, expectedId: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let raw = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      raw += decoder.decode(value, { stream: true });
      if (parseMessages(raw).some((message) => message.id === expectedId)) {
        await reader.cancel().catch(() => undefined);
        break;
      }
    }
    raw += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return raw;
}

async function postJsonRpc(
  url: string,
  body: JsonRpcRequest | Record<string, unknown>,
  headers: Record<string, string>,
  timeoutMs: number,
  expectedId?: number,
): Promise<HttpExchange> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
      redirect: 'follow',
    });

    const contentType = response.headers.get('content-type') ?? '';
    let rawBody = '';
    if (expectedId !== undefined && !contentType.includes('application/json')) {
      // Streamable HTTP may keep an SSE stream open for server notifications;
      // stop as soon as the JSON-RPC response for this request arrives.
      rawBody = await readRpcStream(response, expectedId);
    } else if (expectedId === undefined) {
      await response.body?.cancel().catch(() => undefined);
    } else {
      rawBody = await response.text();
    }

    return {
      status: response.status,
      headers: responseHeaders(response.headers),
      rawBody,
      messages: parseMessages(rawBody),
      sessionId: response.headers.get('mcp-session-id') ?? undefined,
    };
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error(t('mcp.requestTimeout', { ms: timeoutMs }));
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function httpRequestDetail(
  server: McpServerConfig,
  headers: Record<string, string>,
  body: JsonRpcRequest | Record<string, unknown>,
): McpCallRequestDetail {
  return {
    transport: server.transport,
    httpMethod: 'POST',
    url: server.url,
    headers: maskHeaders(headers),
    body,
    rawBody: JSON.stringify(body),
  };
}

function httpStatusError(action: string, exchange: HttpExchange): string {
  if (exchange.status === 405) {
    const allow = exchange.headers.allow
      ? t('mcp.allow', { allow: exchange.headers.allow })
      : '';
    return t('mcp.http405', { action, allow });
  }
  return t('mcp.httpFailure', {
    action,
    status: exchange.status,
    detail: exchange.rawBody.slice(0, 300) || t('mcp.emptyResponse'),
  });
}

async function testHttp(
  server: McpServerConfig,
  options: McpTestOptions,
  startedAt: number,
): Promise<McpCallOutcome> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const customHeaders = server.headers;
  const baseHeaders: Record<string, string> = {
    ...customHeaders,
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    'user-agent': 'models-monitor/0.1',
  };

  let handshake: McpHandshake | undefined;
  let finalExchange: HttpExchange | undefined;
  let finalRequest: JsonRpcRequest | undefined;
  let finalHeaders = baseHeaders;
  let error: string | undefined;

  try {
    const initialize = initRequest();
    const initExchange = await postJsonRpc(
      server.url,
      initialize,
      baseHeaders,
      timeoutMs,
      1,
    );
    const initResponse = pickResponse(initExchange.messages, 1);
    const initError = rpcErrorMessage(initResponse);
    const initResult =
      initResponse?.result && typeof initResponse.result === 'object'
        ? (initResponse.result as Record<string, unknown>)
        : undefined;
    const protocolVersion =
      typeof initResult?.protocolVersion === 'string'
        ? initResult.protocolVersion
        : PROTOCOL_VERSION;

    handshake = {
      ok: initExchange.status >= 200 && initExchange.status < 300 && !initError,
      protocolVersion,
      ...(initExchange.sessionId ? { sessionId: initExchange.sessionId } : {}),
      ...(initResult?.serverInfo !== undefined ? { serverInfo: initResult.serverInfo } : {}),
      ...(initError ? { error: initError } : {}),
    };

    if (!handshake.ok) {
      error =
        initExchange.status >= 200 && initExchange.status < 300
          ? (initError ?? httpStatusError(t('mcp.action.initialize'), initExchange))
          : httpStatusError(t('mcp.action.initialize'), initExchange);
      finalExchange = initExchange;
      finalRequest = initialize;
      finalHeaders = baseHeaders;
    } else if (options.method === 'initialize') {
      finalExchange = initExchange;
      finalRequest = initialize;
      finalHeaders = baseHeaders;
    } else {
      const sessionHeaders: Record<string, string> = {
        ...baseHeaders,
        'mcp-protocol-version': protocolVersion,
        ...(initExchange.sessionId ? { 'mcp-session-id': initExchange.sessionId } : {}),
      };

      // The spec requires this notification before regular requests.
      try {
        await postJsonRpc(
          server.url,
          { jsonrpc: '2.0', method: 'notifications/initialized' },
          sessionHeaders,
          timeoutMs,
        );
      } catch {
        // Some servers do not require the notification; continue to the actual call.
      }

      const request = buildRequest(2, options.method, options.params);
      const exchange = await postJsonRpc(
        server.url,
        request,
        sessionHeaders,
        timeoutMs,
        2,
      );
      const response = pickResponse(exchange.messages, 2);
      const rpcError = rpcErrorMessage(response);

      finalExchange = exchange;
      finalRequest = request;
      finalHeaders = sessionHeaders;
      if (rpcError) error = rpcError;
      else if (exchange.status < 200 || exchange.status >= 300) {
        error = httpStatusError(t('mcp.action.call'), exchange);
      }
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const testedAt = new Date(startedAt).toISOString();
  const body = finalRequest ?? buildRequest(2, options.method, options.params);
  const request = httpRequestDetail(server, finalHeaders, body);
  const truncated = truncateBody(finalExchange?.rawBody ?? '');
  const response = finalExchange
    ? pickResponse(finalExchange.messages, Number(finalRequest?.id) || 2)
    : undefined;

  return {
    ok: !error,
    testedAt,
    latencyMs: Date.now() - startedAt,
    method: options.method,
    ...(finalExchange?.status !== undefined ? { status: finalExchange.status } : {}),
    ...(response?.result !== undefined ? { result: response.result } : {}),
    ...(error ? { error } : {}),
    request,
    ...(finalExchange ? { responseHeaders: finalExchange.headers } : {}),
    ...(finalExchange
      ? {
          responseBody: truncated.body,
          ...(truncated.truncated ? { responseTruncated: true } : {}),
        }
      : {}),
    ...(handshake ? { handshake } : {}),
  };
}

interface SseEvent {
  event: string;
  data: string;
}

type SseBody = NonNullable<Response['body']>;

function parseSseBlock(block: string): SseEvent | null {
  let event = 'message';
  const data: string[] = [];

  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value || 'message';
    else if (field === 'data') data.push(value);
  }

  if (data.length === 0) return null;
  return { event, data: data.join('\n') };
}

async function* readSseEvents(body: SseBody): AsyncGenerator<SseEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      while (true) {
        const separator = /\r?\n\r?\n/.exec(buffer);
        if (!separator || separator.index === undefined) break;
        const block = buffer.slice(0, separator.index);
        buffer = buffer.slice(separator.index + separator[0].length);
        const event = parseSseBlock(block);
        if (event) yield event;
      }
    }

    buffer += decoder.decode();
    const last = parseSseBlock(buffer);
    if (last) yield last;
  } finally {
    reader.releaseLock();
  }
}

interface SseChannel {
  next(predicate: (event: SseEvent) => boolean, description: string): Promise<SseEvent>;
}

function createSseChannel(body: SseBody): SseChannel {
  const events: SseEvent[] = [];
  const waiters = new Set<() => void>();
  let done = false;
  let failure: Error | undefined;

  const wake = () => {
    const pending = [...waiters];
    waiters.clear();
    for (const waiter of pending) waiter();
  };

  void (async () => {
    try {
      for await (const event of readSseEvents(body)) {
        events.push(event);
        wake();
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        failure = err instanceof Error ? err : new Error(String(err));
      }
    } finally {
      done = true;
      wake();
    }
  })();

  return {
    next(predicate, description) {
      let index = 0;
      return new Promise<SseEvent>((resolve, reject) => {
        const check = () => {
          for (; index < events.length; index += 1) {
            const event = events[index];
            if (event && predicate(event)) {
              resolve(event);
              return;
            }
          }
          if (failure) {
            reject(failure);
            return;
          }
          if (done) {
            reject(new Error(t('mcp.sseClosed', { description })));
            return;
          }
          waiters.add(check);
        };
        check();
      });
    },
  };
}

interface SsePostResult {
  status: number;
  rawBody: string;
}

async function postSseMessage(
  url: string,
  body: JsonRpcRequest | Record<string, unknown>,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<SsePostResult> {
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
    redirect: 'follow',
  });
  return { status: response.status, rawBody: await response.text() };
}

async function waitForSseResponse(
  channel: SseChannel,
  id: number,
  description: string,
): Promise<JsonRpcResponse> {
  const event = await channel.next((candidate) => {
    return parseMessages(candidate.data).some((message) => message.id === id);
  }, description);
  const response = pickResponse(parseMessages(event.data), id);
  if (!response) throw new Error(t('mcp.sseNoResponse', { description }));
  return response;
}

async function testSse(
  server: McpServerConfig,
  options: McpTestOptions,
  startedAt: number,
): Promise<McpCallOutcome> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const getHeaders: Record<string, string> = {
    ...server.headers,
    accept: 'text/event-stream',
    'user-agent': 'models-monitor/0.2',
  };
  const postHeaders: Record<string, string> = {
    ...server.headers,
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    'user-agent': 'models-monitor/0.2',
  };

  let handshake: McpHandshake | undefined;
  let endpointUrl: string | undefined;
  let finalRequest: JsonRpcRequest | undefined;
  let finalResponse: JsonRpcResponse | undefined;
  let streamStatus: number | undefined;
  let postStatus: number | undefined;
  let responseHeaderMap: Record<string, string> | undefined;
  let error: string | undefined;

  try {
    const stream = await fetch(server.url, {
      method: 'GET',
      headers: getHeaders,
      signal: controller.signal,
      redirect: 'follow',
    });
    streamStatus = stream.status;
    responseHeaderMap = responseHeaders(stream.headers);
    if (stream.status < 200 || stream.status >= 300 || !stream.body) {
      const detail = await stream.text().catch(() => '');
      throw new Error(
        t('mcp.sseConnectFailed', {
          status: stream.status,
          detail: detail.slice(0, 300) || t('mcp.emptyResponse'),
        }),
      );
    }

    const channel = createSseChannel(stream.body);
    const endpointEvent = await channel.next(
      (event) => event.event === 'endpoint',
      t('probe.note.waitEndpoint'),
    );
    const endpoint = endpointEvent.data.trim();
    if (!endpoint) throw new Error(t('mcp.endpointMissing'));
    endpointUrl = new URL(endpoint, stream.url || server.url).toString();

    const initialize = initRequest();
    finalRequest = initialize;
    const initPost = await postSseMessage(
      endpointUrl,
      initialize,
      postHeaders,
      controller.signal,
    );
    postStatus = initPost.status;
    if (initPost.status < 200 || initPost.status >= 300) {
      throw new Error(
        t('mcp.initializeFailed', {
          status: initPost.status,
          detail: initPost.rawBody.slice(0, 300) || t('mcp.emptyResponse'),
        }),
      );
    }

    const initResponse = await waitForSseResponse(channel, 1, 'initialize');
    finalResponse = initResponse;
    const initError = rpcErrorMessage(initResponse);
    const initResult =
      initResponse.result && typeof initResponse.result === 'object'
        ? (initResponse.result as Record<string, unknown>)
        : undefined;
    const protocolVersion =
      typeof initResult?.protocolVersion === 'string'
        ? initResult.protocolVersion
        : PROTOCOL_VERSION;

    handshake = {
      ok: !initError,
      protocolVersion,
      ...(initResult?.serverInfo !== undefined ? { serverInfo: initResult.serverInfo } : {}),
      ...(initError ? { error: initError } : {}),
    };

    if (initError) {
      error = initError;
    } else if (options.method !== 'initialize') {
      try {
        await postSseMessage(
          endpointUrl,
          { jsonrpc: '2.0', method: 'notifications/initialized' },
          postHeaders,
          controller.signal,
        );
      } catch {
        // Some servers do not require the notification; continue to the actual call.
      }

      const request = buildRequest(2, options.method, options.params);
      const exchange = await postSseMessage(
        endpointUrl,
        request,
        postHeaders,
        controller.signal,
      );
      postStatus = exchange.status;
      if (exchange.status < 200 || exchange.status >= 300) {
        throw new Error(
          t('mcp.callFailed', {
            status: exchange.status,
            detail: exchange.rawBody.slice(0, 300) || t('mcp.emptyResponse'),
          }),
        );
      }

      finalRequest = request;
      finalResponse = await waitForSseResponse(channel, 2, options.method);
      const rpcError = rpcErrorMessage(finalResponse);
      if (rpcError) error = rpcError;
    }
  } catch (err) {
    error = timedOut
      ? t('mcp.requestTimeout', { ms: timeoutMs })
      : err instanceof Error
        ? err.message
        : String(err);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }

  const finalStatus = postStatus ?? streamStatus;
  const body = finalRequest ?? buildRequest(2, options.method, options.params);
  const request: McpCallRequestDetail = {
    transport: 'sse',
    httpMethod: 'POST',
    url: maskUrl(endpointUrl ?? server.url),
    headers: maskHeaders(postHeaders),
    body,
    rawBody: JSON.stringify(body),
  };
  const rawResponse = finalResponse ? JSON.stringify(finalResponse) : '';
  const truncated = truncateBody(rawResponse);

  return {
    ok: !error,
    testedAt: new Date(startedAt).toISOString(),
    latencyMs: Date.now() - startedAt,
    method: options.method,
    ...(finalStatus !== undefined ? { status: finalStatus } : {}),
    ...(finalResponse?.result !== undefined ? { result: finalResponse.result } : {}),
    ...(error ? { error } : {}),
    request,
    ...(responseHeaderMap ? { responseHeaders: responseHeaderMap } : {}),
    ...(rawResponse
      ? {
          responseBody: truncated.body,
          ...(truncated.truncated ? { responseTruncated: true } : {}),
        }
      : {}),
    ...(handshake ? { handshake } : {}),
  };
}

interface PendingRequest {
  resolve: (response: JsonRpcResponse) => void;
}

async function testStdio(
  server: McpServerConfig,
  options: McpTestOptions,
  startedAt: number,
): Promise<McpCallOutcome> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const env = await buildSpawnEnv(server.env);

  return new Promise<McpCallOutcome>((resolve) => {
    let settled = false;
    let buffer = '';
    let stderr = '';
    let handshake: McpHandshake | undefined;
    let finalRequest: JsonRpcRequest | undefined;
    let finalResponse: JsonRpcResponse | undefined;
    let error: string | undefined;
    const pending = new Map<number, PendingRequest>();

    const child = spawn(server.command, server.args, {
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    });

    const stopChild = () => {
      try {
        child.stdin.end();
      } catch {
        // stdin may already be closed.
      }
      if (!child.pid) return;
      try {
        if (process.platform !== 'win32') process.kill(-child.pid, 'SIGTERM');
        else child.kill('SIGTERM');
      } catch {
        try {
          child.kill('SIGTERM');
        } catch {
          // Process already exited.
        }
      }
    };

    const outcome = (ok: boolean, message?: string): McpCallOutcome => {
      const body = finalRequest ?? initRequest();
      const request: McpCallRequestDetail = {
        transport: 'stdio',
        command: server.command,
        args: server.args,
        body,
        rawBody: JSON.stringify(body),
      };
      const rawResponse = finalResponse ? JSON.stringify(finalResponse) : '';
      const truncated = truncateBody(rawResponse);
      const rpcError = finalResponse ? rpcErrorMessage(finalResponse) : undefined;

      return {
        ok,
        testedAt: new Date(startedAt).toISOString(),
        latencyMs: Date.now() - startedAt,
        method: options.method,
        ...(finalResponse?.result !== undefined ? { result: finalResponse.result } : {}),
        ...(message || rpcError ? { error: message ?? rpcError ?? undefined } : {}),
        request,
        ...(rawResponse
          ? {
              responseBody: truncated.body,
              ...(truncated.truncated ? { responseTruncated: true } : {}),
            }
          : {}),
        ...(handshake ? { handshake } : {}),
      };
    };

    const finish = (ok: boolean, message?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      stopChild();
      resolve(outcome(ok, message));
    };

    const timer = setTimeout(
      () => finish(false, t('mcp.callTimeout', { ms: timeoutMs })),
      timeoutMs,
    );

    const send = (message: Record<string, unknown>) => {
      child.stdin.write(`${JSON.stringify(message)}\n`);
    };

    const request = (id: number, method: string, params: unknown) =>
      new Promise<JsonRpcResponse>((resolveRequest, rejectRequest) => {
        if (settled) return rejectRequest(new Error(t('mcp.callEnded')));
        const payload = buildRequest(id, method, params);
        finalRequest = payload;
        pending.set(id, { resolve: resolveRequest });

        child.stdin.write(`${JSON.stringify(payload)}\n`, (err) => {
          if (err) {
            pending.delete(id);
            rejectRequest(err);
          }
        });
      });

    child.on('error', (err) => {
      finish(false, t('mcp.spawnFailed', { message: err.message }));
    });

    child.on('exit', (code, signal) => {
      if (settled) return;
      const detail = stderr.trim().split(/\r?\n/).slice(-4).join('\n');
      finish(
        false,
        t('mcp.processExited', {
          status: signal ?? `code ${code}`,
          detail: detail ? t('mcp.detailSuffix', { detail }) : '',
        }),
      );
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > 8000) stderr = stderr.slice(-8000);
    });

    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let message: JsonRpcResponse;
        try {
          message = JSON.parse(trimmed) as JsonRpcResponse;
        } catch {
          continue;
        }
        if (typeof message.id === 'number' && pending.has(message.id)) {
          const entry = pending.get(message.id);
          pending.delete(message.id);
          entry?.resolve(message);
        }
      }
    });

    const run = async () => {
      try {
        const init = await request(
          1,
          'initialize',
          initRequest().params as Record<string, unknown>,
        );
        const initError = rpcErrorMessage(init);
        const initResult =
          init.result && typeof init.result === 'object'
            ? (init.result as Record<string, unknown>)
            : undefined;
        handshake = {
          ok: !initError,
          protocolVersion:
            typeof initResult?.protocolVersion === 'string'
              ? initResult.protocolVersion
              : PROTOCOL_VERSION,
          ...(initResult?.serverInfo !== undefined
            ? { serverInfo: initResult.serverInfo }
            : {}),
          ...(initError ? { error: initError } : {}),
        };
        if (initError) {
          finalResponse = init;
          finish(false, initError);
          return;
        }

        if (options.method === 'initialize') {
          finalResponse = init;
          finish(true);
          return;
        }

        send({ jsonrpc: '2.0', method: 'notifications/initialized' });
        const response = await request(2, options.method, options.params);
        finalResponse = response;
        const rpcError = rpcErrorMessage(response);
        finish(!rpcError, rpcError ?? undefined);
      } catch (err) {
        finish(false, err instanceof Error ? err.message : String(err));
      }
    };

    void run();
  });
}

export async function testMcpServer(
  server: McpServerConfig,
  options: McpTestOptions,
): Promise<McpCallOutcome> {
  const startedAt = Date.now();
  if (server.transport === 'stdio') return testStdio(server, options, startedAt);
  if (server.transport === 'sse') return testSse(server, options, startedAt);
  return testHttp(server, options, startedAt);
}

export { DEFAULT_TIMEOUT_MS as MCP_DEFAULT_TIMEOUT_MS, PROTOCOL_VERSION as MCP_PROTOCOL_VERSION };
