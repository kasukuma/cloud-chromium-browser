import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedWebScheme, resolvePublicTarget } from '../src/utils/url-validator';

test('only HTTP and HTTPS schemes are considered web navigation', () => {
  assert.equal(isAllowedWebScheme('https://example.com'), true);
  assert.equal(isAllowedWebScheme('http://example.com'), true);
  assert.equal(isAllowedWebScheme('file:///etc/passwd'), false);
  assert.equal(isAllowedWebScheme('javascript:alert(1)'), false);
  assert.equal(isAllowedWebScheme('data:text/html,x'), false);
});

test('private, loopback, link-local, and metadata IPs are blocked after resolution', async () => {
  for (const url of [
    'http://127.0.0.1/', 'http://10.0.0.5/', 'http://172.16.2.1/',
    'http://192.168.1.1/', 'http://169.254.169.254/', 'http://[::1]/',
    'http://[fc00::1]/', 'http://[fe80::1]/', 'http://localhost/',
  ]) await assert.rejects(resolvePublicTarget(url), error => error instanceof Error, `expected blocked: ${url}`);
});

test('URL credentials, other ports, and non-HTTP schemes are rejected', async () => {
  await assert.rejects(resolvePublicTarget('https://name:password@1.1.1.1/'));
  await assert.rejects(resolvePublicTarget('http://1.1.1.1:8080/'));
  await assert.rejects(resolvePublicTarget('file:///etc/passwd'));
});

test('a known globally routable IPv4 address is accepted as a pinned target', async () => {
  const result = await resolvePublicTarget('https://1.1.1.1/path');
  assert.equal(result.address, '1.1.1.1');
  assert.equal(result.url.protocol, 'https:');
});
