import RFB from '/vendor/novnc/core/rfb.js';

export class BrowserUI {
  constructor({ onUrl, onError }) {
    this.container = document.getElementById('vnc-screen');
    this.placeholder = document.getElementById('viewport-placeholder');
    this.onUrl = onUrl;
    this.onError = onError;
    this.rfb = null;
    this.connected = false;
  }

  connect(path) {
    this.disconnect();
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const rfbUrl = `${scheme}//${location.host}${path}`;
    this.rfb = new RFB(this.container, rfbUrl, { wsProtocols: ['binary'] });
    this.rfb.scaleViewport = true;
    this.rfb.resizeSession = false;
    this.rfb.showDotCursor = true;
    this.rfb.viewOnly = false;
    this.rfb.addEventListener('connect', () => {
      this.connected = true;
      this.setConnection('connected');
      this.placeholder.classList.add('done');
      setTimeout(() => { this.placeholder.hidden = true; }, 450);
    });
    this.rfb.addEventListener('disconnect', event => {
      this.connected = false;
      this.placeholder.hidden = false;
      this.placeholder.classList.remove('done');
      this.setConnection('error');
      if (event.detail?.clean === false) this.onError('画面接続が切れました。ページを再読み込みして再接続してください。');
    });
    this.rfb.addEventListener('credentialsrequired', () => this.onError('VNC認証設定に問題があります。'));
    this.rfb.addEventListener('securityfailure', event => this.onError(event.detail?.reason || '画面接続の認証に失敗しました。'));
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('リモート画面への接続がタイムアウトしました。')), 20_000);
      this.rfb.addEventListener('connect', () => { clearTimeout(timeout); resolve(); }, { once: true });
      this.rfb.addEventListener('disconnect', () => { clearTimeout(timeout); reject(new Error('VNC画面接続を確立できませんでした。')); }, { once: true });
    });
  }

  setConnection(state) {
    const status = document.getElementById('connection-status');
    const banner = document.getElementById('connection-banner');
    status.dataset.state = state;
    banner.dataset.state = state;
    const labels = { connected: '接続済み', connecting: '接続中', disconnected: '未接続', error: '接続エラー' };
    document.getElementById('connection-label').textContent = labels[state] || state;
    banner.querySelector('span:last-child').textContent = state === 'connected' ? 'Chromium の実画面に接続しました' : state === 'error' ? '画面接続に問題があります' : 'ブラウザー画面へ接続しています';
  }

  setLoading(loading) { document.getElementById('connection-banner').dataset.loading = String(loading); }

  disconnect() {
    if (this.rfb) { this.rfb.disconnect(); this.rfb = null; }
    this.connected = false;
  }
}
