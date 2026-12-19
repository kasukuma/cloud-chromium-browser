import { chromium, type Browser } from 'playwright';
import { config } from '../config';
import fs from 'node:fs';

export async function launchChromium(env: NodeJS.ProcessEnv, headless = false): Promise<Browser> {
  const options: Parameters<typeof chromium.launch>[0] = {
    headless,
    env,
    args: headless
      ? ['--no-sandbox', '--disable-dev-shm-usage']
      : [
          '--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking',
          '--no-first-run', '--no-default-browser-check', '--disable-features=Translate,OptimizationHints',
          `--proxy-server=http://127.0.0.1:${config.proxyPort}`,
          '--proxy-bypass-list=<-loopback>', '--autoplay-policy=no-user-gesture-required',
          '--disable-popup-blocking', '--disable-sync', '--metrics-recording-only',
        ],
  };
  const executable = process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  if (executable) options.executablePath = executable;
  return chromium.launch(options);
}

export async function probeChromiumVersion(): Promise<string> {
  const browser = await launchChromium(process.env, true);
  try { return browser.version(); }
  finally { await browser.close(); }
}
