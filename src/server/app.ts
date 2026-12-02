import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { HttpError } from './errors.js';
import { registerApiRoutes } from './routes/api.js';
import { ProviderStore } from './store.js';

export interface AppOptions {
  dataDir?: string;
  logger?: boolean;
  /** Renderer assets. Electron passes the unpacked resources directory. */
  webDir?: string;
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

  // Must be set before routes are registered: Fastify snapshots the handler
  // into each route's context at registration time.
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: error.message });
    }

    const fastifyError = error as FastifyError;
    if (fastifyError.validation) {
      const detail = fastifyError.message.replace(/^body\//, '');
      return reply.code(400).send({ error: `参数不合法：${detail}` });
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
      .send({ error: status === 500 ? '服务内部错误' : fastifyError.message });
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
