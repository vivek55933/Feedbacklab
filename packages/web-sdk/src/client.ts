import type {
  FeedbackLabOptions,
  FormDto,
  SdkStatus,
  SdkValidateResponse,
  SdkSessionResponse,
  ApiResponse,
  InspectedElementContext,
  FormContext,
  FrustrationContext,
} from '@feedbacklab/shared';
import { SessionManager } from './session';
import { WidgetRenderer } from './widget';
import { VisualInspector } from './inspector';
import { FrustrationDetector } from './frustrationDetector';
import type { StartInspectionOptions } from './types';

export class FeedbackLabClient {
  public readonly version = '1.0.0';

  private publishableKey: string | null = null;
  private apiHost: string = 'http://localhost:4000';
  private debug: boolean = false;
  private initialized: boolean = false;
  private connected: boolean = false;
  private projectId: string | null = null;
  private projectName: string | null = null;
  private environmentId: string | null = null;
  private environment: string | null = null;
  private lastEvent: string | null = null;
  private lastError: string | null = null;
  private options: FeedbackLabOptions | null = null;

  private sessionManager: SessionManager;
  private widgetRenderer: WidgetRenderer;
  private inspector: VisualInspector;
  private frustrationDetector: FrustrationDetector;
  private recentInteractions: { action: string; timestamp: string }[] = [];
  private globalContext: FormContext = {};

  constructor() {
    this.sessionManager = new SessionManager();
    this.widgetRenderer = new WidgetRenderer();
    this.inspector = new VisualInspector();
    this.frustrationDetector = new FrustrationDetector();
  }

  public setContext(context: Partial<FormContext>): void {
    this.globalContext = { ...this.globalContext, ...context };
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

  public async init(
    publishableKey: string,
    options?: FeedbackLabOptions
  ): Promise<{ connected: boolean; projectId?: string; environment?: string; error?: string }> {
    if (!publishableKey || typeof publishableKey !== 'string') {
      const err = 'FeedbackLab: publishableKey is required and must be a string.';
      this.lastError = err;
      this.logError(err);
      return { connected: false, error: err };
    }

    if (!publishableKey.startsWith('pk_')) {
      const err = 'FeedbackLab: Invalid publishable key format. Key must start with pk_';
      this.lastError = err;
      this.logError(err);
      return { connected: false, error: err };
    }

    this.publishableKey = publishableKey;
    this.apiHost = (options?.apiHost || (typeof process !== 'undefined' && process.env?.FEEDBACKLAB_API_URL) || 'http://localhost:4000').replace(/\/$/, '');
    this.debug = Boolean(options?.debug);
    this.initialized = true;

    this.log(`Initializing SDK v${this.version} with key: ${publishableKey.substring(0, 10)}...`);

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
      this.options = options || {};
      this.lastError = null;

      this.log('Connected successfully:', {
        project: this.projectName,
        environment: this.environment,
      });

      // Setup interaction telemetry & Visual Inspector listeners
      this.setupInteractionListeners();
      if (options?.enableVisualInspector !== false) {
        this.inspector.initGlobalListeners({
          onSelect: (elContext) => {
            this.log('Visual Inspector element selected via shortcut/shake:', elContext);
            const targetForm = options?.inspectorFormSlug || 'website-feedback';
            this.showForm(targetForm, {
              inspectedElement: elContext,
            });
          },
          getRecentInteractions: () => this.getRecentInteractionsSummary(),
        });
      }

      // Innovation 2: Predictive Frustration Detection
      if (options?.enableFrustrationDetection !== false) {
        this.frustrationDetector = new FrustrationDetector({
          threshold: options?.frustrationThreshold ?? 65,
          debug: this.debug,
          onFrustrationDetected: (frustContext) => {
            this.log('🚨 Frustration threshold crossed! Emitting telemetry:', frustContext);
            this.track('frustration_detected', {
              score: frustContext.score,
              level: frustContext.level,
              signals: frustContext.signals,
              recentTriggers: frustContext.recentTriggers,
            });
          },
          onRequestHelp: (frustContext) => {
            this.log('User clicked Get Help on contextual frustration prompt:', frustContext);
            const targetForm = options?.frustrationFormSlug || options?.inspectorFormSlug || 'bug-report';
            this.showForm(targetForm, {
              frustration: frustContext,
              recentInteractions: this.getRecentInteractionsSummary(),
            });
          },
        });
        this.frustrationDetector.start();
      }

      // Automatically track SDK initialized event
      if (options?.autoStartSession !== false) {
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
  }

  public async startSession(): Promise<string | null> {
    if (!this.publishableKey) {
      this.logError('Cannot start session: SDK is not initialized.');
      return null;
    }

    try {
      const origin = this.getOrigin();
      const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : undefined;

      const res = await fetch(`${this.apiHost}/api/v1/sdk/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Origin': origin,
        },
        body: JSON.stringify({
          publishableKey: this.publishableKey,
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
        this.sessionManager.setSessionId(sessionId);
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
    }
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
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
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

  public async track(eventName: string, properties?: Record<string, unknown>): Promise<boolean> {
    if (!this.publishableKey) {
      this.logError(`Cannot track "${eventName}": SDK is not initialized.`);
      return false;
    }
    if (!eventName || typeof eventName !== 'string') {
      this.logError('track() requires an eventName string.');
      return false;
    }

    this.lastEvent = eventName;
    this.log(`Tracking event: "${eventName}"`, properties);

    try {
      const origin = this.getOrigin();
      const res = await fetch(`${this.apiHost}/api/v1/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Origin': origin,
        },
        body: JSON.stringify({
          publishableKey: this.publishableKey,
          sessionId: this.sessionManager.getSessionId() || undefined,
          anonymousId: this.sessionManager.getAnonymousId(),
          userId: this.sessionManager.getUserId() || undefined,
          eventName,
          properties: properties || {},
          origin,
          timestamp: new Date().toISOString(),
        }),
      });

      const json = await res.json();
      return res.ok && json.success;
    } catch (e: any) {
      this.lastError = e.message;
      this.logError('Track event error:', e.message);
      return false;
    }
  }

  public async showForm(formIdOrSlug: string, context?: FormContext): Promise<boolean> {
    if (!this.publishableKey) {
      this.logError('Cannot showForm(): SDK is not initialized.');
      return false;
    }

    try {
      this.log(`Fetching form: "${formIdOrSlug}"...`);
      const origin = this.getOrigin();
      const res = await fetch(`${this.apiHost}/api/v1/forms/${encodeURIComponent(formIdOrSlug)}?key=${encodeURIComponent(this.publishableKey)}`, {
        headers: {
          'X-FeedbackLab-Origin': origin,
        },
      });

      const json: ApiResponse<FormDto> = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.success ? 'Form not found' : json.error.message;
        this.logError(`Failed to load form "${formIdOrSlug}":`, msg);
        return false;
      }

      const form = json.data;

      const liveFrust = this.frustrationDetector.getContext();
      const resolvedContext: FormContext = {
        currentPage: typeof window !== 'undefined' ? (window.location.pathname || 'home') : 'home',
        ...this.globalContext,
        ...(context || {}),
        frustration: (context && context.frustration) ? context.frustration : (liveFrust.score > 0 ? liveFrust : undefined),
      };

      // Track feedback_opened
      await this.track('feedback_opened', {
        formId: form.id,
        formName: form.name,
        context: resolvedContext,
      });

      this.widgetRenderer.render(
        form,
        resolvedContext,
        async (answers, ctx) => {
          return await this.submitResponse(form.id, answers, ctx);
        },
        () => {
          this.log(`Form "${form.name}" closed.`);
        },
        () => {
          this.log(`Re-inspection requested for form "${form.name}"`);
          this.startInspection({
            formSlug: form.slug,
            context: context,
          });
        }
      );

      return true;
    } catch (e: any) {
      this.lastError = e.message;
      this.logError('showForm error:', e.message);
      return false;
    }
  }

  private setupInteractionListeners(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    window.addEventListener(
      'click',
      (e: MouseEvent) => {
        try {
          const target = e.target as HTMLElement | null;
          if (!target) return;
          if (target.closest('#feedbacklab-inspector-root') || target.closest('#feedbacklab-sdk-widget-root')) {
            return;
          }

          const tag = target.tagName?.toLowerCase() || 'element';
          const id = target.id ? `#${target.id}` : '';
          const text = (target.innerText || target.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 35);
          const desc = `<${tag}${id}>${text ? ` "${text}"` : ''}`;

          this.recentInteractions.push({
            action: `clicked ${desc}`,
            timestamp: new Date().toISOString(),
          });

          if (this.recentInteractions.length > 8) {
            this.recentInteractions.shift();
          }
        } catch (err) {
          // Ignore
        }
      },
      true
    );
  }

  private getRecentInteractionsSummary(): string[] {
    return this.recentInteractions.map((item) => item.action);
  }

  public startInspection(options?: StartInspectionOptions): void {
    if (!this.initialized) {
      this.logError('Cannot start visual inspection: SDK is not initialized.');
      return;
    }

    const formSlug = options?.formSlug || this.options?.inspectorFormSlug || 'website-feedback';
    const baseContext = options?.context || {};

    this.log(`Activating Visual Inspector mode (target form: ${formSlug})...`);

    this.inspector.activate({
      onSelect: (elContext: InspectedElementContext) => {
        this.log('Visual inspector captured element:', elContext);
        this.showForm(formSlug, {
          ...baseContext,
          inspectedElement: elContext,
        });
      },
      getRecentInteractions: () => this.getRecentInteractionsSummary(),
    });
  }

  public stopInspection(): void {
    this.inspector.deactivate();
  }

  public isInspecting(): boolean {
    return this.inspector.isActive();
  }

  // Innovation 2: Predictive Frustration Detection API
  public getFrustrationScore(): number {
    return this.frustrationDetector.getScore();
  }

  public getFrustrationContext(): FrustrationContext {
    return this.frustrationDetector.getContext();
  }

  public resetFrustration(): void {
    this.frustrationDetector.reset();
  }

  public recordFriction(
    type: 'rage_click' | 'dead_click' | 'rapid_retry' | 'unhandled_error' | 'stuck_interaction',
    description: string,
    weight = 30
  ): void {
    this.frustrationDetector.recordSignal(type, description, weight);
  }

  public simulateFrustration(targetScore = 80, hint?: { page?: string; target?: string }): void {
    const target = hint?.target || (hint?.page ? `${hint.page} section` : 'Action Button');
    this.log(`Simulating user frustration on "${target}" (target score: ${targetScore})...`);
    this.frustrationDetector.recordSignal('rage_click', `Rage click: Rapid 4x clicks on "${target}"`, 40, target);
    this.frustrationDetector.recordSignal('rapid_retry', `Rapid retry: Repeatedly tried tapping "${target}"`, Math.max(25, targetScore - 40), target);
  }

  private async submitResponse(
    formId: string,
    answers: { questionId: string; value: string | number | boolean | string[] }[],
    context: FormContext
  ): Promise<boolean> {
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
        // Clear frustration state so next interaction starts fresh
        this.frustrationDetector.reset();
        await this.track('feedback_submitted', {
          formId,
          responseId: json.data?.responseId,
          context,
        });
        return true;
      } else {
        this.logError('Failed to submit response:', json.error?.message);
        return false;
      }
    } catch (e: any) {
      this.logError('Error submitting response:', e.message);
      return false;
    }
  }

  public closeForm(): void {
    this.widgetRenderer.close();
  }

  public getSession(): { sessionId: string | null; anonymousId: string; userId: string | null } {
    return {
      sessionId: this.sessionManager.getSessionId(),
      anonymousId: this.sessionManager.getAnonymousId(),
      userId: this.sessionManager.getUserId(),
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
    };
  }
}
