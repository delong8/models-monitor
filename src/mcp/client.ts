import { spawn } from 'node:child_process';
import type {
  McpCallOutcome,
  McpCallRequestDetail,
  McpHandshake,
  McpServerConfig,
} from '../types.js';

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
  if (!response) return '未收到 JSON-RPC 响应';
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
      throw new Error(`请求超时（${timeoutMs} ms）`);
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
      const statusMessage = `HTTP ${initExchange.status}`;
      error =
        initError ??
        `initialize 失败（${statusMessage}）：${initExchange.rawBody.slice(0, 300) || '空响应'}`;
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
        error = `HTTP ${exchange.status}：${exchange.rawBody.slice(0, 300) || '空响应'}`;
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

function testSse(
  server: McpServerConfig,
  options: McpTestOptions,
  startedAt: number,
): McpCallOutcome {
  const headers = { ...server.headers, accept: 'text/event-stream' };
  return {
    ok: false,
    testedAt: new Date(startedAt).toISOString(),
    latencyMs: 0,
    method: options.method,
    error: 'SSE 传输的调用测试暂未支持，请将服务配置为 HTTP 或使用 stdio。',
    request: {
      transport: 'sse',
      httpMethod: 'GET',
      url: server.url,
      headers: maskHeaders(headers),
    },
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
      env: { ...process.env, ...server.env },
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
      () => finish(false, `调用超时（${timeoutMs} ms）`),
      timeoutMs,
    );

    const send = (message: Record<string, unknown>) => {
      child.stdin.write(`${JSON.stringify(message)}\n`);
    };

    const request = (id: number, method: string, params: unknown) =>
      new Promise<JsonRpcResponse>((resolveRequest, rejectRequest) => {
        if (settled) return rejectRequest(new Error('调用已结束'));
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
      finish(false, `无法启动命令：${err.message}`);
    });

    child.on('exit', (code, signal) => {
      if (settled) return;
      const detail = stderr.trim().split(/\r?\n/).slice(-4).join('\n');
      finish(
        false,
        `MCP 进程已退出（${signal ?? `code ${code}`}）${detail ? `：${detail}` : ''}`,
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
