/**
 * Session & Storage Manager for FeedbackLab Web SDK
 */

const ANONYMOUS_ID_KEY = 'feedbacklab_anonymous_id';
const SESSION_ID_KEY = 'feedbacklab_session_id';
const USER_ID_KEY = 'feedbacklab_user_id';

function generateUUID(): string {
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

export class SessionManager {
  private anonymousId: string;
  private sessionId: string | null = null;
  private userId: string | null = null;

  constructor() {
    let existingAnonId = safeGetStorage('local', ANONYMOUS_ID_KEY);
    if (!existingAnonId) {
      existingAnonId = `anon_${generateUUID()}`;
      safeSetStorage('local', ANONYMOUS_ID_KEY, existingAnonId);
    }
    this.anonymousId = existingAnonId;
    this.sessionId = safeGetStorage('session', SESSION_ID_KEY);
    this.userId = safeGetStorage('local', USER_ID_KEY);
  }

  public getAnonymousId(): string {
    return this.anonymousId;
  }

  public getSessionId(): string | null {
    return this.sessionId;
  }

  public setSessionId(id: string): void {
    this.sessionId = id;
    safeSetStorage('session', SESSION_ID_KEY, id);
  }

  public getUserId(): string | null {
    return this.userId;
  }

  public setUserId(id: string): void {
    this.userId = id;
    safeSetStorage('local', USER_ID_KEY, id);
  }
}
