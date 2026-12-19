import type { Page } from 'playwright';
import { resolvePublicTarget } from '../utils/url-validator';

export async function navigate(page: Page, input: string): Promise<string> {
  const trimmed = input.trim();
  const candidate = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  const { url } = await resolvePublicTarget(candidate);
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  return page.url();
}

export async function goBack(page: Page): Promise<string> {
  await page.goBack({ waitUntil: 'domcontentloaded', timeout: 15_000 }).catch(() => null);
  return page.url();
}

export async function goForward(page: Page): Promise<string> {
  await page.goForward({ waitUntil: 'domcontentloaded', timeout: 15_000 }).catch(() => null);
  return page.url();
}

export async function reload(page: Page): Promise<string> {
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
  return page.url();
}
