import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { navigate, goBack, goForward, reload } from '../src/browser/navigation';

function testPage() {
  let current = 'about:blank';
  const calls: string[] = [];
  const page = {
    async goto(url: string) { current = url; calls.push(`goto:${url}`); },
    async goBack() { calls.push('back'); return null; },
    async goForward() { calls.push('forward'); return null; },
    async reload() { calls.push('reload'); },
    url() { return current; },
  };
  return { page: page as unknown as Page, calls };
}

test('navigation canonicalizes a bare host and drives Playwright page.goto', async () => {
  const { page, calls } = testPage();
  const result = await navigate(page, '1.1.1.1');
  assert.equal(result, 'https://1.1.1.1/');
  assert.deepEqual(calls, ['goto:https://1.1.1.1/']);
});

test('history and reload actions are forwarded to the current page', async () => {
  const { page, calls } = testPage();
  await goBack(page);
  await goForward(page);
  await reload(page);
  assert.deepEqual(calls, ['back', 'forward', 'reload']);
});

test('navigation refuses local schemes and nonstandard ports before calling Chromium', async () => {
  const { page, calls } = testPage();
  await assert.rejects(navigate(page, 'file:///etc/passwd'), /HTTP または HTTPS/);
  await assert.rejects(navigate(page, 'http://1.1.1.1:8080'), /ポート/);
  assert.deepEqual(calls, []);
});
