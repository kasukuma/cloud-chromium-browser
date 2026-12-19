import crypto from 'node:crypto';

function intEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  const value = raw === undefined ? fallback : Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function readUsers(): Record<string, string> {
  const raw = process.env.AUTH_USERS_JSON;
  if (!raw) {
    if (process.env.NODE_ENV === 'production') throw new Error('AUTH_USERS_JSON is required in production');
    return { demo: 'change-this-password-now' };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error('AUTH_USERS_JSON must be valid JSON'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('AUTH_USERS_JSON must be an object of username:password pairs');
  const entries = Object.entries(parsed as Record<string, unknown>);
  if (!entries.length || entries.length > 100) throw new Error('AUTH_USERS_JSON must contain 1 to 100 users');
  const users: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const [name, password] of entries) {
    if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(name) || typeof password !== 'string' || password.length < 12 || password.length > 256) {
      throw new Error('Usernames must be 1-64 simple characters and passwords 12-256 characters');
    }
    users[name] = password;
  }
  return users;
}

const secret = process.env.SESSION_SECRET ?? (process.env.NODE_ENV !== 'production' ? crypto.randomBytes(32).toString('hex') : '');
if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');

export const config = Object.freeze({
  port: intEnv('PORT', 3000, 1024, 65535),
  sessionSecret: secret,
  users: readUsers(),
  maxBrowserSessions: intEnv('MAX_BROWSER_SESSIONS', 1, 1, 8),
  sessionIdleMs: intEnv('SESSION_IDLE_MINUTES', 30, 5, 240) * 60_000,
  viewportWidth: intEnv('BROWSER_VIEWPORT_WIDTH', 1280, 800, 1920),
  viewportHeight: intEnv('BROWSER_VIEWPORT_HEIGHT', 800, 600, 1200),
  proxyPort: intEnv('OUTBOUND_PROXY_PORT', 8899, 1024, 65535),
  isProduction: process.env.NODE_ENV === 'production',
});
