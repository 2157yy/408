export interface CloudUser {
  id: string;
  username: string;
  displayName: string;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

type Listener = () => void;

class CloudSyncController {
  user: CloudUser | null = null;
  status: SyncStatus = 'idle';
  lastSyncedAt: string | null = null;
  lastError: string | null = null;
  initialized = false;
  apiAvailable = true;

  private listeners = new Set<Listener>();

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  setStatus(status: SyncStatus, extra?: { lastSyncedAt?: string | null; lastError?: string | null }) {
    this.status = status;
    if (extra?.lastSyncedAt !== undefined) this.lastSyncedAt = extra.lastSyncedAt;
    if (extra?.lastError !== undefined) this.lastError = extra.lastError;
    this.emit();
  }

  async init(): Promise<CloudUser | null> {
    if (this.initialized) return this.user;
    try {
      const resp = await fetch('/api/auth/me', { credentials: 'include' });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        // Pure static preview without Cloudflare Pages Functions
        this.apiAvailable = false;
        this.initialized = true;
        this.emit();
        return null;
      }
      if (!resp.ok) {
        this.apiAvailable = resp.status !== 404 && resp.status !== 503;
        this.initialized = true;
        this.emit();
        return null;
      }
      const data = (await resp.json()) as { user: CloudUser | null };
      this.user = data.user;
      this.apiAvailable = true;
      this.initialized = true;
      this.emit();
      return this.user;
    } catch {
      this.apiAvailable = false;
      this.initialized = true;
      this.emit();
      return null;
    }
  }

  async register(username: string, password: string): Promise<CloudUser> {
    const resp = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = (await resp.json().catch(() => ({}))) as { user?: CloudUser; error?: string };
    if (!resp.ok || !data.user) {
      throw new Error(data.error || '注册失败，请检查账号和密码');
    }
    this.user = data.user;
    this.apiAvailable = true;
    this.emit();
    return data.user;
  }

  async login(username: string, password: string): Promise<CloudUser> {
    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = (await resp.json().catch(() => ({}))) as { user?: CloudUser; error?: string };
    if (!resp.ok || !data.user) {
      throw new Error(data.error || '账号或密码不正确');
    }
    this.user = data.user;
    this.apiAvailable = true;
    this.emit();
    return data.user;
  }

  async logout(): Promise<void> {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    this.user = null;
    this.status = 'idle';
    this.lastSyncedAt = null;
    this.lastError = null;
    this.emit();
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const resp = await fetch('/api/auth/change-password', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || '修改密码失败');
    }
  }

  async fetchEnglishState(): Promise<{ state: unknown | null; updatedAt: string | null; revision: number }> {
    const resp = await fetch('/api/sync/english', { credentials: 'include' });
    if (!resp.ok) throw new Error('拉取云端英语数据失败');
    const data = (await resp.json()) as { state: unknown | null; updatedAt: string | null; revision?: number };
    return { state: data.state, updatedAt: data.updatedAt, revision: data.revision || 0 };
  }

  async pushEnglishState(
    state: unknown,
    options?: { keepalive?: boolean; baseRevision?: number }
  ): Promise<{ updatedAt: string; revision: number; merged: boolean; state?: unknown } | null> {
    if (!this.user) return null;
    this.setStatus('syncing', { lastError: null });
    try {
      const resp = await fetch('/api/sync/english', {
        method: 'PUT',
        credentials: 'include',
        keepalive: Boolean(options?.keepalive),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state, baseRevision: options?.baseRevision }),
      });
      if (!resp.ok) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `同步失败 (${resp.status})`);
      }
      const data = (await resp.json()) as {
        updatedAt?: string;
        revision?: number;
        merged?: boolean;
        state?: unknown;
      };
      const ts = data.updatedAt || new Date().toISOString();
      this.setStatus('synced', { lastSyncedAt: ts, lastError: null });
      return {
        updatedAt: ts,
        revision: data.revision || (options?.baseRevision || 0) + 1,
        merged: Boolean(data.merged),
        state: data.state,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '网络异常';
      this.setStatus('error', { lastError: msg });
      return null;
    }
  }

  async fetch408Mastered(): Promise<string[] | null> {
    if (!this.user) return null;
    try {
      const resp = await fetch('/api/sync/408', { credentials: 'include' });
      if (!resp.ok) return null;
      const data = (await resp.json()) as { mastered: string[] | null };
      return data.mastered;
    } catch {
      return null;
    }
  }

  async push408Mastered(mastered: string[]): Promise<void> {
    if (!this.user) return;
    try {
      await fetch('/api/sync/408', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mastered }),
      });
    } catch {
      // keep local copy safe
    }
  }
}

export const cloudSync = new CloudSyncController();
