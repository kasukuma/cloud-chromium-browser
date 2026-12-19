import helmet from 'helmet';
import type { Express, Request, Response, NextFunction } from 'express';

export function applySecurity(app: Express): void {
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({
    xFrameOptions: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'self'", 'https://*.manus.computer'],
        upgradeInsecureRequests: null,
      },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'no-referrer' },
  }));
}

export function rejectOversizedBody(req: Request, res: Response, next: NextFunction): void {
  const size = Number(req.headers['content-length'] ?? 0);
  if (Number.isFinite(size) && size > 16_384) { res.status(413).json({ error: 'Request body too large' }); return; }
  next();
}
