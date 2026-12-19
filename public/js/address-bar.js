export class AddressBar {
  constructor({ getSocket, onError }) {
    this.getSocket = getSocket;
    this.onError = onError;
    this.sheet = document.getElementById('address-sheet');
    this.backdrop = document.getElementById('address-backdrop');
    this.input = document.getElementById('address-input');
    document.getElementById('address-trigger').addEventListener('click', () => this.open());
    document.getElementById('address-close').addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', () => this.close());
    document.getElementById('address-form').addEventListener('submit', event => this.submit(event));
    document.addEventListener('keydown', event => { if (event.key === 'Escape') this.close(); });
  }

  open() {
    const current = document.getElementById('address-current').textContent;
    this.input.value = current.startsWith('http') ? current : '';
    this.sheet.classList.add('open');
    this.sheet.setAttribute('aria-hidden', 'false');
    this.backdrop.hidden = false;
    requestAnimationFrame(() => this.backdrop.classList.add('open'));
    setTimeout(() => this.input.focus(), 80);
  }

  close() {
    this.sheet.classList.remove('open');
    this.sheet.setAttribute('aria-hidden', 'true');
    this.backdrop.classList.remove('open');
    setTimeout(() => { this.backdrop.hidden = true; }, 220);
    this.input.blur();
  }

  submit(event) {
    event.preventDefault();
    const value = this.input.value.trim();
    if (!value) return;
    const socket = this.getSocket();
    if (!socket?.isOpen()) { this.onError('ブラウザーとの接続が確立していません。'); return; }
    document.getElementById('connection-banner').dataset.loading = 'true';
    socket.send({ action: 'navigate', value });
    this.close();
  }

  static setCurrent(url) {
    const display = url === 'about:blank' ? 'URLを入力してページを開く' : url;
    document.getElementById('address-current').textContent = display;
    document.getElementById('address-current').title = display;
    document.getElementById('connection-banner').dataset.loading = 'false';
  }
}
