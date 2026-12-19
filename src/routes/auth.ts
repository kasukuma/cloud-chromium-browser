import crypto from 'node:crypto';
import { Router } from 'express';
import { config } from '../config';
import type { BrowserManager } from '../browser/browser-manager';
import { csrfProtection } from '../middleware/authentication';

function passwordMatches(candidate: string, expected: string): boolean {
  const left = crypto.createHash('sha256').update(candidate).digest();
  const right = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(left, right) && candidate.length === expected.length;
}

export function createAuthRouter(manager: BrowserManager): Router {
  const router = Router();
  router.get('/csrf', (req, res) => {
    req.session.csrfToken ??= crypto.randomBytes(32).toString('base64url');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ csrfToken: req.session.csrfToken });
  });

  router.get('/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ authenticated: Boolean(req.session.user), username: req.session.user?.username ?? null, csrfToken: req.session.csrfToken ?? null });
  });

  router.post('/login', csrfProtection, async (req, res, next) => {
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const expected = config.users[username];
    if (!expected || password.length > 256 || !passwordMatches(password, expected)) {
      await new Promise(resolve => setTimeout(resolve, 250));
      res.status(401).json({ error: 'ユーザー名またはパスワードが正しくありません。' }); return;
    }
    req.session.regenerate(error => {
      if (error) { next(error); return; }
      req.session.user = { username };
      req.session.csrfToken = crypto.randomBytes(32).toString('base64url');
      req.session.save(saveError => {
        if (saveError) { next(saveError); return; }
        res.json({ authenticated: true, username, csrfToken: req.session.csrfToken });
      });
    });
  });

  router.post('/logout', csrfProtection, async (req, res, next) => {
    const username = req.session.user?.username;
    if (username) await manager.closeOwner(username);
    req.session.destroy(error => {
      if (error) { next(error); return; }
      res.clearCookie('cloudium.sid', { httpOnly: true, secure: config.isProduction, sameSite: 'none', path: '/' });
      res.json({ ok: true });
    });
  });
  return router;
}
