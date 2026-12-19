export class BrowserControls {
  constructor({ getSocket, getSessionId, onError }) {
    this.getSocket = getSocket;
    this.getSessionId = getSessionId;
    this.onError = onError;
    document.getElementById('back-button').addEventListener('click', () => this.send('back'));
    document.getElementById('forward-button').addEventListener('click', () => this.send('forward'));
    document.getElementById('reload-button').addEventListener('click', () => this.send('reload'));
    const sheet = document.getElementById('text-sheet');
    document.getElementById('text-entry-toggle').addEventListener('click', () => this.openText());
    document.getElementById('text-close').addEventListener('click', () => this.closeText());
    document.getElementById('text-form').addEventListener('submit', event => {
      event.preventDefault();
      const input = document.getElementById('text-input');
      const value = input.value;
      if (!value) return;
      this.send('insertText', value);
      input.value = '';
      this.closeText();
    });
    sheet.addEventListener('keydown', event => { if (event.key === 'Escape') this.closeText(); });
  }

  send(action, value) {
    const socket = this.getSocket();
    if (!socket?.isOpen()) { this.onError('ブラウザーとの接続が確立していません。'); return; }
    if (action === 'reload') document.getElementById('connection-banner').dataset.loading = 'true';
    socket.send({ action, value });
  }

  openText() {
    const sheet = document.getElementById('text-sheet');
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    setTimeout(() => document.getElementById('text-input').focus(), 80);
  }

  closeText() {
    const sheet = document.getElementById('text-sheet');
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
    document.getElementById('text-input').blur();
  }
}
