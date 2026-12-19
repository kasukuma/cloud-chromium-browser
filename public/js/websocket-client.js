export class SocketClient {
  constructor({ csrfToken, onMessage, onState, onError }) {
    this.csrfToken = csrfToken;
    this.onMessage = onMessage;
    this.onState = onState;
    this.onError = onError;
    this.socket = null;
  }

  connect() {
    this.onState('connecting');
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.socket = new WebSocket(`${protocol}//${location.host}/ws`);
    this.socket.addEventListener('open', () => this.onState('connected'));
    this.socket.addEventListener('close', event => {
      this.onState('error');
      if (event.code !== 1000) this.onError('操作通信が切断されました。再読み込みして再接続してください。');
    });
    this.socket.addEventListener('error', () => this.onError('操作通信へ接続できませんでした。'));
    this.socket.addEventListener('message', event => {
      try { this.onMessage(JSON.parse(event.data)); }
      catch { this.onError('サーバーからの応答を読み取れませんでした。'); }
    });
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('操作通信への接続がタイムアウトしました。')), 12_000);
      this.socket.addEventListener('open', () => { clearTimeout(timeout); resolve(); }, { once: true });
      this.socket.addEventListener('close', () => { clearTimeout(timeout); reject(new Error('操作通信に接続できませんでした。')); }, { once: true });
    });
  }

  send(message) {
    if (!this.isOpen()) return false;
    this.socket.send(JSON.stringify({ ...message, csrfToken: this.csrfToken }));
    return true;
  }

  isOpen() { return this.socket?.readyState === WebSocket.OPEN; }
  close() { this.socket?.close(1000, 'Client closed'); this.socket = null; }
}
