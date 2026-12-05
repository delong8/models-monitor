import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { HttpError } from './errors.js';
import { parseAcceptLanguage, runWithLanguage, t } from './i18n.js';
import { registerApiRoutes } from './routes/api.js';
import { ProviderStore } from './store.js';

export interface AppOptions {
  dataDir?: string;
  logger?: boolean;
  /** Renderer assets. Electron passes the unpacked resources directory. */
  webDir?: string;
}

function validationDetail(error: FastifyError): string {
  const issue = error.validation?.[0];
  if (!issue) return error.message;

  const path = issue.instancePath.replace(/^\//, '').replace(/\//g, '.');
  const field = path || 'body';
  const params = issue.params as Record<string, unknown>;

  if (issue.keyword === 'required') {
    const missing = typeof params.missingProperty === 'string' ? params.missingProperty : '';
    return t('error.required', { field: path ? `${path}.${missing}` : missing });
  }
  if (issue.keyword === 'type') {
    return t('error.fieldType', { field, type: String(params.type ?? '') });
  }
  if (issue.keyword === 'enum') {
    const values = Array.isArray(params.allowedValues) ? params.allowedValues.join(' / ') : '';
    return t('error.fieldEnum', { field, values });
  }
  if (issue.keyword === 'additionalProperties') {
    return t('error.unexpectedField', {
      field: String(params.additionalProperty ?? field),
    });
  }
  return issue.message ?? error.message;
}

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      options.logger === false ? false : { level: process.env.LOG_LEVEL ?? 'info' },
    bodyLimit: 256 * 1024,
  });

  const webDir = options.webDir ?? path.resolve(process.cwd(), 'dist', 'renderer');
  const store = await ProviderStore.open(
    options.dataDir ?? process.env.DATA_DIR ?? 'data',
  );

  // Every request runs inside the language negotiated from Accept-Language so
  // helpers deep in the call stack can localize diagnostics without threading it.
  app.addHook('onRequest', (request, _reply, done) => {
    runWithLanguage(parseAcceptLanguage(request.headers['accept-language']), done);
  });

  // Must be set before routes are registered: Fastify snapshots the handler
  // into each route's context at registration time.
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: error.message });
    }

    const fastifyError = error as FastifyError;
    if (fastifyError.validation) {
      const detail = validationDetail(fastifyError);
      return reply.code(400).send({ error: t('error.invalidBody', { detail }) });
    }

    request.log.error({ err: error }, 'request failed');
    const status =
      typeof fastifyError.statusCode === 'number' &&
      fastifyError.statusCode >= 400 &&
      fastifyError.statusCode < 500
        ? fastifyError.statusCode
        : 500;
    return reply
      .code(status)
      .send({ error: status === 500 ? t('error.internal') : fastifyError.message });
  });

  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send({ error: t('error.notFound') });
  });

  await mkdir(webDir, { recursive: true });

  await app.register(fastifyStatic, {
    root: webDir,
    cacheControl: false,
    // Local tool: never let the browser keep stale HTML/CSS/JS between edits.
    setHeaders: (reply) => {
      reply.header('cache-control', 'no-store');
      reply.header('x-content-type-options', 'nosniff');
      reply.header('referrer-policy', 'no-referrer');
      reply.header(
        'content-security-policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      );
    },
  });

  await app.register(async (instance) => {
    await registerApiRoutes(instance, { store });
  });

  return app;
}
