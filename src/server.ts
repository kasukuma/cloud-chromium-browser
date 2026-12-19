import path from 'node:path';
import http from 'node:http';
import express from 'express';
import session from 'express-session';
import { config } from './config';
import { BrowserManager } from './browser/browser-manager';
import { applySecurity, rejectOversizedBody } from './middleware/security';
import { apiLimiter, authLimiter } from './middleware/rate-limit';
import { createAuthRouter } from './routes/auth';
import { createBrowserRouter } from './routes/browser';
import { checkChromiumVersion, healthRouter, setBrowserVersion } from './routes/health';
import { attachWebSocketServer } from './websocket/websocket-server';
import { OutboundProxy } from './utils/outbound-proxy';
import { logger } from './utils/logger';

async function main(): Promise<void> {
  const app = express();
  applySecurity(app);
  app.use(express.json({ limit: '16kb', strict: true }));
  app.use(rejectOversizedBody);
  const sessionMiddleware = session({
    name: 'cloudium.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: config.isProduction ? true : 'auto', sameSite: 'none', maxAge: config.sessionIdleMs, path: '/' },
  });
  app.use(sessionMiddleware);
  const manager = new BrowserManager();
  const proxy = new OutboundProxy(config.proxyPort);
  await proxy.start();
  logger.info(`Outbound security proxy listening on 127.0.0.1:${proxy.address().port}`);

  app.use('/health', healthRouter);
  app.use('/api/auth', authLimiter, createAuthRouter(manager));
  app.use('/api/browser', apiLimiter, createBrowserRouter(manager));
  const novncRoot = path.resolve(process.cwd(), 'node_modules/@novnc/novnc');
  app.use('/vendor/novnc', express.static(novncRoot, { fallthrough: false, immutable: true, maxAge: '1d' }));
  app.use(express.static(path.resolve(process.cwd(), 'public'), { index: false, maxAge: config.isProduction ? '1h' : 0 }));
  app.get('/', (_req, res) => res.sendFile(path.resolve(process.cwd(), 'public/index.html')));
  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = error instanceof Error ? error.message : 'Internal server error';
    logger.error('Request error', message);
    if (res.headersSent) return;
    const isValidation = /URL|DNS|プライベート|HTTP または|ポート|ホスト名/i.test(message);
    res.status(isValidation ? 400 : 500).json({ error: config.isProduction && !isValidation ? 'サーバー側でエラーが発生しました。' : message });
  });

  const server = http.createServer(app);
  const closeSockets = attachWebSocketServer(server, sessionMiddleware, manager);
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, '0.0.0.0', () => { server.removeListener('error', reject); resolve(); });
  });
  logger.info(`Cloud Chromium Browser listening on 0.0.0.0:${config.port}`);

  try {
    const version = await checkChromiumVersion();
    setBrowserVersion(version);
    logger.info(`Chromium version: ${version}`);
  } catch (error) {
    logger.error('Chromium startup version check failed', error);
  }

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received; shutting down browser sessions`);
    const force = setTimeout(() => process.exit(1), 20_000).unref();
    await manager.closeAll();
    await closeSockets().catch(() => undefined);
    await proxy.close().catch(() => undefined);
    await new Promise<void>(resolve => server.close(() => resolve()));
    clearTimeout(force);
    process.exit(0);
  };
  process.once('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.once('SIGINT', () => { void shutdown('SIGINT'); });
}

main().catch(error => { logger.error('Fatal startup error', error); process.exit(1); });
