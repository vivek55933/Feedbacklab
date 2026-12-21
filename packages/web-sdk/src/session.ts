/**
 * Session & Storage Manager for FeedbackLab Web SDK
 */

const ANONYMOUS_ID_KEY = 'feedbacklab_anonymous_id';
const SESSION_ID_KEY = 'feedbacklab_session_id';
const SESSION_KEY_SCOPE = 'feedbacklab_session_scope';
const SESSION_ACTIVITY_KEY = 'feedbacklab_session_activity';
const USER_ID_KEY = 'feedbacklab_user_id';

export function generateSdkUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function safeGetStorage(type: 'local' | 'session', key: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const storage = type === 'local' ? window.localStorage : window.sessionStorage;
    return storage?.getItem(key) || null;
  } catch {
    return null;
  }
}

function safeSetStorage(type: 'local' | 'session', key: string, val: string): void {
  try {
    if (typeof window === 'undefined') return;
    const storage = type === 'local' ? window.localStorage : window.sessionStorage;
    storage?.setItem(key, val);
  } catch {
    // Ignore private browsing or cross-origin iframe security exceptions
  }
}

function safeRemoveStorage(type: 'local' | 'session', key: string): void {
  try {
    if (typeof window === 'undefined') return;
    const storage = type === 'local' ? window.localStorage : window.sessionStorage;
    storage?.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

export class SessionManager {
  private anonymousId: string;
  private sessionId: string | null = null;
  private sessionScope: string | null = null;
  private lastActivityAt: number = 0;
  private userId: string | null = null;

  constructor() {
    let existingAnonId = safeGetStorage('local', ANONYMOUS_ID_KEY);
    if (!existingAnonId) {
      existingAnonId = `anon_${generateSdkUUID()}`;
      safeSetStorage('local', ANONYMOUS_ID_KEY, existingAnonId);
    }
    this.anonymousId = existingAnonId;
    this.sessionId = safeGetStorage('session', SESSION_ID_KEY);
    this.sessionScope = safeGetStorage('session', SESSION_KEY_SCOPE);
    const rawActivity = safeGetStorage('session', SESSION_ACTIVITY_KEY);
    this.lastActivityAt = rawActivity ? Number(rawActivity) || 0 : 0;
    this.userId = safeGetStorage('local', USER_ID_KEY);
  }

  public getAnonymousId(): string {
    return this.anonymousId;
  }

  public getSessionId(): string | null {
    return this.sessionId;
  }

  public isSessionValidForScope(scope: string, timeoutMs: number): boolean {
    if (!this.sessionId || this.sessionScope !== scope) return false;
    if (!this.lastActivityAt) return true;
    return Date.now() - this.lastActivityAt < timeoutMs;
  }

  public setSessionId(id: string, scope?: string): void {
    this.sessionId = id;
    this.lastActivityAt = Date.now();
    safeSetStorage('session', SESSION_ID_KEY, id);
    safeSetStorage('session', SESSION_ACTIVITY_KEY, String(this.lastActivityAt));
    if (scope) {
      this.sessionScope = scope;
      safeSetStorage('session', SESSION_KEY_SCOPE, scope);
    }
  }

  public touchSession(): void {
    if (!this.sessionId) return;
    this.lastActivityAt = Date.now();
    safeSetStorage('session', SESSION_ACTIVITY_KEY, String(this.lastActivityAt));
  }

  public clearSession(): void {
    this.sessionId = null;
    this.sessionScope = null;
    this.lastActivityAt = 0;
    safeRemoveStorage('session', SESSION_ID_KEY);
    safeRemoveStorage('session', SESSION_KEY_SCOPE);
    safeRemoveStorage('session', SESSION_ACTIVITY_KEY);
  }

  public getUserId(): string | null {
    return this.userId;
  }

  public setUserId(id: string): void {
    this.userId = id;
    safeSetStorage('local', USER_ID_KEY, id);
  }

  public clearUserId(): void {
    this.userId = null;
    safeRemoveStorage('local', USER_ID_KEY);
  }
}
