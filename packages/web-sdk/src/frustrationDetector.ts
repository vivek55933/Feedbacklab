import type { FrustrationContext, FrustrationLevel, FrustrationSignal } from '@feedbacklab/shared';

export interface FrustrationDetectorOptions {
  threshold?: number; // 0 - 100, default 65
  cooldownMs?: number; // cooldown between prompts, default 60000ms
  onFrustrationDetected?: (context: FrustrationContext) => void;
  onRequestHelp?: (context: FrustrationContext) => void;
  debug?: boolean;
}

interface ClickRecord {
  target: HTMLElement;
  time: number;
  selector: string;
}

export class FrustrationDetector {
  private threshold: number;
  private cooldownMs: number;
  private onFrustrationDetected?: (context: FrustrationContext) => void;
  private onRequestHelp?: (context: FrustrationContext) => void;
  private debug: boolean;

  private score = 0;
  private signals: FrustrationSignal[] = [];
  private lastTriggerTime = 0;
  private clickHistory: ClickRecord[] = [];
  private decayInterval: any = null;
  private active = false;

  private bannerEl: HTMLElement | null = null;

  constructor(options: FrustrationDetectorOptions = {}) {
    this.threshold = options.threshold ?? 65;
    this.cooldownMs = options.cooldownMs ?? 60000;
    this.onFrustrationDetected = options.onFrustrationDetected;
    this.onRequestHelp = options.onRequestHelp;
    this.debug = Boolean(options.debug);
  }

  public start(): void {
    if (this.active || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.active = true;

    // Listen for rapid clicks / rage clicks
    window.addEventListener('click', this.handleClick, true);

    // Listen for uncaught runtime errors (API errors, script bugs)
    window.addEventListener('error', this.handleWindowError, true);
    window.addEventListener('unhandledrejection', this.handlePromiseRejection, true);

    // Start gradual score decay over calm periods
    this.decayInterval = setInterval(() => {
      if (this.score > 0) {
        this.score = Math.max(0, this.score - 4);
      }
    }, 3000);

    if (this.debug) {
      console.log('[FeedbackLab] Frustration detector active (threshold:', this.threshold, ')');
    }
  }

  public stop(): void {
    if (!this.active) return;
    this.active = false;
    window.removeEventListener('click', this.handleClick, true);
    window.removeEventListener('error', this.handleWindowError, true);
    window.removeEventListener('unhandledrejection', this.handlePromiseRejection, true);

    if (this.decayInterval) {
      clearInterval(this.decayInterval);
      this.decayInterval = null;
    }
    this.dismissPrompt();
  }

  public getScore(): number {
    return this.score;
  }

  public reset(): void {
    this.score = 0;
    this.signals = [];
    this.clickHistory = [];
    this.lastTriggerTime = 0;
    this.dismissPrompt();
    if (this.debug) {
      console.log('[FeedbackLab] Frustration detector reset to 0');
    }
  }

  public getContext(): FrustrationContext {
    const level: FrustrationLevel =
      this.score >= 85 ? 'critical' : this.score >= 70 ? 'high' : this.score >= 45 ? 'medium' : 'low';

    return {
      score: Math.min(100, Math.round(this.score)),
      level,
      thresholdCrossed: this.score >= this.threshold,
      signals: [...this.signals].slice(-10),
      recentTriggers: this.signals.slice(-5).map((s) => s.description),
      detectedAt: new Date().toISOString(),
      suggestedAction:
        this.score >= 70
          ? 'Contextual prompt displayed to pre-empt silent abandonment'
          : 'Monitoring silent interaction signals',
    };
  }

  public recordSignal(type: FrustrationSignal['type'], description: string, weight: number, target?: string | null): void {
    const signal: FrustrationSignal = {
      type,
      description,
      timestamp: new Date().toISOString(),
      weight,
      target: target || null,
    };

    this.signals.push(signal);
    if (this.signals.length > 20) {
      this.signals.shift();
    }

    this.score = Math.min(100, this.score + weight);

    if (this.debug) {
      console.log(`[FeedbackLab] Frustration signal: "${description}" (+${weight} -> Score: ${this.score})`);
    }

    this.checkThreshold();
  }

  private handleClick = (e: MouseEvent): void => {
    try {
      const rawTarget = e.target as HTMLElement | null;
      if (!rawTarget) return;

      // Ignore FeedbackLab's own widgets
      if (
        rawTarget.closest('#feedbacklab-sdk-widget-root') ||
        rawTarget.closest('#feedbacklab-inspector-root') ||
        rawTarget.closest('#fl-frustration-banner')
      ) {
        return;
      }

      // Find the closest meaningful target (button, link, input, card, article, section)
      const target = (
        rawTarget.closest('button, a, input, select, textarea, [role="button"], article, .product, .cart-item, [data-testid], section, header, nav, form') ||
        rawTarget
      ) as HTMLElement;

      const now = Date.now();
      const elInfo = this.extractElementFriendlyInfo(target);
      const selector = elInfo.selector;

      // Add to click history
      this.clickHistory.push({ target, time: now, selector });

      // Keep only clicks within last 2.5 seconds
      this.clickHistory = this.clickHistory.filter((c) => now - c.time <= 2500);

      // Check for Rage Clicks: 3+ clicks on the same element within 1500ms
      const recentSameClicks = this.clickHistory.filter(
        (c) => (c.target === target || c.selector === selector) && now - c.time <= 1500
      );

      if (recentSameClicks.length === 3) {
        this.recordSignal(
          'rage_click',
          `Rage click: 3 rapid clicks on <${elInfo.tag}> "${elInfo.name}"`,
          35,
          selector
        );
      } else if (recentSameClicks.length === 5) {
        this.recordSignal(
          'rage_click',
          `Severe rage click: 5+ rapid clicks on "${elInfo.name}"`,
          40,
          selector
        );
      } else {
        // Also detect rapid tapping in the same area / section (e.g. 6 clicks within 2s)
        const areaClicks = this.clickHistory.filter((c) => now - c.time <= 2000);
        if (areaClicks.length === 6 && recentSameClicks.length < 5) {
          this.recordSignal(
            'stuck_interaction',
            `Repeated tapping around "${elInfo.name}"`,
            30,
            selector
          );
        }
      }
    } catch {
      // Ignore
    }
  };

  private extractElementFriendlyInfo(el: HTMLElement): { tag: string; name: string; selector: string } {
    const tag = el.tagName.toLowerCase();
    let name = '';

    // 1. Check title or aria-label
    const aria = el.getAttribute('aria-label') || el.getAttribute('title');
    if (aria) name = aria.trim();

    // 2. Check input placeholder or value
    if (!name && (el as HTMLInputElement).placeholder) {
      name = (el as HTMLInputElement).placeholder.trim();
    }
    if (!name && (el as HTMLInputElement).value && typeof (el as HTMLInputElement).value === 'string') {
      name = (el as HTMLInputElement).value.trim();
    }

    // 3. Check text content
    if (!name) {
      const rawText = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
      if (rawText && rawText.length <= 40) {
        name = rawText;
      } else if (rawText) {
        name = rawText.slice(0, 32) + '...';
      }
    }

    // 4. Check image alt if present inside or on element
    if (!name) {
      const img = el.tagName.toLowerCase() === 'img' ? (el as HTMLImageElement) : el.querySelector('img');
      if (img?.alt) name = img.alt.trim();
    }

    // 5. Fallback to testid, id, or first class
    if (!name) {
      if (el.getAttribute('data-testid')) {
        name = el.getAttribute('data-testid')!;
      } else if (el.id) {
        name = `#${el.id}`;
      } else if (el.className && typeof el.className === 'string') {
        const firstClass = el.className.trim().split(/\s+/)[0];
        if (firstClass) name = `.${firstClass}`;
      } else {
        name = tag;
      }
    }

    name = name.replace(/["\n\r]/g, ' ').trim();
    const selector = this.getSimpleSelector(el);
    return { tag, name: name || tag, selector };
  }

  private handleWindowError = (e: ErrorEvent): void => {
    try {
      const msg = e.message || 'JavaScript runtime error';
      // Ignore extension errors
      if (e.filename && (e.filename.includes('chrome-extension') || e.filename.includes('moz-extension'))) return;
      this.recordSignal('unhandled_error', `Page script error: ${msg.slice(0, 60)}`, 30);
    } catch {
      // Ignore
    }
  };

  private handlePromiseRejection = (e: PromiseRejectionEvent): void => {
    try {
      const reason = e.reason?.message || String(e.reason || 'Unhandled API rejection');
      this.recordSignal('unhandled_error', `Failed network/async call: ${reason.slice(0, 60)}`, 25);
    } catch {
      // Ignore
    }
  };

  private checkThreshold(): void {
    if (this.score < this.threshold) return;

    const now = Date.now();
    if (now - this.lastTriggerTime < this.cooldownMs) {
      if (this.debug) {
        console.log('[FeedbackLab] Frustration threshold crossed, but in cooldown period.');
      }
      return;
    }

    this.lastTriggerTime = now;
    const context = this.getContext();

    if (this.debug) {
      console.warn('[FeedbackLab] 🚨 Potential User Frustration Detected!', context);
    }

    // Trigger SDK callback
    if (this.onFrustrationDetected) {
      this.onFrustrationDetected(context);
    }

    // Show non-intrusive contextual assistance prompt
    this.showContextualPrompt(context);
  }

  public showContextualPrompt(context: FrustrationContext): void {
    if (typeof document === 'undefined') return;
    this.ensureStyles();
    this.dismissPrompt();

    const banner = document.createElement('div');
    banner.id = 'fl-frustration-banner';
    banner.className = 'fl-frustration-card';

    const topReason = context.signals[context.signals.length - 1]?.description || 'We noticed you might be running into friction.';

    banner.innerHTML = `
      <div class="fl-frust-icon">💡</div>
      <div class="fl-frust-content">
        <div class="fl-frust-header">
          <span class="fl-frust-title">Need a hand?</span>
          <span class="fl-frust-badge">Friction Detected</span>
        </div>
        <p class="fl-frust-desc">${this.escapeHtml(topReason)}</p>
        <div class="fl-frust-actions">
          <button type="button" class="fl-frust-btn-primary" id="fl-frust-report-action">
            Report Issue / Get Help
          </button>
          <button type="button" class="fl-frust-btn-dismiss" id="fl-frust-dismiss-action">
            I'm okay, dismiss
          </button>
        </div>
      </div>
      <button type="button" class="fl-frust-close" id="fl-frust-close-action" aria-label="Close">&times;</button>
    `;

    document.body.appendChild(banner);
    this.bannerEl = banner;

    // Attach event listeners
    const reportBtn = banner.querySelector('#fl-frust-report-action');
    if (reportBtn) {
      reportBtn.addEventListener('click', () => {
        this.dismissPrompt();
        if (this.onRequestHelp) {
          this.onRequestHelp(context);
        }
      });
    }

    const dismissBtn = banner.querySelector('#fl-frust-dismiss-action');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => this.dismissPrompt());
    }

    const closeBtn = banner.querySelector('#fl-frust-close-action');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.dismissPrompt());
    }

    // Auto-dismiss after 15 seconds if not interacted with
    setTimeout(() => {
      if (this.bannerEl === banner) {
        this.dismissPrompt();
      }
    }, 15000);
  }

  public dismissPrompt(): void {
    if (this.bannerEl && this.bannerEl.parentNode) {
      this.bannerEl.parentNode.removeChild(this.bannerEl);
      this.bannerEl = null;
    }
  }

  private getSimpleSelector(el: HTMLElement): string {
    if (el.id) return `#${el.id}`;
    if (el.getAttribute('data-testid')) return `[data-testid="${el.getAttribute('data-testid')}"]`;
    const tag = el.tagName.toLowerCase();
    const className = el.className && typeof el.className === 'string'
      ? '.' + el.className.trim().split(/\s+/)[0]
      : '';
    return `${tag}${className}`;
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  private ensureStyles(): void {
    if (typeof document === 'undefined') return;
    if (document.getElementById('fl-frustration-styles')) return;

    const style = document.createElement('style');
    style.id = 'fl-frustration-styles';
    style.textContent = `
      @keyframes flFrustSlideIn {
        from {
          opacity: 0;
          transform: translateY(20px) scale(0.96);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }

      #fl-frustration-banner {
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 2147483640;
        max-width: 400px;
        width: calc(100vw - 32px);
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid rgba(239, 68, 68, 0.4);
        box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5), 0 0 25px rgba(239, 68, 68, 0.2);
        border-radius: 14px;
        padding: 14px 16px;
        display: flex;
        gap: 12px;
        align-items: flex-start;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        animation: flFrustSlideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        box-sizing: border-box;
      }

      #fl-frustration-banner * {
        box-sizing: border-box;
      }

      .fl-frust-icon {
        font-size: 22px;
        line-height: 1;
        padding: 6px;
        background: rgba(239, 68, 68, 0.15);
        border: 1px solid rgba(239, 68, 68, 0.3);
        border-radius: 10px;
        flex-shrink: 0;
      }

      .fl-frust-content {
        flex: 1;
        min-width: 0;
      }

      .fl-frust-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
      }

      .fl-frust-title {
        font-size: 14px;
        font-weight: 700;
        color: #ffffff;
      }

      .fl-frust-badge {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        background: rgba(239, 68, 68, 0.15);
        color: #f87171;
        border: 1px solid rgba(239, 68, 68, 0.35);
        padding: 1px 6px;
        border-radius: 4px;
      }

      .fl-frust-desc {
        font-size: 12px;
        color: #cbd5e1;
        margin: 0 0 10px 0;
        line-height: 1.4;
      }

      .fl-frust-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .fl-frust-btn-primary {
        background: #ef4444;
        color: #ffffff;
        border: none;
        border-radius: 7px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease;
      }

      .fl-frust-btn-primary:hover {
        background: #dc2626;
      }

      .fl-frust-btn-dismiss {
        background: rgba(255, 255, 255, 0.08);
        color: #94a3b8;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 7px;
        padding: 5px 10px;
        font-size: 11px;
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .fl-frust-btn-dismiss:hover {
        background: rgba(255, 255, 255, 0.15);
        color: #ffffff;
      }

      .fl-frust-close {
        background: transparent;
        border: none;
        color: #64748b;
        font-size: 18px;
        cursor: pointer;
        padding: 0 4px;
        line-height: 1;
        transition: color 0.15s ease;
      }

      .fl-frust-close:hover {
        color: #ffffff;
      }
    `;
    document.head.appendChild(style);
  }
}
