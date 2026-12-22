import type { InspectedElementContext } from '@feedbacklab/shared';

export interface VisualInspectorOptions {
  onSelect: (elementContext: InspectedElementContext) => void;
  onCancel?: () => void;
  getRecentInteractions?: () => string[];
}

export class VisualInspector {
  private active: boolean = false;
  private container: HTMLDivElement | null = null;
  private shadowRoot: ShadowRoot | null = null;
  private highlightBox: HTMLDivElement | null = null;
  private tooltipEl: HTMLDivElement | null = null;
  private guideBanner: HTMLDivElement | null = null;
  private currentTarget: HTMLElement | null = null;
  private options: VisualInspectorOptions | null = null;

  // Event handler references for cleanup
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onClickBound: (e: MouseEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onShakeBound: (e: DeviceMotionEvent) => void;
  private lastShakeTime: number = 0;

  constructor() {
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onClickBound = this.handleClick.bind(this);
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onShakeBound = this.handleDeviceMotion.bind(this);
  }

  public initGlobalListeners(options: VisualInspectorOptions): void {
    this.options = options;

    if (typeof window === 'undefined') return;

    // Desktop Shortcut: Ctrl+I or Cmd+I
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i' && !e.shiftKey) {
        // Prevent default devtools shortcut in some contexts
        e.preventDefault();
        this.toggle();
      }
    });

    // Mobile Shake Detection: Device Motion API
    if ('DeviceMotionEvent' in window) {
      window.addEventListener('devicemotion', this.onShakeBound, false);
    }
  }

  public toggle(): void {
    if (this.active) {
      this.deactivate();
    } else {
      this.activate();
    }
  }

  public activate(customOptions?: Partial<VisualInspectorOptions>): void {
    if (typeof document === 'undefined') return;
    if (this.active) return;

    if (customOptions && this.options) {
      this.options = { ...this.options, ...customOptions };
    }

    this.active = true;
    this.createDomOverlay();

    // Attach capture listeners
    document.addEventListener('mousemove', this.onMouseMoveBound, true);
    document.addEventListener('click', this.onClickBound, true);
    document.addEventListener('keydown', this.onKeyDownBound, true);
  }

  public deactivate(): void {
    if (!this.active) return;
    this.active = false;

    document.removeEventListener('mousemove', this.onMouseMoveBound, true);
    document.removeEventListener('click', this.onClickBound, true);
    document.removeEventListener('keydown', this.onKeyDownBound, true);

    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.shadowRoot = null;
    this.highlightBox = null;
    this.tooltipEl = null;
    this.guideBanner = null;
    this.currentTarget = null;

    if (this.options?.onCancel) {
      this.options.onCancel();
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  private createDomOverlay(): void {
    this.container = document.createElement('div');
    this.container.id = 'feedbacklab-inspector-root';
    this.container.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:2147483645;pointer-events:none;';

    this.shadowRoot = this.container.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      :host {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        font-size: 13px;
        color: #f8fafc;
      }
      
      .fl-guide-banner {
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(15, 23, 42, 0.94);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(99, 102, 241, 0.4);
        box-shadow: 0 10px 30px -5px rgba(0, 0, 0, 0.6), 0 0 20px rgba(99, 102, 241, 0.3);
        border-radius: 9999px;
        padding: 8px 18px 8px 14px;
        display: flex;
        align-items: center;
        gap: 12px;
        pointer-events: auto;
        animation: fl-banner-in 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        user-select: none;
        z-index: 2147483647;
      }

      @keyframes fl-banner-in {
        from { opacity: 0; transform: translate(-50%, -20px); }
        to { opacity: 1; transform: translate(-50%, 0); }
      }

      .fl-pulse-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: #6366f1;
        box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.7);
        animation: fl-pulse 1.6s infinite;
      }

      @keyframes fl-pulse {
        0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.7); }
        70% { transform: scale(1); box-shadow: 0 0 0 8px rgba(99, 102, 241, 0); }
        100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(99, 102, 241, 0); }
      }

      .fl-guide-title {
        font-weight: 700;
        font-size: 13px;
        color: #ffffff;
        letter-spacing: -0.01em;
      }

      .fl-guide-desc {
        color: #94a3b8;
        font-size: 12px;
      }

      .fl-guide-esc-badge {
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(255, 255, 255, 0.2);
        padding: 2px 7px;
        border-radius: 6px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 11px;
        color: #e2e8f0;
      }

      .fl-guide-close {
        background: none;
        border: none;
        color: #94a3b8;
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 6px;
        font-size: 16px;
        line-height: 1;
        transition: color 0.15s, background 0.15s;
      }
      .fl-guide-close:hover {
        color: #ffffff;
        background: rgba(255, 255, 255, 0.1);
      }

      .fl-highlight-box {
        position: fixed;
        border: 2px solid #6366f1;
        background: rgba(99, 102, 241, 0.12);
        box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.2), 0 0 20px rgba(99, 102, 241, 0.35);
        border-radius: 4px;
        pointer-events: none;
        display: none;
        transition: top 0.08s ease-out, left 0.08s ease-out, width 0.08s ease-out, height 0.08s ease-out;
        z-index: 2147483646;
      }

      .fl-element-tooltip {
        position: fixed;
        background: #0f172a;
        color: #ffffff;
        border: 1px solid rgba(99, 102, 241, 0.4);
        padding: 5px 10px;
        border-radius: 8px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 11px;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
        pointer-events: none;
        display: none;
        z-index: 2147483647;
        white-space: nowrap;
        max-width: 320px;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .fl-tooltip-tag {
        color: #818cf8;
        font-weight: 700;
      }
      .fl-tooltip-id {
        color: #38bdf8;
      }
      .fl-tooltip-class {
        color: #94a3b8;
      }
      .fl-tooltip-dim {
        color: #fbbf24;
        margin-left: 6px;
      }
    `;
    this.shadowRoot.appendChild(styleEl);

    // Guide banner
    this.guideBanner = document.createElement('div');
    this.guideBanner.className = 'fl-guide-banner';
    this.guideBanner.innerHTML = `
      <div class="fl-pulse-dot"></div>
      <div>
        <span class="fl-guide-title">Visual Inspect Mode</span> &mdash;
        <span class="fl-guide-desc">Click any element with an issue</span>
      </div>
      <span class="fl-guide-esc-badge">Esc to cancel</span>
      <button class="fl-guide-close" id="fl-close-inspector" aria-label="Cancel inspection">&times;</button>
    `;
    this.shadowRoot.appendChild(this.guideBanner);

    const closeBtn = this.guideBanner.querySelector('#fl-close-inspector');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.deactivate();
      });
    }

    // Highlight Box
    this.highlightBox = document.createElement('div');
    this.highlightBox.className = 'fl-highlight-box';
    this.shadowRoot.appendChild(this.highlightBox);

    // Tooltip
    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'fl-element-tooltip';
    this.shadowRoot.appendChild(this.tooltipEl);

    document.body.appendChild(this.container);
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.active || !this.highlightBox || !this.tooltipEl) return;

    // Find target under cursor
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;

    if (!el || el === this.container || el.closest('#feedbacklab-inspector-root') || el.closest('#feedbacklab-sdk-widget-root')) {
      this.highlightBox.style.display = 'none';
      this.tooltipEl.style.display = 'none';
      this.currentTarget = null;
      return;
    }

    this.currentTarget = el;
    const rect = el.getBoundingClientRect();

    // Position highlight box
    this.highlightBox.style.display = 'block';
    this.highlightBox.style.top = `${rect.top}px`;
    this.highlightBox.style.left = `${rect.left}px`;
    this.highlightBox.style.width = `${Math.max(rect.width, 4)}px`;
    this.highlightBox.style.height = `${Math.max(rect.height, 4)}px`;

    // Tooltip content & positioning
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    const className = el.className && typeof el.className === 'string'
      ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
      : '';
    const dim = `${Math.round(rect.width)}×${Math.round(rect.height)}px`;

    this.tooltipEl.innerHTML = `
      <span class="fl-tooltip-tag">&lt;${tag}</span><span class="fl-tooltip-id">${id}</span><span class="fl-tooltip-class">${className}&gt;</span>
      <span class="fl-tooltip-dim">${dim}</span>
    `;
    this.tooltipEl.style.display = 'block';

    // Position tooltip above element if possible, else below
    let tooltipTop = rect.top - 32;
    if (tooltipTop < 60) {
      tooltipTop = rect.bottom + 8;
    }
    let tooltipLeft = Math.max(10, Math.min(rect.left, window.innerWidth - 320));

    this.tooltipEl.style.top = `${tooltipTop}px`;
    this.tooltipEl.style.left = `${tooltipLeft}px`;
  }

  private handleClick(e: MouseEvent): void {
    if (!this.active) return;

    // Check if clicked the guide close button
    const path = e.composedPath();
    if (this.guideBanner && path.includes(this.guideBanner)) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    if (!this.currentTarget) return;

    const el = this.currentTarget;
    const rect = el.getBoundingClientRect();
    const selector = this.generateCssSelector(el);
    const componentId = el.id || el.getAttribute('data-testid') || el.getAttribute('name') || el.getAttribute('aria-label') || null;
    const innerText = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140);
    const recentInteractions = this.options?.getRecentInteractions ? this.options.getRecentInteractions() : [];

    // Extract Image & Media details if element is or contains an image
    let imageUrl: string | null = null;
    let imageAlt: string | null = null;
    let naturalDimensions: { width: number; height: number } | null = null;

    if (el instanceof HTMLImageElement || el.tagName.toLowerCase() === 'img') {
      const img = el as HTMLImageElement;
      imageUrl = img.currentSrc || img.src || img.getAttribute('src') || null;
      imageAlt = img.alt || img.getAttribute('alt') || null;
      if (img.naturalWidth && img.naturalHeight) {
        naturalDimensions = { width: img.naturalWidth, height: img.naturalHeight };
      }
    } else {
      // Check if element has an image child (e.g. user clicked on image container div or article)
      const childImg = el.querySelector('img') as HTMLImageElement | null;
      if (childImg) {
        imageUrl = childImg.currentSrc || childImg.src || childImg.getAttribute('src') || null;
        imageAlt = childImg.alt || childImg.getAttribute('alt') || null;
        if (childImg.naturalWidth && childImg.naturalHeight) {
          naturalDimensions = { width: childImg.naturalWidth, height: childImg.naturalHeight };
        }
      } else {
        // Check computed CSS background-image
        try {
          const bg = window.getComputedStyle(el).backgroundImage;
          if (bg && bg.startsWith('url(') && !bg.includes('data:image/svg+xml')) {
            const match = bg.match(/url\(["']?([^"']*)["']?\)/);
            if (match && match[1]) {
              imageUrl = match[1];
            }
          }
        } catch {
          // ignore
        }
      }
    }

    // Capture attributes map
    const attributes: Record<string, string> = {};
    const interestingAttrs = ['src', 'alt', 'title', 'href', 'aria-label', 'role', 'type', 'name', 'value', 'placeholder'];
    for (const attr of interestingAttrs) {
      const val = el.getAttribute(attr);
      if (val) {
        attributes[attr] = val.slice(0, 300);
      }
    }

    // Outer HTML preview (clean, trimmed)
    let outerHtml: string | null = null;
    try {
      outerHtml = el.outerHTML ? el.outerHTML.slice(0, 400) : null;
    } catch {
      // ignore
    }

    // Viewport-relative vs Document-relative rects
    const scrollX = window.scrollX || window.pageXOffset || 0;
    const scrollY = window.scrollY || window.pageYOffset || 0;

    const clientRect = {
      top: Math.round(rect.top),
      left: Math.round(rect.left),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };

    const scroll = {
      x: Math.round(scrollX),
      y: Math.round(scrollY),
    };

    const inspectedContext: InspectedElementContext = {
      tagName: el.tagName.toLowerCase(),
      componentId: componentId || null,
      className: typeof el.className === 'string' ? el.className.trim() : null,
      selector,
      innerText: innerText || null,
      rect: {
        top: Math.round(rect.top + scrollY),
        left: Math.round(rect.left + scrollX),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
      clientRect,
      scroll,
      pageUrl: window.location.href,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      recentInteractions,
      imageUrl,
      imageAlt,
      naturalDimensions,
      attributes,
      outerHtml,
    };

    // Close inspector and fire callback
    const onSelect = this.options?.onSelect;
    this.deactivate();

    if (onSelect) {
      onSelect(inspectedContext);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.deactivate();
    }
  }

  private handleDeviceMotion(e: DeviceMotionEvent): void {
    const acc = e.accelerationIncludingGravity || e.acceleration;
    if (!acc || acc.x === null || acc.y === null || acc.z === null) return;

    const totalAcc = Math.abs(acc.x) + Math.abs(acc.y) + Math.abs(acc.z);
    const now = Date.now();

    // Shake threshold: > 28 and at least 2.5 seconds between triggers
    if (totalAcc > 28 && now - this.lastShakeTime > 2500) {
      this.lastShakeTime = now;
      this.activate();
    }
  }

  private generateCssSelector(el: HTMLElement): string {
    if (el.id) {
      return `#${CSS.escape(el.id)}`;
    }

    const testId = el.getAttribute('data-testid');
    if (testId) {
      return `[data-testid="${CSS.escape(testId)}"]`;
    }

    const path: string[] = [];
    let current: HTMLElement | null = el;

    while (current && current.nodeType === Node.ELEMENT_NODE && current !== document.body && current !== document.documentElement) {
      let selector = current.tagName.toLowerCase();

      if (current.id) {
        selector = `#${CSS.escape(current.id)}`;
        path.unshift(selector);
        break; // Unique ID is sufficient
      }

      if (current.className && typeof current.className === 'string') {
        const classes = current.className
          .trim()
          .split(/\s+/)
          .filter((c) => c && !c.startsWith('fl-') && !c.includes(':'))
          .slice(0, 2);
        if (classes.length > 0) {
          selector += '.' + classes.map((c) => CSS.escape(c)).join('.');
        }
      }

      // Add nth-of-type if sibling sharing same tag
      let sibling = current.previousElementSibling;
      let nth = 1;
      let hasSiblingSameTag = false;
      while (sibling) {
        if (sibling.tagName === current.tagName) {
          hasSiblingSameTag = true;
          nth++;
        }
        sibling = sibling.previousElementSibling;
      }

      let nextSibling = current.nextElementSibling;
      while (nextSibling) {
        if (nextSibling.tagName === current.tagName) {
          hasSiblingSameTag = true;
          break;
        }
        nextSibling = nextSibling.nextElementSibling;
      }

      if (hasSiblingSameTag) {
        selector += `:nth-of-type(${nth})`;
      }

      path.unshift(selector);
      current = current.parentElement;
    }

    return path.join(' > ') || el.tagName.toLowerCase();
  }
}
