import { Router } from 'express';
import type { BrowserManager } from '../browser/browser-manager';
import { requireAuthentication, csrfProtection } from '../middleware/authentication';

export function createBrowserRouter(manager: BrowserManager): Router {
  const router = Router();
  router.use(requireAuthentication);
  router.get('/', async (req, res, next) => {
    try {
      const session = await manager.getOrCreate(req.session.user!.username);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ sessionId: session.id, url: session.page.url(), connected: session.browser.isConnected() });
    } catch (error) { next(error); }
  });
  router.delete('/', csrfProtection, async (req, res, next) => {
    try { await manager.closeOwner(req.session.user!.username); res.json({ ok: true }); }
    catch (error) { next(error); }
  });
  return router;
}
