import { config } from '../config';
import { createBrowserSession, type ManagedBrowserSession } from './browser-session';

export class BrowserManager {
  private readonly sessions = new Map<string, ManagedBrowserSession>();
  private readonly pending = new Map<string, Promise<ManagedBrowserSession>>();
  private readonly reservedDisplays = new Set<number>();
  private readonly idleTimers = new Map<string, NodeJS.Timeout>();

  async getOrCreate(owner: string): Promise<ManagedBrowserSession> {
    const existing = [...this.sessions.values()].find(session => session.owner === owner);
    if (existing?.browser.isConnected()) { existing.lastSeenAt = Date.now(); this.scheduleIdleClose(existing); return existing; }
    if (existing) {
      this.sessions.delete(existing.id);
      this.reservedDisplays.delete(existing.display);
      void existing.close();
    }
    const pending = this.pending.get(owner);
    if (pending) return pending;
    if (this.sessions.size + this.pending.size >= config.maxBrowserSessions) throw new Error('同時ブラウザー数の上限です。ほかのセッションを閉じてから再試行してください。');
    let display = 100;
    while (this.reservedDisplays.has(display)) display++;
    this.reservedDisplays.add(display);
    const slot = display - 100;
    const creation = createBrowserSession(owner, slot).then(session => {
      this.sessions.set(session.id, session);
      this.scheduleIdleClose(session);
      return session;
    }).catch(error => {
      this.reservedDisplays.delete(display);
      throw error;
    }).finally(() => { this.pending.delete(owner); });
    this.pending.set(owner, creation);
    return creation;
  }

  get(id: string, owner: string): ManagedBrowserSession | undefined {
    const session = this.sessions.get(id);
    if (!session || session.owner !== owner || !session.browser.isConnected()) return undefined;
    session.lastSeenAt = Date.now();
    this.scheduleIdleClose(session);
    return session;
  }

  async closeOwner(owner: string): Promise<void> {
    const pending = this.pending.get(owner);
    if (pending) await pending.catch(() => undefined);
    for (const [id, session] of this.sessions) if (session.owner === owner) await this.remove(id, session);
  }

  async closeAll(): Promise<void> {
    await Promise.allSettled([...this.pending.values()]);
    const all = [...this.sessions.entries()];
    await Promise.all(all.map(([id, session]) => this.remove(id, session)));
  }

  private scheduleIdleClose(session: ManagedBrowserSession): void {
    const oldTimer = this.idleTimers.get(session.id);
    if (oldTimer) clearTimeout(oldTimer);
    const timer = setTimeout(() => { this.idleTimers.delete(session.id); void this.closeIfIdle(session.id); }, config.sessionIdleMs + 1000);
    timer.unref();
    this.idleTimers.set(session.id, timer);
  }

  private async closeIfIdle(id: string): Promise<void> {
    const session = this.sessions.get(id);
    if (!session) return;
    const remaining = config.sessionIdleMs - (Date.now() - session.lastSeenAt);
    if (remaining > 0) { this.scheduleIdleClose(session); return; }
    await this.remove(id, session);
  }

  private async remove(id: string, session: ManagedBrowserSession): Promise<void> {
    const timer = this.idleTimers.get(id);
    if (timer) clearTimeout(timer);
    this.idleTimers.delete(id);
    this.sessions.delete(id);
    this.reservedDisplays.delete(session.display);
    await session.close();
  }
}
