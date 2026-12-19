import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import type { Browser, Page } from 'playwright';
import { config } from '../config';
import { launchChromium } from './chromium';
import { isAllowedWebScheme } from '../utils/url-validator';
import { logger } from '../utils/logger';

export interface ManagedBrowserSession {
  id: string;
  owner: string;
  browser: Browser;
  page: Page;
  display: number;
  vncPort: number;
  createdAt: number;
  lastSeenAt: number;
  xvfb: ChildProcess;
  vnc: ChildProcess;
  close(): Promise<void>;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function spawnService(command: string, args: string[], env: NodeJS.ProcessEnv): ChildProcess {
  const child = spawn(command, args, { env, stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr?.on('data', chunk => logger.warn(`browser process ${command}`, String(chunk).trim()));
  child.once('error', error => logger.error(`${command} failed`, error));
  return child;
}

export async function createBrowserSession(owner: string, slot: number): Promise<ManagedBrowserSession> {
  const display = 100 + slot;
  const vncPort = 5900 + slot;
  const env = { ...process.env, DISPLAY: `:${display}` };
  const xvfb = spawnService('Xvfb', [`:${display}`, '-screen', '0', `${config.viewportWidth}x${config.viewportHeight}x24`, '-nolisten', 'tcp', '-ac'], env);
  let browser: Browser | undefined;
  let vnc: ChildProcess | undefined;
  try {
    await sleep(450);
    if (xvfb.exitCode !== null) throw new Error('仮想ディスプレイを起動できませんでした。');
    vnc = spawnService('x11vnc', ['-display', `:${display}`, '-rfbport', String(vncPort), '-localhost', '-forever', '-shared', '-nopw', '-noxdamage', '-quiet'], env);
    await sleep(300);
    if (vnc.exitCode !== null) throw new Error('VNC画面サーバーを起動できませんでした。');
    browser = await launchChromium(env, false);
    const context = await browser.newContext({ viewport: { width: config.viewportWidth, height: config.viewportHeight }, acceptDownloads: false, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.route('**/*', async route => {
      const requestUrl = route.request().url();
      if (!isAllowedWebScheme(requestUrl)) { await route.abort('blockedbyclient'); return; }
      await route.continue();
    });
    const session: ManagedBrowserSession = {
      id: crypto.randomBytes(18).toString('base64url'), owner, browser, page, display, vncPort, createdAt: Date.now(), lastSeenAt: Date.now(), xvfb, vnc,
      async close() {
        if (browser?.isConnected()) await browser.close().catch(() => undefined);
        for (const child of [vnc, xvfb]) {
          if (child && child.exitCode === null) { child.kill('SIGTERM'); await Promise.race([new Promise<void>(resolve => child.once('exit', () => resolve())), sleep(1500)]); if (child.exitCode === null) child.kill('SIGKILL'); }
        }
      },
    };
    return session;
  } catch (error) {
    await browser?.close().catch(() => undefined);
    for (const child of [vnc, xvfb]) if (child && child.exitCode === null) child.kill('SIGKILL');
    throw error;
  }
}
