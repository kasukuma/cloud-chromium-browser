import { BrowserUI } from './browser-ui.js';
import { AddressBar } from './address-bar.js';
import { BrowserControls } from './browser-controls.js';
import { SocketClient } from './websocket-client.js';

const $ = id => document.getElementById(id);
const state = { csrfToken: null, username: null, sessionId: null, socket: null, browser: null };
const loginView = $('login-view');
const browserView = $('browser-view');
const setLoginError = message => { $('login-error').textContent = message || ''; };

async function request(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (state.csrfToken && options.method && options.method !== 'GET') headers.set('x-csrf-token', state.csrfToken);
  const response = await fetch(url, { ...options, headers, credentials: 'same-origin' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

async function bootstrap() {
  try {
    const csrf = await request('/api/auth/csrf');
    state.csrfToken = csrf.csrfToken;
    const me = await request('/api/auth/me');
    if (me.csrfToken) state.csrfToken = me.csrfToken;
    if (me.authenticated) await enterBrowser(me.username);
    else loginView.hidden = false;
  } catch (error) { loginView.hidden = false; setLoginError(error.message); }
}

async function enterBrowser(username) {
  state.username = username;
  $('user-label').textContent = username;
  $('logout-button').hidden = false;
  loginView.hidden = true;
  browserView.hidden = false;
  const browserUI = new BrowserUI({ onUrl: url => AddressBar.setCurrent(url), onError: showError });
  state.browser = browserUI;
  new AddressBar({ getSocket: () => state.socket, onError: showError });
  new BrowserControls({ getSocket: () => state.socket, getSessionId: () => state.sessionId, onError: showError, onLogout: logout });
  try {
    const session = await request('/api/browser');
    state.sessionId = session.sessionId;
    $('session-meta').textContent = `SESSION ${session.sessionId.slice(0, 8).toUpperCase()}`;
    state.socket = new SocketClient({ csrfToken: state.csrfToken, onMessage: handleSocketMessage, onState: browserUI.setConnection.bind(browserUI), onError: showError });
    await state.socket.connect();
    await browserUI.connect(`/vnc/${encodeURIComponent(session.sessionId)}`);
    state.socket.send({ action: 'connect' });
    if (session.url && session.url !== 'about:blank') AddressBar.setCurrent(session.url);
  } catch (error) { showError(error.message); browserUI.setConnection('error'); }
}

function handleSocketMessage(message) {
  if (message.type === 'url') { AddressBar.setCurrent(message.url); state.browser?.setLoading(false); }
  if (message.type === 'ready') { state.sessionId = message.sessionId; if (message.url !== 'about:blank') AddressBar.setCurrent(message.url); }
  if (message.type === 'error') { state.browser?.setLoading(false); showError(message.message); }
  if (message.type === 'closed') { state.browser?.disconnect(); }
}

function showError(message) {
  $('error-message').textContent = message || 'エラーが発生しました。';
  $('error-toast').hidden = false;
  clearTimeout(showError.timer);
  showError.timer = setTimeout(() => { $('error-toast').hidden = true; }, 7000);
}

async function logout() {
  try { await request('/api/auth/logout', { method: 'POST', body: '{}' }); }
  catch (error) { showError(error.message); return; }
  state.socket?.close();
  state.browser?.disconnect();
  state.username = null;
  state.sessionId = null;
  state.csrfToken = null;
  browserView.hidden = true;
  $('logout-button').hidden = true;
  loginView.hidden = false;
  await bootstrap();
}

$('login-form').addEventListener('submit', async event => {
  event.preventDefault();
  setLoginError('');
  const username = $('username').value.trim();
  const password = $('password').value;
  try {
    const result = await request('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    state.csrfToken = result.csrfToken;
    $('password').value = '';
    await enterBrowser(result.username);
  } catch (error) { setLoginError(error.message); }
});
$('logout-button').addEventListener('click', () => { void logout(); });
$('dismiss-error').addEventListener('click', () => { $('error-toast').hidden = true; });
window.addEventListener('pagehide', () => state.socket?.close());
void bootstrap();
