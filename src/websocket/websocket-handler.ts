import type { IncomingMessage } from 'node:http';
import net from 'node:net';
import { WebSocket, WebSocketServer } from 'ws';
import type { BrowserManager } from '../browser/browser-manager';
import { navigate, goBack, goForward, reload } from '../browser/navigation';
import { resolvePublicTarget } from '../utils/url-validator';

interface AuthenticatedRequest extends IncomingMessage { session?: { user?: { username: string }; csrfToken?: string }; }

export function registerVncSocket(server: WebSocketServer, manager: BrowserManager): void {
  server.on('connection', (ws, rawRequest) => {
    const req = rawRequest as AuthenticatedRequest;
    const parts = new URL(req.url ?? '/', 'http://localhost').pathname.split('/');
    const id = parts[2];
    const username = req.session?.user?.username;
    if (!username || !id) { ws.close(1008, 'Session not found'); return; }
    const session = manager.get(id, username);
    if (!session) { ws.close(1008, 'Session not found'); return; }
    const socket = net.connect(session.vncPort, '127.0.0.1');
    socket.on('data', data => {
      if (ws.readyState === WebSocket.OPEN) { manager.get(id, username); ws.send(data, { binary: true }); }
    });
    socket.on('error', () => ws.close(1011, 'VNC connection failed'));
    socket.on('close', () => { if (ws.readyState === WebSocket.OPEN) ws.close(); });
    ws.on('message', (data, isBinary) => {
      if (!isBinary || !Buffer.isBuffer(data) || data.length > 64 * 1024) { ws.close(1009, 'Invalid RFB frame'); return; }
      if (!socket.destroyed) { manager.get(id, username); socket.write(data); }
    });
    ws.on('close', () => socket.destroy());
    ws.on('error', () => socket.destroy());
  });
}

export function attachCommandSocket(server: WebSocketServer, manager: BrowserManager): void {
  server.on('connection', (ws, rawRequest) => {
    const req = rawRequest as AuthenticatedRequest;
    const username = req.session?.user?.username;
    if (!username) { ws.close(1008, 'Authentication required'); return; }
    let currentId: string | undefined;
    let messages = 0;
    let intervalStart = Date.now();
    const send = (payload: object) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload)); };
    ws.on('message', async raw => {
      if (typeof raw !== 'string' && !Buffer.isBuffer(raw)) return;
      if (raw.length > 4096) { ws.close(1009, 'Message too large'); return; }
      if (Date.now() - intervalStart > 10_000) { intervalStart = Date.now(); messages = 0; }
      if (++messages > 40) { ws.close(1008, 'Rate limit exceeded'); return; }
      let message: { action?: string; value?: string; csrfToken?: string };
      try { message = JSON.parse(raw.toString()) as typeof message; } catch { send({ type: 'error', message: '不正な操作メッセージです。' }); return; }
      if (!message.csrfToken || message.csrfToken !== req.session?.csrfToken) { send({ type: 'error', message: '操作トークンが無効です。ページを再読み込みしてください。' }); return; }
      try {
        const session = await manager.getOrCreate(username);
        currentId = session.id;
        const owned = manager.get(session.id, username);
        if (!owned) throw new Error('ブラウザーセッションが見つかりません。');
        if (message.action === 'connect') { send({ type: 'ready', sessionId: session.id, url: session.page.url() }); return; }
        if (message.action === 'navigate') {
          const { url } = await resolvePublicTarget(message.value ?? '');
          const current = await navigate(owned.page, url.href);
          send({ type: 'url', url: current });
        } else if (message.action === 'back') send({ type: 'url', url: await goBack(owned.page) });
        else if (message.action === 'forward') send({ type: 'url', url: await goForward(owned.page) });
        else if (message.action === 'reload') send({ type: 'url', url: await reload(owned.page) });
        else if (message.action === 'insertText') {
          const text = message.value ?? '';
          if (!text || text.length > 2000) throw new Error('入力テキストは1〜2000文字にしてください。');
          await owned.page.keyboard.insertText(text);
          send({ type: 'inserted' });
        } else if (message.action === 'close') { await manager.closeOwner(username); send({ type: 'closed' }); }
        else send({ type: 'error', message: '未対応の操作です。' });
      } catch (error) { send({ type: 'error', message: error instanceof Error ? error.message : 'ブラウザー操作に失敗しました。' }); }
    });
    ws.on('close', () => { void currentId; });
  });
}
