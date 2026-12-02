import { buildApp } from './app.js';

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '127.0.0.1';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`无效的 PORT：${process.env.PORT}`);
  process.exit(1);
}

const app = await buildApp();

try {
  await app.listen({ port, host });
  app.log.info(`Models Monitor 已启动：http://${host}:${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

const shutdown = async (signal: string) => {
  app.log.info(`收到 ${signal}，正在关闭…`);
  await app.close();
  process.exit(0);
};

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
