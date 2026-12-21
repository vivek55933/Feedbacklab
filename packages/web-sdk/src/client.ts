import type {
  FeedbackLabOptions,
  FeedbackLabConstructorConfig,
  ConversationalFeedbackOptions,
  ConversationalSubmitData,
  ConversationalAnswerData,
  ConversationalSkipData,
  FormDto,
  SdkStatus,
  SdkDiagnostics,
  SdkValidateResponse,
  SdkSessionResponse,
  ApiResponse,
<<<<<<< HEAD
  FormContext,
} from './types';
import { SessionManager } from './session';
=======
} from '@feedbacklab/shared';
import { SessionManager, generateSdkUUID } from './session';
>>>>>>> 99f1bd1 (silent user intelligence)
import { WidgetRenderer } from './widget';
import { ConversationalWidgetRenderer } from './conversationalWidget';


interface TrackOptions {
  keepalive?: boolean;
  dedupeWindowMs?: number;
  eventId?: string;
}

export class FeedbackLabClient {
  public readonly version = '1.1.0';

  private publishableKey: string | null = null;
  private apiHost: string = 'http://localhost:4000';
  private debug: boolean = false;
  private initialized: boolean = false;
  private connected: boolean = false;
  private projectId: string | null = null;
  private projectName: string | null = null;
  private environmentId: string | null = null;
  private environment: string | null = null;
  private brandName: string = 'Encatch';
  private defaultAutoStartSession: boolean = true;
  private lastEvent: string | null = null;
  private lastError: string | null = null;

  private autoTrackPageViews: boolean = true;
  private autoTrackExit: boolean = true;
  private sessionTimeoutMs: number = 30 * 60 * 1000;
  private maxRetries: number = 2;

  private initPromise: Promise<{ connected: boolean; projectId?: string; environment?: string; error?: string }> | null = null;
  private initCacheKey: string | null = null;
  private sessionPromise: Promise<string | null> | null = null;
  private lifecycleBound: boolean = false;

  private currentPath: string | null = null;
  private previousPath: string | null = null;
  private currentPageEnteredAt: number = 0;
  private recentEventFingerprints = new Map<string, number>();

  private diagnostics: SdkDiagnostics = {
    eventsSent: 0,
    eventsSucceeded: 0,
    eventsFailed: 0,
    duplicatesBlocked: 0,
    queuedRetries: 0,
    lastSyncAt: null,
    recentFailures: [],
  };

  private sessionManager: SessionManager;
  private widgetRenderer: WidgetRenderer;
  private conversationalRenderer: ConversationalWidgetRenderer;

  constructor(config?: FeedbackLabConstructorConfig) {
    this.sessionManager = new SessionManager();
    this.widgetRenderer = new WidgetRenderer();
    this.conversationalRenderer = new ConversationalWidgetRenderer();

    if (config) {
      this.publishableKey = config.publishableKey || config.apiKey || null;
      this.projectId = config.projectId || null;
      if (config.apiHost) this.apiHost = config.apiHost.replace(/\/$/, '');
      if (config.debug !== undefined) this.debug = Boolean(config.debug);
      if (config.brandName) this.brandName = config.brandName;
      if (config.autoStartSession !== undefined) this.defaultAutoStartSession = config.autoStartSession;
    }
  }

  private log(...args: unknown[]): void {
    if (this.debug) {
      console.log('[FeedbackLab SDK]', ...args);
    }
  }

  private logError(...args: unknown[]): void {
    console.error('[FeedbackLab SDK Error]', ...args);
  }

  private getOrigin(): string {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'http://localhost';
  }

  private getCurrentPath(): string {
    if (typeof window === 'undefined' || !window.location) return '/';
    return `${window.location.pathname || '/'}${window.location.search || ''}`;
  }

  private getSessionScope(): string {
    return `${this.publishableKey || ''}::${this.getOrigin()}`;
  }

  private recordFailure(eventName: string, error: string): void {
    this.diagnostics.eventsFailed += 1;
    this.lastError = error;
    this.diagnostics.recentFailures = [
      { eventName, error, timestamp: new Date().toISOString() },
      ...this.diagnostics.recentFailures,
    ].slice(0, 15);
  }

  private isDuplicateFingerprint(eventName: string, properties: Record<string, unknown>, windowMs: number): boolean {
    if (windowMs <= 0) return false;
    const now = Date.now();
    // Clean stale keys periodically
    if (this.recentEventFingerprints.size > 100) {
      for (const [k, ts] of this.recentEventFingerprints.entries()) {
        if (now - ts > 10000) this.recentEventFingerprints.delete(k);
      }
    }

    let stableProps = '';
    try {
      const { _eventId, timestamp, durationSeconds, ...rest } = properties as Record<string, unknown>;
      void _eventId;
      void timestamp;
      void durationSeconds;
      stableProps = JSON.stringify(rest);
    } catch {
      stableProps = '';
    }

    const fp = `${eventName}::${stableProps}`;
    const lastTs = this.recentEventFingerprints.get(fp);
    if (lastTs && now - lastTs < windowMs) {
      this.diagnostics.duplicatesBlocked += 1;
      this.log(`Suppressed duplicate event "${eventName}" within ${windowMs}ms window.`);
      return true;
    }
    this.recentEventFingerprints.set(fp, now);
    return false;
  }

  private bindBrowserLifecycle(): void {
    if (this.lifecycleBound || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    this.lifecycleBound = true;

    const handleRouteChange = () => {
      if (!this.connected || !this.autoTrackPageViews) return;
      const nextPath = this.getCurrentPath();
      if (nextPath !== this.currentPath) {
        this.flushPageDuration('spa_navigation');
        void this.trackPageView({ trigger: 'spa_navigation' });
      }
    };

    if (typeof window.history !== 'undefined') {
      const origPush = window.history.pushState.bind(window.history);
      const origReplace = window.history.replaceState.bind(window.history);

      window.history.pushState = (...args: Parameters<History['pushState']>) => {
        origPush(...args);
        handleRouteChange();
      };
      window.history.replaceState = (...args: Parameters<History['replaceState']>) => {
        origReplace(...args);
        handleRouteChange();
      };
      window.addEventListener('popstate', handleRouteChange);
    }

    if (this.autoTrackExit) {
      const onHideOrExit = () => {
        if (!this.connected) return;
        this.flushPageExit('page_hide');
      };

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          onHideOrExit();
        }
      });
      window.addEventListener('pagehide', onHideOrExit);
    }
  }

  public async init(
    publishableKey?: string,
    options?: FeedbackLabOptions
  ): Promise<{ connected: boolean; projectId?: string; environment?: string; error?: string }> {
    const resolvedKey = publishableKey || this.publishableKey || '';
    if (!resolvedKey || typeof resolvedKey !== 'string') {
      const err = 'FeedbackLab: publishableKey is required and must be a string.';
      this.lastError = err;
      this.logError(err);
      return { connected: false, error: err };
    }

    if (!resolvedKey.startsWith('pk_')) {
      const err = 'FeedbackLab: Invalid publishable key format. Key must start with pk_';
      this.lastError = err;
      this.logError(err);
      return { connected: false, error: err };
    }

<<<<<<< HEAD
    this.publishableKey = resolvedKey;
    this.apiHost = (
      options?.apiHost ||
      this.apiHost ||
      (typeof process !== 'undefined' && process.env?.FEEDBACKLAB_API_URL) ||
      'http://localhost:4000'
    ).replace(/\/$/, '');
    this.debug = options?.debug !== undefined ? Boolean(options.debug) : this.debug;
=======
    const resolvedHost = (
      options?.apiHost ||
      (typeof process !== 'undefined' && process.env?.FEEDBACKLAB_API_URL) ||
      'http://localhost:4000'
    ).replace(/\/$/, '');
    const cacheKey = `${publishableKey}::${resolvedHost}::${this.getOrigin()}`;

    // Deduplicate concurrent or repeated StrictMode init() calls for same key/host
    if (this.initPromise && this.initCacheKey === cacheKey) {
      return this.initPromise;
    }
    if (this.connected && this.initCacheKey === cacheKey && this.sessionManager.getSessionId()) {
      return {
        connected: true,
        projectId: this.projectId || undefined,
        environment: this.environment || undefined,
      };
    }

    this.publishableKey = publishableKey;
    this.apiHost = resolvedHost;
    this.debug = Boolean(options?.debug);
    this.autoTrackPageViews = options?.autoTrackPageViews !== undefined ? options.autoTrackPageViews : typeof window !== 'undefined';
    this.autoTrackExit = options?.autoTrackExit !== undefined ? options.autoTrackExit : typeof window !== 'undefined';
    this.sessionTimeoutMs = (options?.sessionTimeoutMinutes || 30) * 60 * 1000;
    this.maxRetries = options?.maxRetries !== undefined ? Math.max(0, options.maxRetries) : 2;
>>>>>>> 99f1bd1 (silent user intelligence)
    this.initialized = true;
    this.initCacheKey = cacheKey;

    this.log(`Initializing SDK v${this.version} with key: ${resolvedKey.substring(0, 10)}...`);

    this.initPromise = (async () => {
      try {
        const origin = this.getOrigin();
        const res = await fetch(`${this.apiHost}/api/v1/sdk/validate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-FeedbackLab-Origin': origin,
          },
          body: JSON.stringify({
            publishableKey: this.publishableKey,
            origin,
            sdkVersion: this.version,
          }),
        });

        const json: ApiResponse<SdkValidateResponse> = await res.json();

        if (!res.ok || !json.success) {
          const errMsg = json.success ? 'Validation failed' : json.error.message;
          const errCode = json.success ? 'UNKNOWN' : json.error.code;
          this.lastError = `[${errCode}] ${errMsg}`;
          this.connected = false;
          this.logError(`Connection failed: [${errCode}] ${errMsg}`);
          return { connected: false, error: this.lastError };
        }

        const data = json.data;
        this.connected = true;
        this.projectId = data.projectId;
        this.projectName = data.projectName;
        this.environmentId = data.environmentId;
        this.environment = data.environment;
        this.lastError = null;
        this.diagnostics.lastSyncAt = new Date().toISOString();

        this.log('Connected successfully:', {
          project: this.projectName,
          environment: this.environment,
        });

        if (options?.autoStartSession !== false) {
          await this.startSession();
        }

        this.bindBrowserLifecycle();

        if (this.autoTrackPageViews && typeof window !== 'undefined') {
          await this.trackPageView({ trigger: 'init' });
        }

        return {
          connected: true,
          projectId: this.projectId,
          environment: this.environment,
        };
      } catch (e: any) {
        const err = `Network/Connection error contacting FeedbackLab API: ${e.message}`;
        this.lastError = err;
        this.connected = false;
        this.logError(err);
        return { connected: false, error: err };
      } finally {
        this.initPromise = null;
      }
    })();

<<<<<<< HEAD
      const data = json.data;
      this.connected = true;
      this.projectId = data.projectId;
      this.projectName = data.projectName;
      this.environmentId = data.environmentId;
      this.environment = data.environment;
      this.lastError = null;

      this.log('Connected successfully:', {
        project: this.projectName,
        environment: this.environment,
      });

      // Automatically track SDK initialized event
      const shouldStartSession =
        options?.autoStartSession !== undefined ? options.autoStartSession : this.defaultAutoStartSession;
      if (shouldStartSession !== false) {
        await this.startSession();
      }

      return {
        connected: true,
        projectId: this.projectId,
        environment: this.environment,
      };
    } catch (e: any) {
      const err = `Network/Connection error contacting FeedbackLab API: ${e.message}`;
      this.lastError = err;
      this.connected = false;
      this.logError(err);
      return { connected: false, error: err };
    }
=======
    return this.initPromise;
>>>>>>> 99f1bd1 (silent user intelligence)
  }

  public async startSession(forceNew = false): Promise<string | null> {
    if (!this.publishableKey) {
      this.logError('Cannot start session: SDK is not initialized.');
      return null;
    }

    const scope = this.getSessionScope();
    if (!forceNew && this.sessionManager.isSessionValidForScope(scope, this.sessionTimeoutMs)) {
      const existing = this.sessionManager.getSessionId();
      if (existing) {
        this.sessionManager.touchSession();
        this.log('Reusing active session:', existing);
        return existing;
      }
    }

    if (!forceNew && this.sessionPromise) {
      return this.sessionPromise;
    }

    this.sessionPromise = (async () => {
      try {
        const origin = this.getOrigin();
        const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : undefined;
        const existingSessionId = !forceNew ? this.sessionManager.getSessionId() : null;

        const res = await fetch(`${this.apiHost}/api/v1/sdk/session`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-FeedbackLab-Origin': origin,
          },
          body: JSON.stringify({
            publishableKey: this.publishableKey,
            sessionId: existingSessionId || undefined,
            forceNew: forceNew || undefined,
            anonymousId: this.sessionManager.getAnonymousId(),
            userId: this.sessionManager.getUserId() || undefined,
            origin,
            userAgent,
            sdkVersion: this.version,
          }),
        });

        const json: ApiResponse<SdkSessionResponse> = await res.json();

        if (res.ok && json.success) {
          const sessionId = json.data.sessionId;
          this.sessionManager.setSessionId(sessionId, scope);
          this.diagnostics.lastSyncAt = new Date().toISOString();
          this.log('Session established:', sessionId);
          return sessionId;
        } else {
          const err = json.success ? 'Session failed' : json.error.message;
          this.lastError = err;
          this.logError('Session establishment failed:', err);
          return null;
        }
      } catch (e: any) {
        this.lastError = e.message;
        this.logError('Session error:', e.message);
        return null;
      } finally {
        this.sessionPromise = null;
      }
    })();

    return this.sessionPromise;
  }

  public async resetSession(): Promise<string | null> {
    this.sessionManager.clearSession();
    return this.startSession(true);
  }

  public async identify(userId: string, traits?: Record<string, unknown>): Promise<boolean> {
    if (!this.publishableKey) {
      this.logError('Cannot identify user: SDK is not initialized.');
      return false;
    }
    if (!userId) {
      this.logError('identify() requires a userId string.');
      return false;
    }

    this.sessionManager.setUserId(userId);

    try {
      const origin = this.getOrigin();
      const res = await fetch(`${this.apiHost}/api/v1/identify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Origin': origin,
        },
        body: JSON.stringify({
          publishableKey: this.publishableKey,
          sessionId: this.sessionManager.getSessionId() || undefined,
          anonymousId: this.sessionManager.getAnonymousId(),
          userId,
          traits: traits || {},
          origin,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        this.diagnostics.lastSyncAt = new Date().toISOString();
        this.log(`Identified user "${userId}" with traits:`, traits);
        return true;
      } else {
        this.lastError = json.error?.message || 'Identify failed';
        this.logError('Identify failed:', this.lastError);
        return false;
      }
    } catch (e: any) {
      this.lastError = e.message;
      this.logError('Identify error:', e.message);
      return false;
    }
  }

  public async track(
    eventName: string,
    properties?: Record<string, unknown>,
    options?: TrackOptions
  ): Promise<boolean> {
    if (!this.publishableKey) {
      this.logError(`Cannot track "${eventName}": SDK is not initialized.`);
      return false;
    }
    if (!eventName || typeof eventName !== 'string') {
      this.logError('track() requires an eventName string.');
      return false;
    }

    const enrichedProps: Record<string, unknown> = {
      ...(properties || {}),
    };
    if (typeof window !== 'undefined' && window.location) {
      if (!enrichedProps.path) enrichedProps.path = this.getCurrentPath();
      if (!enrichedProps.url) enrichedProps.url = window.location.href;
    }
    if (typeof document !== 'undefined' && !enrichedProps.title && document.title) {
      enrichedProps.title = document.title;
    }

    const dedupeWindowMs =
      options?.dedupeWindowMs !== undefined
        ? options.dedupeWindowMs
        : eventName === 'page_viewed'
        ? 1500
        : 400;

    if (this.isDuplicateFingerprint(eventName, enrichedProps, dedupeWindowMs)) {
      return true;
    }

    // Ensure session exists before sending event when possible
    if (!this.sessionManager.getSessionId() && !options?.keepalive) {
      await this.startSession();
    }

    const eventId = options?.eventId || `evt_${generateSdkUUID()}`;
    const origin = this.getOrigin();
    const payload = {
      publishableKey: this.publishableKey,
      eventId,
      sessionId: this.sessionManager.getSessionId() || undefined,
      anonymousId: this.sessionManager.getAnonymousId(),
      userId: this.sessionManager.getUserId() || undefined,
      eventName,
      properties: enrichedProps,
      origin,
      timestamp: new Date().toISOString(),
    };

    this.lastEvent = eventName;
    this.diagnostics.eventsSent += 1;
    this.sessionManager.touchSession();
    this.log(`Tracking event "${eventName}" (${eventId})`, enrichedProps);

    const attempts = options?.keepalive ? 1 : this.maxRetries + 1;

    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt > 0) {
        this.diagnostics.queuedRetries += 1;
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }

      try {
        const res = await fetch(`${this.apiHost}/api/v1/events`, {
          method: 'POST',
          keepalive: Boolean(options?.keepalive),
          headers: {
            'Content-Type': 'application/json',
            'X-FeedbackLab-Origin': origin,
          },
          body: JSON.stringify(payload),
        });

        let json: any = null;
        try {
          json = await res.json();
        } catch {
          json = null;
        }

        if (res.ok && json?.success) {
          this.diagnostics.eventsSucceeded += 1;
          this.diagnostics.lastSyncAt = new Date().toISOString();
          this.lastError = null;
          return true;
        }

        const errMsg = json?.error?.message || `HTTP ${res.status}`;
        // Do not retry 4xx client validation/origin errors
        if (res.status >= 400 && res.status < 500) {
          this.recordFailure(eventName, errMsg);
          this.logError(`Event "${eventName}" rejected:`, errMsg);
          return false;
        }

        if (attempt === attempts - 1) {
          this.recordFailure(eventName, errMsg);
          this.logError(`Event "${eventName}" failed after retries:`, errMsg);
          return false;
        }
      } catch (e: any) {
        if (attempt === attempts - 1) {
          this.recordFailure(eventName, e?.message || 'Network error');
          this.logError('Track event network error:', e?.message);
          return false;
        }
      }
    }

    return false;
  }

  public async trackPageView(customProps?: Record<string, unknown>): Promise<boolean> {
    const path = (customProps?.path as string) || this.getCurrentPath();
    if (this.currentPath && this.currentPath !== path) {
      this.previousPath = this.currentPath;
    }
    this.currentPath = path;
    this.currentPageEnteredAt = Date.now();

    return this.track('page_viewed', {
      path,
      previousPath: this.previousPath || undefined,
      referrer: typeof document !== 'undefined' ? document.referrer || undefined : undefined,
      ...(customProps || {}),
    });
  }

  public flushPageDuration(reason = 'navigation'): void {
    if (!this.currentPath || !this.currentPageEnteredAt || !this.connected) return;
    const durationSeconds = Math.max(1, Math.round((Date.now() - this.currentPageEnteredAt) / 1000));
    void this.track(
      'page_duration',
      {
        path: this.currentPath,
        previousPath: this.previousPath || undefined,
        durationSeconds,
        reason,
      },
      { keepalive: true, dedupeWindowMs: 1200 }
    );
  }

  public flushPageExit(reason = 'page_unload'): void {
    if (!this.currentPath || !this.connected) return;
    const durationSeconds = this.currentPageEnteredAt
      ? Math.max(1, Math.round((Date.now() - this.currentPageEnteredAt) / 1000))
      : 0;
    void this.track(
      'page_exited',
      {
        path: this.currentPath,
        previousPath: this.previousPath || undefined,
        durationSeconds,
        exitReason: reason,
      },
      { keepalive: true, dedupeWindowMs: 1500 }
    );
  }

  public async showForm(formIdOrSlug: string, context?: FormContext): Promise<boolean> {
    if (!this.publishableKey) {
      this.logError('Cannot showForm(): SDK is not initialized.');
      return false;
    }

    try {
      this.log(`Fetching form: "${formIdOrSlug}"...`);
      const origin = this.getOrigin();
      const res = await fetch(
        `${this.apiHost}/api/v1/forms/${encodeURIComponent(formIdOrSlug)}?key=${encodeURIComponent(this.publishableKey)}`,
        {
          headers: {
            'X-FeedbackLab-Origin': origin,
          },
        }
      );

      const json: ApiResponse<FormDto> = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.success ? 'Form not found' : json.error.message;
        this.logError(`Failed to load form "${formIdOrSlug}":`, msg);
        return false;
      }

      const form = json.data;

      // Track both feedback_form_viewed and feedback_opened cleanly
      await this.track('feedback_form_viewed', {
        formId: form.id,
        formSlug: form.slug,
        formName: form.name,
        path: this.getCurrentPath(),
        context: context || {},
      });
      await this.track('feedback_opened', {
        formId: form.id,
        formSlug: form.slug,
        formName: form.name,
        context: context || {},
      });

      this.widgetRenderer.render(
        form,
        context || {},
        async (answers, ctx) => {
          return await this.submitResponse(form.id, answers, ctx);
        },
        () => {
          this.log(`Form "${form.name}" closed.`);
        },
        {
          onAnswerFollowUp: async (responseId, followUpToken, answer) => {
            return await this.submitFormFollowUpAnswer(responseId, followUpToken, answer);
          },
          onSkipFollowUp: async (responseId, followUpToken) => {
            return await this.skipFormFollowUp(responseId, followUpToken);
          },
        }
      );

      return true;
    } catch (e: any) {
      this.lastError = e.message;
      this.logError('showForm error:', e.message);
      return false;
    }
  }

  private async submitResponse(
    formId: string,
    answers: { questionId: string; value: string | number | boolean | string[] }[],
    context: FormContext
  ): Promise<{
    ok: boolean;
    responseId?: string;
    followUpToken?: string;
    followUpQuestion?: string | null;
    suggestedReplies?: string[];
    turnNumber?: number;
    maxFollowUps?: number;
    aiStatus?: string;
    aiWarning?: string | null;
  }> {
    try {
      const origin = this.getOrigin();
      const res = await fetch(`${this.apiHost}/api/v1/responses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Origin': origin,
        },
        body: JSON.stringify({
          publishableKey: this.publishableKey,
          formId,
          sessionId: this.sessionManager.getSessionId() || undefined,
          anonymousId: this.sessionManager.getAnonymousId(),
          userId: this.sessionManager.getUserId() || undefined,
          source: 'sdk',
          origin,
          context: context || {},
          answers,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        this.log('Response submitted successfully for form:', formId);
<<<<<<< HEAD
        await this.track('feedback_submitted', {
          formId,
          responseId: json.data?.responseId,
          context,
        });
        const aiFu = json.data?.aiFollowUp;
        const awaiting = aiFu?.status === 'awaiting_follow_up' && Boolean(aiFu?.followUpQuestion);
        return {
          ok: true,
          responseId: json.data?.responseId,
          followUpToken: json.data?.followUpToken,
          followUpQuestion: awaiting ? aiFu?.followUpQuestion || null : null,
          suggestedReplies: awaiting && Array.isArray(aiFu?.suggestedReplies) ? aiFu.suggestedReplies : [],
          turnNumber: awaiting ? aiFu?.turnNumber || 1 : undefined,
          maxFollowUps: awaiting ? aiFu?.maxFollowUps || 1 : undefined,
          aiStatus: aiFu?.aiStatus,
          aiWarning: aiFu?.aiWarning || null,
        };
=======
        // Backend /api/v1/responses records feedback_submitted; update SDK diagnostics without duplicating
        this.lastEvent = 'feedback_submitted';
        this.diagnostics.eventsSent += 1;
        this.diagnostics.eventsSucceeded += 1;
        this.diagnostics.lastSyncAt = new Date().toISOString();
        this.sessionManager.touchSession();
        return true;
>>>>>>> 99f1bd1 (silent user intelligence)
      } else {
        this.logError('Failed to submit response:', json.error?.message);
        return { ok: false };
      }
    } catch (e: any) {
      this.logError('Error submitting response:', e.message);
      return { ok: false };
    }
  }

  private async submitFormFollowUpAnswer(
    responseId: string,
    followUpToken: string,
    answer: string
  ): Promise<{
    ok: boolean;
    error?: string;
    nextFollowUp?: {
      responseId: string;
      followUpToken: string;
      question: string;
      suggestedReplies: string[];
      turnNumber?: number;
      maxFollowUps?: number;
    };
  }> {
    try {
      const origin = this.getOrigin();
      const res = await fetch(
        `${this.apiHost}/api/v1/responses/${encodeURIComponent(responseId)}/follow-up`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-FeedbackLab-Key': this.publishableKey || '',
            'X-FeedbackLab-Origin': origin,
            'X-FollowUp-Token': followUpToken,
          },
          body: JSON.stringify({
            publishableKey: this.publishableKey || undefined,
            followUpToken,
            answer,
          }),
        }
      );
      const json = await res.json();
      if (res.ok && json.success) {
        const aiFu = json.data?.aiFollowUp;
        if (json.data?.isComplete === false && aiFu?.followUpQuestion) {
          return {
            ok: true,
            nextFollowUp: {
              responseId: json.data?.responseId || responseId,
              followUpToken: json.data?.followUpToken || followUpToken,
              question: aiFu.followUpQuestion,
              suggestedReplies: Array.isArray(aiFu.suggestedReplies) ? aiFu.suggestedReplies : [],
              turnNumber: aiFu.turnNumber,
              maxFollowUps: aiFu.maxFollowUps,
            },
          };
        }
        return { ok: true };
      }
      return { ok: false, error: json.error?.message || 'Failed to save answer.' };
    } catch (e: any) {
      return { ok: false, error: e.message || 'Network error.' };
    }
  }

  private async skipFormFollowUp(
    responseId: string,
    followUpToken: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const origin = this.getOrigin();
      const res = await fetch(
        `${this.apiHost}/api/v1/responses/${encodeURIComponent(responseId)}/follow-up/skip`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-FeedbackLab-Key': this.publishableKey || '',
            'X-FeedbackLab-Origin': origin,
            'X-FollowUp-Token': followUpToken,
          },
          body: JSON.stringify({
            publishableKey: this.publishableKey || undefined,
            followUpToken,
          }),
        }
      );
      const json = await res.json();
      return { ok: Boolean(res.ok && json.success), error: json.error?.message };
    } catch (e: any) {
      return { ok: false, error: e.message || 'Network error.' };
    }
  }

  public closeForm(): void {
    this.widgetRenderer.close();
  }

  /**
   * Unified feedback trigger:
   * - When called with `{ campaignId }` (no standalone `question` override), loads the existing
   *   FeedbackLab/Encatch campaign form and automatically runs AI Conversational Follow-Up inside
   *   the existing widget if enabled in that campaign's settings.
   * - When called with an explicit `question`, opens the inline conversational prompt.
   */
  public feedback(options: ConversationalFeedbackOptions): boolean | Promise<boolean> {
    if (!this.publishableKey) {
      this.logError('Cannot call feedback(): SDK is not initialized.');
      return false;
    }

    if (!options?.campaignId) {
      this.logError('feedback() requires campaignId.');
      return false;
    }

    // Core unified path: load the existing campaign/form widget directly
    if (!options.question) {
      return this.showForm(options.campaignId, options.context);
    }

    const questionText = options.question;

    const mergedOptions: ConversationalFeedbackOptions = {
      ...options,
      question: questionText,
      brandName: options.brandName || this.brandName || 'Encatch',
      conversationalFollowUp: options.conversationalFollowUp !== false,
      maxFollowUps: options.maxFollowUps ?? 1,
    };

    this.track('feedback_opened', {
      campaignId: mergedOptions.campaignId,
      mode: 'conversational',
      context: mergedOptions.context || {},
    }).catch(() => {});

    this.conversationalRenderer.render(mergedOptions, {
      onSubmitInitial: async (responseText, idempotencyKey) => {
        const origin = this.getOrigin();
        const res = await fetch(`${this.apiHost}/api/conversational-feedback/submit`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-FeedbackLab-Key': this.publishableKey!,
            'X-FeedbackLab-Origin': origin,
          },
          body: JSON.stringify({
            publishableKey: this.publishableKey,
            campaignId: mergedOptions.campaignId,
            campaignTitle: mergedOptions.title,
            question: questionText,
            response: responseText,
            userId: this.sessionManager.getUserId() || undefined,
            anonymousId: this.sessionManager.getAnonymousId(),
            sessionId: this.sessionManager.getSessionId() || undefined,
            conversationalFollowUp: mergedOptions.conversationalFollowUp,
            maxFollowUps: mergedOptions.maxFollowUps,
            context: mergedOptions.context || {},
            idempotencyKey,
            origin,
          }),
        });

        const json: ApiResponse<ConversationalSubmitData> = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.success ? 'Failed to submit feedback.' : json.error.message);
        }
        return json.data;
      },

      onSubmitAnswer: async (feedbackId, conversationToken, answerText) => {
        const origin = this.getOrigin();
        const res = await fetch(
          `${this.apiHost}/api/conversational-feedback/${encodeURIComponent(feedbackId)}/answer`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-FeedbackLab-Key': this.publishableKey!,
              'X-FeedbackLab-Origin': origin,
              'X-Conversation-Token': conversationToken,
            },
            body: JSON.stringify({
              publishableKey: this.publishableKey,
              conversationToken,
              answer: answerText,
              origin,
            }),
          }
        );

        const json: ApiResponse<ConversationalAnswerData> = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.success ? 'Failed to submit follow-up answer.' : json.error.message);
        }
        return json.data;
      },

      onSkipFollowUp: async (feedbackId, conversationToken) => {
        const origin = this.getOrigin();
        const res = await fetch(
          `${this.apiHost}/api/conversational-feedback/${encodeURIComponent(feedbackId)}/skip`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-FeedbackLab-Key': this.publishableKey!,
              'X-FeedbackLab-Origin': origin,
              'X-Conversation-Token': conversationToken,
            },
            body: JSON.stringify({
              publishableKey: this.publishableKey,
              conversationToken,
              origin,
            }),
          }
        );

        const json: ApiResponse<ConversationalSkipData> = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.success ? 'Failed to skip follow-up.' : json.error.message);
        }
        return json.data;
      },
    });

    return true;
  }

  public closeFeedback(): void {
    this.conversationalRenderer.close();
  }

  public getSession(): { sessionId: string | null; anonymousId: string; userId: string | null } {
    return {
      sessionId: this.sessionManager.getSessionId(),
      anonymousId: this.sessionManager.getAnonymousId(),
      userId: this.sessionManager.getUserId(),
    };
  }

  public getDiagnostics(): SdkDiagnostics {
    return {
      ...this.diagnostics,
      recentFailures: [...this.diagnostics.recentFailures],
    };
  }

  public getStatus(): SdkStatus {
    return {
      initialized: this.initialized,
      connected: this.connected,
      publishableKey: this.publishableKey,
      projectId: this.projectId,
      environment: this.environment,
      sessionId: this.sessionManager.getSessionId(),
      anonymousId: this.sessionManager.getAnonymousId(),
      userId: this.sessionManager.getUserId(),
      lastEvent: this.lastEvent,
      lastError: this.lastError,
      version: this.version,
      diagnostics: this.getDiagnostics(),
    };
  }
}
