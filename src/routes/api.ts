import type { FastifyInstance } from 'fastify';
import { HttpError } from '../errors.js';
import {
  listModels,
  probeChat,
  testConnection,
  testEmbedding,
  testRerank,
  type TestOutcome,
} from '../llm/client.js';
import {
  describeModelType,
  identifyModel,
  type ModelInfo,
  type ModelProfile,
} from '../models/identify.js';
import {
  buildProbes,
  interpretProbe,
  type DeepProbeResult,
} from '../models/probes.js';
import type { ProviderStore } from '../store.js';
import type {
  HistoryResult,
  ImportProviderInput,
  ModelListResult,
  Provider,
  ProviderCheck,
  ProviderInput,
  ProviderKind,
  PublicProvider,
} from '../types.js';
import { maskApiKey, normalizeBaseUrl, requireText } from '../util.js';

interface ProviderBody {
  name?: unknown;
  kind?: unknown;
  baseUrl?: unknown;
  apiKey?: unknown;
}

interface ImportEntry extends ProviderBody {
  model?: unknown;
  models?: unknown;
}

interface ConnectionBody {
  providerId?: unknown;
  kind?: unknown;
  baseUrl?: unknown;
  apiKey?: unknown;
}

interface TestBody extends ConnectionBody {
  model?: unknown;
  prompt?: unknown;
  timeoutMs?: unknown;
  maxTokens?: unknown;
}

interface ModelListBody extends ConnectionBody {
  timeoutMs?: unknown;
}

interface ModelInfoBody extends ConnectionBody {
  model?: unknown;
  timeoutMs?: unknown;
}

interface DeepProbeBody extends ConnectionBody {
  model?: unknown;
  timeoutMs?: unknown;
}

const providerProperties = {
  name: { type: 'string' },
  kind: { type: 'string', enum: ['openai', 'anthropic'] },
  baseUrl: { type: 'string' },
  apiKey: { type: 'string' },
} as const;

const connectionProperties = {
  providerId: { type: 'string' },
  kind: providerProperties.kind,
  baseUrl: { type: 'string' },
  apiKey: { type: 'string' },
} as const;

const testBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ...connectionProperties,
    model: { type: 'string' },
    prompt: { type: 'string', maxLength: 2_000 },
    timeoutMs: { type: 'integer', minimum: 1_000, maximum: 120_000 },
    maxTokens: { type: 'integer', minimum: 1, maximum: 4_096 },
  },
} as const;

const modelListBodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ...connectionProperties,
    timeoutMs: { type: 'integer', minimum: 1_000, maximum: 120_000 },
  },
} as const;

const modelInfoBodySchema = {
  type: 'object',
  additionalProperties: false,
  required: ['model'],
  properties: {
    ...connectionProperties,
    model: { type: 'string' },
    timeoutMs: { type: 'integer', minimum: 1_000, maximum: 120_000 },
  },
} as const;

const deepProbeBodySchema = {
  type: 'object',
  additionalProperties: false,
  required: ['model'],
  properties: {
    ...connectionProperties,
    model: { type: 'string' },
    timeoutMs: { type: 'integer', minimum: 1_000, maximum: 120_000 },
  },
} as const;

const importBodySchema = {
  type: 'object',
  required: ['providers'],
  additionalProperties: false,
  properties: {
    providers: {
      type: 'array',
      minItems: 1,
      maxItems: 200,
      items: {
        type: 'object',
        required: ['name', 'kind', 'baseUrl'],
        additionalProperties: false,
        properties: {
          ...providerProperties,
          // v1 exports carried a single model, v2 exports carry a model name list.
          model: { type: 'string' },
          models: {
            type: 'array',
            maxItems: 200,
            items: { type: 'string', maxLength: 200 },
          },
        },
      },
    },
  },
} as const;

function parseKind(value: unknown): ProviderKind {
  if (value === 'openai' || value === 'anthropic') return value;
  throw new HttpError(400, 'kind 必须是 "openai" 或 "anthropic"');
}

function parseProviderInput(body: ProviderBody, current?: Provider): ProviderInput {
  const name =
    body.name === undefined && current ? current.name : requireText(body.name, 'name', 80);
  const kind = body.kind === undefined && current ? current.kind : parseKind(body.kind);
  const baseUrl =
    body.baseUrl === undefined && current
      ? current.baseUrl
      : normalizeBaseUrl(requireText(body.baseUrl, 'baseUrl', 500));

  const input: ProviderInput = { name, kind, baseUrl };
  if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
    input.apiKey = body.apiKey.trim();
  }
  return input;
}

function toHistoryResult(result: ModelListResult): HistoryResult {
  return {
    ok: result.ok,
    testedAt: result.fetchedAt,
    latencyMs: result.latencyMs,
    models: result.models,
    ...(result.status !== undefined ? { status: result.status } : {}),
    ...(result.error ? { error: result.error } : {}),
    ...(result.responseHeaders ? { responseHeaders: result.responseHeaders } : {}),
    ...(result.responseBody !== undefined ? { responseBody: result.responseBody } : {}),
    ...(result.responseTruncated ? { responseTruncated: true } : {}),
  };
}

function safeParseJson(text: string | undefined): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Finds the model's own entry inside various /models response shapes. */
function findModelEntry(payload: unknown, model: string): Record<string, unknown> | null {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : undefined;
  const data = root?.data;
  const nested =
    data && typeof data === 'object' ? (data as Record<string, unknown>).models : undefined;

  for (const bucket of [data, root?.models, nested]) {
    if (!Array.isArray(bucket)) continue;
    for (const item of bucket) {
      if (typeof item === 'string') {
        if (item === model) return { id: item };
        continue;
      }
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      const id = record.id ?? record.name ?? record.model;
      if (id === model) return record;
    }
  }
  return null;
}

/**
 * Resolves the connection settings for an ad-hoc request: body values win,
 * stored provider values fill the gaps, an empty apiKey falls back to the key
 * already saved for that provider.
 */
function resolveTarget(body: ConnectionBody, store: ProviderStore) {
  const stored =
    typeof body.providerId === 'string' && body.providerId
      ? store.get(body.providerId)
      : undefined;

  if (typeof body.providerId === 'string' && body.providerId && !stored) {
    throw new HttpError(404, 'Provider 不存在');
  }

  const kind = body.kind === undefined ? stored?.kind : parseKind(body.kind);
  if (!kind) throw new HttpError(400, '缺少 kind');

  const baseUrl =
    body.baseUrl === undefined && stored
      ? stored.baseUrl
      : normalizeBaseUrl(requireText(body.baseUrl, 'baseUrl', 500));

  const apiKey =
    typeof body.apiKey === 'string' && body.apiKey.trim()
      ? body.apiKey.trim()
      : (stored?.apiKey ?? '');

  return {
    stored,
    providerName: stored?.name ?? '临时配置',
    kind,
    baseUrl,
    apiKey,
  };
}

export async function registerApiRoutes(
  app: FastifyInstance,
  deps: { store: ProviderStore },
): Promise<void> {
  const { store } = deps;

  const toPublic = (provider: Provider): PublicProvider => {
    const { apiKey, ...rest } = provider;
    return {
      ...rest,
      apiKeyMasked: maskApiKey(apiKey),
      hasApiKey: apiKey.length > 0,
      models: store.modelsFor(provider.id),
    };
  };

  app.get('/api/health', async () => ({
    ok: true,
    service: 'models-monitor',
    uptimeSeconds: Math.round(process.uptime()),
  }));

  app.get('/api/providers', async () => ({
    providers: store.list().map(toPublic),
  }));

  app.get<{ Params: { id: string } }>('/api/providers/:id', async (request) => {
    const provider = store.get(request.params.id);
    if (!provider) throw new HttpError(404, 'Provider 不存在');
    return { provider: toPublic(provider) };
  });

  app.post<{ Body: ProviderBody }>(
    '/api/providers',
    {
      schema: {
        body: {
          type: 'object',
          required: ['name', 'kind', 'baseUrl'],
          additionalProperties: false,
          properties: providerProperties,
        },
      },
    },
    async (request, reply) => {
      const provider = await store.create(parseProviderInput(request.body));
      reply.code(201);
      return { provider: toPublic(provider) };
    },
  );

  app.put<{ Params: { id: string }; Body: ProviderBody }>(
    '/api/providers/:id',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          properties: providerProperties,
        },
      },
    },
    async (request) => {
      const current = store.get(request.params.id);
      if (!current) throw new HttpError(404, 'Provider 不存在');
      const updated = await store.update(current.id, parseProviderInput(request.body, current));
      if (!updated) throw new HttpError(404, 'Provider 不存在');
      return { provider: toPublic(updated) };
    },
  );

  app.delete<{ Params: { id: string } }>('/api/providers/:id', async (request) => {
    const removed = await store.remove(request.params.id);
    if (!removed) throw new HttpError(404, 'Provider 不存在');
    return { ok: true };
  });

  app.post<{ Params: { id: string }; Body: { name?: unknown } }>(
    '/api/providers/:id/models',
    {
      schema: {
        body: {
          type: 'object',
          required: ['name'],
          additionalProperties: false,
          properties: { name: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      const provider = store.get(request.params.id);
      if (!provider) throw new HttpError(404, 'Provider 不存在');

      const name = requireText(request.body.name, 'name', 200);
      const result = await store.addModel(provider.id, name);
      if (!result) throw new HttpError(404, 'Provider 不存在');

      const updated = store.get(provider.id);
      if (!updated) throw new HttpError(404, 'Provider 不存在');

      reply.code(result.created ? 201 : 200);
      return {
        model: result.model,
        provider: toPublic(updated),
        created: result.created,
      };
    },
  );

  app.delete<{ Params: { id: string } }>('/api/models/:id', async (request) => {
    const removed = await store.removeModel(request.params.id);
    if (!removed) throw new HttpError(404, '模型记录不存在');
    return { ok: true };
  });

/**
 * Provider-level connectivity check: calls the model listing endpoint.
 * Succeeds without needing a model id, and returns the discovered models.
 */
app.post<{ Body: ModelListBody }>(
  '/api/provider-check',
  { schema: { body: modelListBodySchema } },
  async (request) => {
    const body = request.body ?? {};
    const target = resolveTarget(body, store);
    const timeoutMs = typeof body.timeoutMs === 'number' ? body.timeoutMs : undefined;
    const listed = await listModels(
      { kind: target.kind, baseUrl: target.baseUrl, apiKey: target.apiKey },
      { ...(timeoutMs !== undefined ? { timeoutMs } : {}) },
    );
    const result = listed.result;

    const check: ProviderCheck = {
      ok: result.ok,
      checkedAt: result.fetchedAt,
      latencyMs: result.latencyMs,
      ...(result.status !== undefined ? { status: result.status } : {}),
      ...(result.ok ? { modelCount: result.models.length } : {}),
      ...(result.error ? { error: result.error } : {}),
    };

    const updated = target.stored
      ? await store.setCheck(target.stored.id, check)
      : undefined;

    await store.recordModelList(
      target.stored?.id ?? null,
      target.providerName,
      toHistoryResult(result),
      listed.request,
    );

    // Identify every model from the same /models payload, so the table can
    // expand details without issuing one request per row.
    const payload = safeParseJson(result.responseBody);
    const modelProfiles: Record<string, ModelProfile> = {};
    for (const name of result.models) {
      modelProfiles[name] = identifyModel({
        model: name,
        kind: target.kind,
        metadata: findModelEntry(payload, name),
      });
    }

    return {
      check,
      models: result.models,
      modelTypes: Object.fromEntries(result.models.map((name) => [name, describeModelType(name)])),
      modelProfiles,
      provider: updated ? toPublic(updated) : null,
    };
  },
);

  app.get('/api/config/export', async (_request, reply) => {
    const exportedAt = new Date().toISOString();
    const payload = {
      format: 'models-monitor/config',
      version: 2,
      exportedAt,
      providers: store.list().map((provider) => ({
        name: provider.name,
        kind: provider.kind,
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        models: store.modelsFor(provider.id).map((model) => model.name),
      })),
    };
    const filename = `models-monitor-config-${exportedAt.slice(0, 10)}.json`;

    return reply
      .header('content-type', 'application/json; charset=utf-8')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .send(JSON.stringify(payload, null, 2));
  });

  app.post<{ Body: { providers: ImportEntry[] } }>(
    '/api/config/import',
    { schema: { body: importBodySchema } },
    async (request) => {
      const entries = request.body?.providers ?? [];
      const inputs = entries.map((entry, index) => {
        try {
          const input = parseProviderInput(entry);
          const names = new Set<string>();

          if (typeof entry.model === 'string' && entry.model.trim()) {
            names.add(entry.model.trim());
          }
          if (Array.isArray(entry.models)) {
            for (const name of entry.models) {
              if (typeof name === 'string' && name.trim()) names.add(name.trim());
            }
          }

          const imported: ImportProviderInput = { ...input, models: [...names] };
          return imported;
        } catch (err) {
          if (err instanceof HttpError) {
            throw new HttpError(400, `第 ${index + 1} 个配置无效：${err.message}`);
          }
          throw err;
        }
      });

      return store.importProviders(inputs);
    },
  );

  app.post<{ Body: TestBody }>(
    '/api/test',
    { schema: { body: testBodySchema } },
    async (request) => {
      const body = request.body ?? {};
      const target = resolveTarget(body, store);
      const model = requireText(body.model, 'model', 200);

      const timeoutMs = typeof body.timeoutMs === 'number' ? body.timeoutMs : undefined;
      const maxTokens = typeof body.maxTokens === 'number' ? body.maxTokens : undefined;
      const type = describeModelType(model);

      if (type.category === 'image' || type.category === 'audio') {
        const unsupported = target.stored ? store.get(target.stored.id) : undefined;
        return {
          result: {
            ok: false,
            testedAt: new Date().toISOString(),
            latencyMs: 0,
            model,
            error: `模型识别为「${type.label}」，当前仅支持对话、向量、重排模型的可用性测试`,
          },
          request: null,
          provider: unsupported ? toPublic(unsupported) : null,
        };
      }

      const connection = {
        kind: target.kind,
        baseUrl: target.baseUrl,
        model,
        apiKey: target.apiKey,
      };
      const simpleOptions = { ...(timeoutMs !== undefined ? { timeoutMs } : {}) };

      let outcome: TestOutcome;
      let requestType: 'chat' | 'embedding' | 'rerank' = 'chat';

      if (type.category === 'embedding') {
        outcome = await testEmbedding(connection, simpleOptions);
        requestType = 'embedding';
      } else if (type.category === 'rerank') {
        outcome = await testRerank(connection, simpleOptions);
        requestType = 'rerank';
      } else {
        outcome = await testConnection(connection, {
          ...(typeof body.prompt === 'string' ? { prompt: body.prompt } : {}),
          ...(timeoutMs !== undefined ? { timeoutMs } : {}),
          ...(maxTokens !== undefined ? { maxTokens } : {}),
        });
      }

      await store.recordTest(
        target.stored?.id ?? null,
        target.providerName,
        model,
        outcome.result,
        outcome.request,
        requestType,
      );
      const updated = target.stored ? store.get(target.stored.id) : undefined;

      return {
        result: outcome.result,
        request: outcome.request,
        provider: updated ? toPublic(updated) : null,
      };
    },
  );

  app.post<{ Body: ModelListBody }>(
    '/api/models',
    { schema: { body: modelListBodySchema } },
    async (request) => {
      const body = request.body ?? {};
      const target = resolveTarget(body, store);

      const timeoutMs = typeof body.timeoutMs === 'number' ? body.timeoutMs : undefined;
      const listed = await listModels(
        { kind: target.kind, baseUrl: target.baseUrl, apiKey: target.apiKey },
        { ...(timeoutMs !== undefined ? { timeoutMs } : {}) },
      );

      await store.recordModelList(
        target.stored?.id ?? null,
        target.providerName,
        toHistoryResult(listed.result),
        listed.request,
      );

      return { result: listed.result };
    },
  );

  app.post<{ Body: ModelInfoBody }>(
    '/api/model-info',
    { schema: { body: modelInfoBodySchema } },
    async (request) => {
      const body = request.body ?? {};
      const target = resolveTarget(body, store);
      const model = requireText(body.model, 'model', 200);
      const timeoutMs = typeof body.timeoutMs === 'number' ? body.timeoutMs : undefined;

      const listed = await listModels(
        { kind: target.kind, baseUrl: target.baseUrl, apiKey: target.apiKey },
        { ...(timeoutMs !== undefined ? { timeoutMs } : {}) },
      );

      await store.recordModelList(
        target.stored?.id ?? null,
        target.providerName,
        toHistoryResult(listed.result),
        listed.request,
      );

      const metadata = findModelEntry(safeParseJson(listed.result.responseBody), model);
      const info: ModelInfo = {
        providerName: target.providerName,
        model,
        kind: target.kind,
        baseUrl: target.baseUrl,
        metadata,
        modelsCount: listed.result.models.length,
        listOk: listed.result.ok,
        listError: listed.result.ok ? null : (listed.result.error ?? '获取模型列表失败'),
        profile: identifyModel({ model, kind: target.kind, metadata }),
      };

      return { info };
    },
  );

  app.post<{ Body: DeepProbeBody }>(
    '/api/model-deep-info',
    { schema: { body: deepProbeBodySchema } },
    async (request) => {
      const body = request.body ?? {};
      const target = resolveTarget(body, store);
      const model = requireText(body.model, 'model', 200);
      const type = describeModelType(model);

      if (type.category !== 'chat' && type.category !== 'reasoning') {
        throw new HttpError(400, `「${type.label}」暂不支持深度能力探测`);
      }

      const timeoutMs = typeof body.timeoutMs === 'number' ? body.timeoutMs : undefined;
      const probes: DeepProbeResult[] = [];

      for (const definition of buildProbes(target.kind, model)) {
        if (definition.skipped || !definition.body) {
          probes.push({
            id: definition.id,
            label: definition.label,
            ok: false,
            supported: null,
            latencyMs: 0,
            skipped: true,
            ...(definition.note ? { note: definition.note } : {}),
          });
          continue;
        }

        const outcome = await probeChat(
          { kind: target.kind, baseUrl: target.baseUrl, model, apiKey: target.apiKey },
          definition.body,
          { ...(timeoutMs !== undefined ? { timeoutMs } : {}) },
        );

        await store.recordProbe(
          target.stored?.id ?? null,
          target.providerName,
          model,
          outcome.result,
          outcome.request,
        );

        const interpreted = interpretProbe(definition.id, outcome.result);
        probes.push({
          id: definition.id,
          label: definition.label,
          ok: outcome.result.ok,
          supported: interpreted.supported,
          latencyMs: outcome.result.latencyMs,
          ...(outcome.result.status !== undefined ? { status: outcome.result.status } : {}),
          detail: (
            outcome.result.ok
              ? (outcome.result.reply ?? 'HTTP 200')
              : (outcome.result.error ?? '请求失败')
          ).slice(0, 200),
          ...(interpreted.note ? { note: interpreted.note } : {}),
        });
      }

      return { model, providerName: target.providerName, probes };
    },
  );

  app.get<{ Querystring: { limit?: string; offset?: string; providerId?: string } }>(
    '/api/history',
    async (request) => {
      const requested = Number(request.query.limit);
      const limit = Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : 20;
      const requestedOffset = Number(request.query.offset);
      const offset =
        Number.isFinite(requestedOffset) && requestedOffset > 0 ? Math.floor(requestedOffset) : 0;
      const providerId =
        typeof request.query.providerId === 'string' && request.query.providerId
          ? request.query.providerId
          : undefined;

      return {
        history: store.historyList(limit, providerId, offset),
        total: store.historyCount(providerId),
      };
    },
  );

  app.delete<{ Querystring: { providerId?: string } }>(
    '/api/history',
    async (request) => {
      const providerId =
        typeof request.query.providerId === 'string' && request.query.providerId
          ? request.query.providerId
          : undefined;

      if (providerId && !store.get(providerId)) {
        throw new HttpError(404, 'Provider 不存在');
      }

      const removed = await store.clearHistory(providerId);
      return { removed };
    },
  );
}
