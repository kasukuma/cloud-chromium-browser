import test from 'node:test';
import assert from 'node:assert/strict';
import { originAllowed } from '../src/middleware/authentication';
import { BrowserManager } from '../src/browser/browser-manager';

test('session lookup never returns a session for an unknown id or owner', () => {
  const manager = new BrowserManager();
  assert.equal(manager.get('not-a-real-session', 'alice'), undefined);
  assert.equal(manager.get('not-a-real-session', 'bob'), undefined);
});

test('websocket Origin must match the public host and use the expected secure scheme', () => {
  assert.equal(originAllowed('https://browser.example.com', 'browser.example.com', 'https'), true);
  assert.equal(originAllowed('https://attacker.example', 'browser.example.com', 'https'), false);
  assert.equal(originAllowed('http://browser.example.com', 'browser.example.com', 'https'), false);
  assert.equal(originAllowed(undefined, 'browser.example.com', 'https'), false);
});

test('Render deployment has real-browser runtime files rather than a screenshot mock', async () => {
  const fs = await import('node:fs/promises');
  const dockerfile = await fs.readFile('Dockerfile', 'utf8');
  const browserSource = await fs.readFile('src/browser/browser-session.ts', 'utf8');
  const displayClient = await fs.readFile('public/js/browser-ui.js', 'utf8');
  assert.match(dockerfile, /playwright install[\s\S]*chromium/);
  assert.match(dockerfile, /xvfb[\s\S]*x11vnc/);
  assert.match(browserSource, /launchChromium\(env,\s*false\)/);
  assert.match(displayClient, /new RFB\(/);
  assert.doesNotMatch(displayClient, /setInterval\([^)]*screenshot/i);
});
