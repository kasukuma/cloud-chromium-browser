import { Router } from 'express';
import { probeChromiumVersion } from '../browser/chromium';

export const healthRouter = Router();
let browserVersion = 'not-checked';
export function setBrowserVersion(version: string): void { browserVersion = version; }

healthRouter.get('/', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ status: 'ok', chromium: browserVersion, time: new Date().toISOString() });
});

export async function checkChromiumVersion(): Promise<string> { return probeChromiumVersion(); }
