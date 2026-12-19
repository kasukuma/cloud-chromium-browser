import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { resolvePublicTarget } from './url-validator';

export class OutboundProxy {
  private server?: http.Server;
  constructor(private readonly port: number) {}

  async start(): Promise<void> {
    this.server = http.createServer((req, res) => { void this.handleHttp(req, res); });
    this.server.on('connect', (req, client, head) => { void this.handleConnect(req, client as net.Socket, head); });
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(this.port, '127.0.0.1', () => { this.server!.removeListener('error', reject); resolve(); });
    });
  }

  private async handleHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    let target;
    try {
      const raw = req.url ?? '';
      const url = raw.startsWith('http://') || raw.startsWith('https://') ? raw : `${req.headers.host ? `http://${req.headers.host}` : ''}${raw}`;
      target = await resolvePublicTarget(url);
    } catch (error) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', connection: 'close' });
      res.end(error instanceof Error ? error.message : 'Blocked by outbound policy');
      return;
    }
    const { url } = target;
    const client = http.request({
      hostname: target.address,
      family: target.family,
      port: Number(url.port || (url.protocol === 'https:' ? 443 : 80)),
      method: req.method,
      path: `${url.pathname}${url.search}`,
      headers: { ...req.headers, host: url.host, connection: 'close' },
      timeout: 30_000,
    }, upstream => {
      res.writeHead(upstream.statusCode ?? 502, upstream.statusMessage, upstream.headers);
      upstream.pipe(res);
    });
    client.on('timeout', () => client.destroy(new Error('Upstream timeout')));
    client.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end('Upstream connection failed'); });
    req.pipe(client);
  }

  private async handleConnect(req: http.IncomingMessage, client: net.Socket, head: Buffer): Promise<void> {
    let target;
    try { target = await resolvePublicTarget(`https://${req.url ?? ''}`); }
    catch {
      client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    const upstream = net.connect({ host: target.address, family: target.family, port: Number(target.url.port || 443) });
    upstream.setTimeout(30_000);
    upstream.once('connect', () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) upstream.write(head);
      upstream.pipe(client);
      client.pipe(upstream);
    });
    upstream.on('timeout', () => upstream.destroy());
    upstream.on('error', () => client.destroy());
    client.on('error', () => upstream.destroy());
    client.on('close', () => upstream.destroy());
  }

  address(): AddressInfo { return this.server?.address() as AddressInfo; }
  async close(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>(resolve => this.server!.close(() => resolve()));
    this.server = undefined;
  }
}
