import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export interface SessionUser { username: string; }
declare module 'express-session' {
  interface SessionData { user?: SessionUser; csrfToken?: string; }
}

export function requireAuthentication(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) { res.status(401).json({ error: 'ログインが必要です。' }); return; }
  next();
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  const supplied = req.get('x-csrf-token');
  const expected = req.session.csrfToken;
  if (!supplied || !expected || supplied.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
    res.status(403).json({ error: 'リクエストトークンが無効です。ページを再読み込みしてください。' }); return;
  }
  next();
}

export function originAllowed(originHeader: string | undefined, hostHeader: string | undefined, forwardedProto: string | undefined): boolean {
  if (!originHeader || !hostHeader) return false;
  try {
    const origin = new URL(originHeader);
    return origin.host.toLowerCase() === hostHeader.toLowerCase() && (origin.protocol === 'https:' || (origin.protocol === 'http:' && forwardedProto !== 'https'));
  } catch { return false; }
}
