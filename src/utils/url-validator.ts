import dns from 'node:dns/promises';
import net from 'node:net';
import ipaddr from 'ipaddr.js';

export class UrlValidationError extends Error {
  constructor(message: string) { super(message); this.name = 'UrlValidationError'; }
}

export interface ResolvedTarget { url: URL; address: string; family: 4 | 6; }

function isPublicAddress(address: string): boolean {
  if (!net.isIP(address)) return false;
  try {
    const parsed = ipaddr.process(address);
    return parsed.range() === 'unicast';
  } catch { return false; }
}

export async function resolvePublicTarget(input: string | URL): Promise<ResolvedTarget> {
  let url: URL;
  try { url = input instanceof URL ? new URL(input.href) : new URL(input); }
  catch { throw new UrlValidationError('有効なURLを入力してください。'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new UrlValidationError('HTTP または HTTPS のURLのみ利用できます。');
  if (url.username || url.password) throw new UrlValidationError('URL内のユーザー名・パスワードは利用できません。');
  if (url.hash.length > 2048 || url.href.length > 4096) throw new UrlValidationError('URLが長すぎます。');
  const port = url.port ? Number(url.port) : (url.protocol === 'https:' ? 443 : 80);
  if (![80, 443].includes(port)) throw new UrlValidationError('接続先ポートはHTTP 80またはHTTPS 443に限定されています。');
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new UrlValidationError('ローカルまたは内部ネットワークのホストには接続できません。');
  }
  const literalFamily = net.isIP(hostname);
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = literalFamily ? [{ address: hostname, family: literalFamily }] : await dns.lookup(hostname, { all: true, verbatim: true });
  } catch { throw new UrlValidationError('ホスト名をDNSで解決できませんでした。'); }
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new UrlValidationError('DNS解決結果にプライベートまたは予約済みIPが含まれるため拒否しました。');
  }
  const selected = addresses[0];
  return { url, address: selected.address, family: selected.family as 4 | 6 };
}

export function isAllowedWebScheme(input: string): boolean {
  try { const url = new URL(input); return url.protocol === 'http:' || url.protocol === 'https:'; }
  catch { return false; }
}
