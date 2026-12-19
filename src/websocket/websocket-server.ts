import { ServerResponse, type IncomingMessage, type Server } from 'node:http';
import { WebSocketServer } from 'ws';
import type { BrowserManager } from '../browser/browser-manager';
import type { Request, Response } from 'express';
import type { RequestHandler } from 'express';
import { originAllowed } from '../middleware/authentication';
import { attachCommandSocket, registerVncSocket } from './websocket-handler';

interface SessionRequest extends IncomingMessage { session?: { user?: { username: string } }; }

export function attachWebSocketServer(httpServer: Server, sessionMiddleware: RequestHandler, manager: BrowserManager): () => Promise<void> {
  const commands = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  const vnc = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: false, handleProtocols: protocols => protocols.has('binary') ? 'binary' : false });
  attachCommandSocket(commands, manager);
  registerVncSocket(vnc, manager);

  httpServer.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws' && !url.pathname.startsWith('/vnc/')) { socket.destroy(); return; }
    const host = req.headers['x-forwarded-host']?.toString().split(',')[0].trim() ?? req.headers.host;
    const forwardedProto = req.headers['x-forwarded-proto']?.toString().split(',')[0].trim();
    if (!originAllowed(req.headers.origin, host, forwardedProto)) { socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); socket.destroy(); return; }
    const response = new ServerResponse(req);
    sessionMiddleware(req as Request, response as Response, error => {
      const authReq = req as SessionRequest;
      if (error || !authReq.session?.user?.username) { socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n'); socket.destroy(); return; }
      const target = url.pathname === '/ws' ? commands : vnc;
      target.handleUpgrade(req, socket, head, ws => target.emit('connection', ws, req));
    });
  });

  return async () => {
    await Promise.all([new Promise<void>(resolve => commands.close(() => resolve())), new Promise<void>(resolve => vnc.close(() => resolve()))]);
  };
}
