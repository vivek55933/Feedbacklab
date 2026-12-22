import type { FormDto, FormQuestionDto } from '@feedbacklab/shared';
import { getWidgetStyles } from './style';
import type { FormContext } from './types';

export class WidgetRenderer {
  private container: HTMLDivElement | null = null;
  private shadowRoot: ShadowRoot | null = null;
  private form: FormDto | null = null;
  private context: FormContext = {};
  private answers: Map<string, string | number | boolean | string[]> = new Map();
  private onSubmitCallback: ((answers: { questionId: string; value: string | number | boolean | string[] }[], context: FormContext) => Promise<boolean>) | null = null;
  private onCloseCallback: (() => void) | null = null;
  private onReinspectCallback: (() => void) | null = null;
  private autoCloseTimer: any = null;

  public render(
    form: FormDto,
    context: FormContext,
    onSubmit: (answers: { questionId: string; value: string | number | boolean | string[] }[], context: FormContext) => Promise<boolean>,
    onClose: () => void,
    onReinspect?: () => void
  ): void {
    this.close(); // Clean up existing if any

    this.form = form;
    this.context = context;
    this.answers.clear();
    this.onSubmitCallback = onSubmit;
    this.onCloseCallback = onClose;
    this.onReinspectCallback = onReinspect || null;

    if (typeof document === 'undefined') return;

    this.container = document.createElement('div');
    this.container.id = 'feedbacklab-sdk-widget-root';
    this.shadowRoot = this.container.attachShadow({ mode: 'open' });

    const primaryColor = form.theme?.primaryColor || '#6366f1';
    const styleEl = document.createElement('style');
    styleEl.textContent = getWidgetStyles(primaryColor);
    this.shadowRoot.appendChild(styleEl);

    const wrapper = document.createElement('div');
    wrapper.className = 'fl-overlay';
    wrapper.innerHTML = this.buildFormHtml(form);
    this.shadowRoot.appendChild(wrapper);

    document.body.appendChild(this.container);
    this.bindEvents(wrapper);
  }

  private buildFormHtml(form: FormDto): string {
    const questionsHtml = form.questions
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((q) => this.buildQuestionHtml(q))
      .join('');

    const showBranding = form.settings?.showBranding !== false;
    const el = this.context.inspectedElement;
    const inspectCardHtml = el
      ? `
      <div class="fl-inspect-card" id="fl-inspect-banner">
        <div class="fl-inspect-header">
          <div class="fl-inspect-title">
            <span>🎯</span>
            <span>Targeted UI Element</span>
          </div>
          <div class="fl-inspect-actions">
            ${this.onReinspectCallback ? `<button type="button" class="fl-inspect-action-btn" id="fl-inspect-change-action">Change</button>` : ''}
            <button type="button" class="fl-inspect-action-btn fl-inspect-action-remove" id="fl-inspect-remove-action" title="Clear element context">&times;</button>
          </div>
        </div>

        ${
          el.imageUrl
            ? `
          <div class="fl-inspect-media-preview">
            <img src="${this.escapeHtml(el.imageUrl)}" class="fl-inspect-thumb" alt="${this.escapeHtml(el.imageAlt || el.tagName)}" />
            <div class="fl-inspect-media-info">
              <div class="fl-inspect-elem-tag">
                <code>&lt;${this.escapeHtml(el.tagName)}${el.componentId ? ` id="${this.escapeHtml(el.componentId)}"` : ''}&gt;</code>
              </div>
              ${el.imageAlt ? `<div class="fl-inspect-alt-text">"${this.escapeHtml(el.imageAlt)}"</div>` : ''}
              <div class="fl-inspect-dim-badge">${el.rect.width} &times; ${el.rect.height}px</div>
            </div>
          </div>
        `
            : `
          <div class="fl-inspect-elem-tag">
            <code>&lt;${this.escapeHtml(el.tagName)}${el.componentId ? ` id="${this.escapeHtml(el.componentId)}"` : ''}&gt;</code>
          </div>
        `
        }

        <div class="fl-inspect-selector-text" title="${this.escapeHtml(el.selector)}">
          ${this.escapeHtml(el.selector)}
        </div>
        ${el.innerText ? `<div class="fl-inspect-snippet">"${this.escapeHtml(el.innerText)}"</div>` : ''}
      </div>
    `
      : '';

    const frust = this.context.frustration;
    const frustrationCardHtml = frust
      ? `
      <div class="fl-frust-summary-card">
        <div class="fl-frust-summary-header">
          <div class="fl-frust-summary-title">
            <span>⚡</span>
            <span>Silent Friction Detected (${frust.score}/100)</span>
          </div>
          <span class="fl-frust-summary-level fl-level-${frust.level}">${frust.level.toUpperCase()}</span>
        </div>
        ${
          frust.recentTriggers && frust.recentTriggers.length > 0
            ? `
          <div class="fl-frust-summary-triggers">
            ${frust.recentTriggers
              .slice(-2)
              .map((t) => `<div class="fl-frust-trigger-item">⚠️ ${this.escapeHtml(t)}</div>`)
              .join('')}
          </div>
        `
            : ''
        }
      </div>
    `
      : '';

    return `
      <div class="fl-header">
        <div>
          <h3 class="fl-title">${this.escapeHtml(form.name)}</h3>
          ${form.description ? `<p class="fl-desc">${this.escapeHtml(form.description)}</p>` : ''}
        </div>
        <button class="fl-close-btn" id="fl-close-action" aria-label="Close form">&times;</button>
      </div>
      ${frustrationCardHtml}
      ${inspectCardHtml}
      <form class="fl-body" id="fl-form-element">
        ${questionsHtml}
      </form>
      <div class="fl-footer">
        ${
          showBranding
            ? `<a href="https://feedbacklab.dev" target="_blank" class="fl-branding" rel="noopener">Powered by <strong>FeedbackLab</strong></a>`
            : `<span></span>`
        }
        <button class="fl-submit-btn" id="fl-submit-action" type="button">
          Submit Feedback
        </button>
      </div>
    `;
  }

  private buildQuestionHtml(q: FormQuestionDto): string {
    let inputHtml = '';
    const req = q.isRequired ? '<span class="fl-required-star">*</span>' : '';

    switch (q.type) {
      case 'rating': {
        const max = q.settings?.max || 5;
        let stars = '';
        for (let i = 1; i <= max; i++) {
          stars += `<button type="button" class="fl-star-btn" data-qid="${q.id}" data-val="${i}">★</button>`;
        }
        inputHtml = `<div class="fl-rating-stars">${stars}</div>`;
        break;
      }

      case 'nps': {
        let npsButtons = '';
        for (let i = 0; i <= 10; i++) {
          npsButtons += `<button type="button" class="fl-nps-btn" data-qid="${q.id}" data-val="${i}">${i}</button>`;
        }
        inputHtml = `
          <div class="fl-nps-grid">${npsButtons}</div>
          <div class="fl-nps-labels">
            <span>${this.escapeHtml(q.settings?.minLabel || '0 - Not likely at all')}</span>
            <span>${this.escapeHtml(q.settings?.maxLabel || '10 - Extremely likely')}</span>
          </div>
        `;
        break;
      }

      case 'single_choice': {
        const options = q.options || [];
        const items = options
          .map(
            (opt) => `
          <label class="fl-choice-item">
            <input type="radio" name="q_${q.id}" value="${this.escapeHtml(opt)}" data-qid="${q.id}" />
            <span>${this.escapeHtml(opt)}</span>
          </label>
        `
          )
          .join('');
        inputHtml = `<div class="fl-choice-options">${items}</div>`;
        break;
      }

      case 'multiple_choice': {
        const options = q.options || [];
        const items = options
          .map(
            (opt) => `
          <label class="fl-choice-item">
            <input type="checkbox" name="q_${q.id}" value="${this.escapeHtml(opt)}" data-qid="${q.id}" />
            <span>${this.escapeHtml(opt)}</span>
          </label>
        `
          )
          .join('');
        inputHtml = `<div class="fl-choice-options">${items}</div>`;
        break;
      }

      case 'yes_no': {
        inputHtml = `
          <div class="fl-yes-no-group">
            <button type="button" class="fl-yes-no-btn" data-qid="${q.id}" data-val="yes">Yes</button>
            <button type="button" class="fl-yes-no-btn" data-qid="${q.id}" data-val="no">No</button>
          </div>
        `;
        break;
      }

      case 'short_text': {
        inputHtml = `
          <input type="text" class="fl-text-input" data-qid="${q.id}" placeholder="${this.escapeHtml(
            q.settings?.placeholder || 'Your answer...'
          )}" />
        `;
        break;
      }

      case 'long_text': {
        inputHtml = `
          <textarea class="fl-textarea" data-qid="${q.id}" rows="3" placeholder="${this.escapeHtml(
            q.settings?.placeholder || 'Type your detailed feedback here...'
          )}"></textarea>
        `;
        break;
      }

      case 'dropdown': {
        const options = q.options || [];
        const optsHtml = options
          .map((opt) => `<option value="${this.escapeHtml(opt)}">${this.escapeHtml(opt)}</option>`)
          .join('');
        inputHtml = `
          <select class="fl-select" data-qid="${q.id}">
            <option value="">Select an option...</option>
            ${optsHtml}
          </select>
        `;
        break;
      }

      default:
        inputHtml = `<input type="text" class="fl-text-input" data-qid="${q.id}" />`;
    }

    return `
      <div class="fl-question-group" data-group-id="${q.id}">
        <label class="fl-question-title">
          ${this.escapeHtml(q.title)} ${req}
        </label>
        ${q.description ? `<span class="fl-question-desc">${this.escapeHtml(q.description)}</span>` : ''}
        ${inputHtml}
        <div class="fl-error-text" id="err-${q.id}" style="display: none;"></div>
      </div>
    `;
  }

  private bindEvents(wrapper: HTMLElement): void {
    const closeBtn = wrapper.querySelector('#fl-close-action');
    closeBtn?.addEventListener('click', () => this.close());

    // Inspect banner handlers
    const removeInspectBtn = wrapper.querySelector('#fl-inspect-remove-action');
    removeInspectBtn?.addEventListener('click', () => {
      delete this.context.inspectedElement;
      wrapper.querySelector('#fl-inspect-banner')?.remove();
    });

    const changeInspectBtn = wrapper.querySelector('#fl-inspect-change-action');
    changeInspectBtn?.addEventListener('click', () => {
      this.close();
      if (this.onReinspectCallback) {
        this.onReinspectCallback();
      }
    });

    const submitBtn = wrapper.querySelector('#fl-submit-action') as HTMLButtonElement;
    submitBtn?.addEventListener('click', () => this.handleSubmit(wrapper));

    // Rating star clicks
    wrapper.querySelectorAll('.fl-star-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLButtonElement;
        const qid = target.getAttribute('data-qid')!;
        const val = parseInt(target.getAttribute('data-val')!, 10);
        this.answers.set(qid, val);

        wrapper.querySelectorAll(`.fl-star-btn[data-qid="${qid}"]`).forEach((b) => {
          const bVal = parseInt(b.getAttribute('data-val')!, 10);
          b.classList.toggle('active', bVal <= val);
        });
        this.clearError(wrapper, qid);
      });
    });

    // NPS clicks
    wrapper.querySelectorAll('.fl-nps-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLButtonElement;
        const qid = target.getAttribute('data-qid')!;
        const val = parseInt(target.getAttribute('data-val')!, 10);
        this.answers.set(qid, val);

        wrapper.querySelectorAll(`.fl-nps-btn[data-qid="${qid}"]`).forEach((b) => {
          b.classList.toggle('active', b === target);
        });
        this.clearError(wrapper, qid);
      });
    });

    // Yes/No clicks
    wrapper.querySelectorAll('.fl-yes-no-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLButtonElement;
        const qid = target.getAttribute('data-qid')!;
        const val = target.getAttribute('data-val')!;
        this.answers.set(qid, val === 'yes');

        wrapper.querySelectorAll(`.fl-yes-no-btn[data-qid="${qid}"]`).forEach((b) => {
          b.classList.toggle('active', b === target);
        });
        this.clearError(wrapper, qid);
      });
    });

    // Radio changes
    wrapper.querySelectorAll('input[type="radio"]').forEach((input) => {
      input.addEventListener('change', (e) => {
        const target = e.target as HTMLInputElement;
        const qid = target.getAttribute('data-qid')!;
        this.answers.set(qid, target.value);

        wrapper.querySelectorAll(`.fl-choice-item input[data-qid="${qid}"]`).forEach((inp) => {
          inp.parentElement?.classList.toggle('selected', (inp as HTMLInputElement).checked);
        });
        this.clearError(wrapper, qid);
      });
    });

    // Checkbox changes
    wrapper.querySelectorAll('input[type="checkbox"]').forEach((input) => {
      input.addEventListener('change', (e) => {
        const target = e.target as HTMLInputElement;
        const qid = target.getAttribute('data-qid')!;
        const checkedValues: string[] = [];
        wrapper.querySelectorAll(`input[type="checkbox"][data-qid="${qid}"]:checked`).forEach((chk) => {
          checkedValues.push((chk as HTMLInputElement).value);
        });
        this.answers.set(qid, checkedValues);

        wrapper.querySelectorAll(`.fl-choice-item input[data-qid="${qid}"]`).forEach((inp) => {
          inp.parentElement?.classList.toggle('selected', (inp as HTMLInputElement).checked);
        });
        this.clearError(wrapper, qid);
      });
    });

    // Inputs / Textareas / Dropdowns
    wrapper.querySelectorAll('input.fl-text-input, textarea.fl-textarea, select.fl-select').forEach((el) => {
      el.addEventListener('input', (e) => {
        const target = e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
        const qid = target.getAttribute('data-qid')!;
        this.answers.set(qid, target.value.trim());
        this.clearError(wrapper, qid);
      });
    });
  }

  private clearError(wrapper: HTMLElement, qid: string): void {
    const errEl = wrapper.querySelector(`#err-${qid}`) as HTMLElement;
    if (errEl) {
      errEl.style.display = 'none';
      errEl.textContent = '';
    }
  }

  private validate(wrapper: HTMLElement): boolean {
    if (!this.form) return false;
    let isValid = true;

    for (const q of this.form.questions) {
      const val = this.answers.get(q.id);
      const isMissing =
        val === undefined ||
        val === null ||
        val === '' ||
        (Array.isArray(val) && val.length === 0);

      if (q.isRequired && isMissing) {
        isValid = false;
        const errEl = wrapper.querySelector(`#err-${q.id}`) as HTMLElement;
        if (errEl) {
          errEl.style.display = 'block';
          errEl.textContent = 'This question is required';
        }
      }
    }
    return isValid;
  }

  private async handleSubmit(wrapper: HTMLElement): Promise<void> {
    if (!this.validate(wrapper)) return;
    if (!this.onSubmitCallback || !this.form) return;

    const submitBtn = wrapper.querySelector('#fl-submit-action') as HTMLButtonElement;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';
    }

    const payload = Array.from(this.answers.entries()).map(([questionId, value]) => ({
      questionId,
      value,
    }));

    try {
      const success = await this.onSubmitCallback(payload, this.context);
      if (success) {
        this.showThankYou(wrapper);
      } else {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Retry Submit';
        }
      }
    } catch {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Retry Submit';
      }
    }
  }

  private showThankYou(wrapper: HTMLElement): void {
    const title = this.form?.settings?.thankYouTitle || 'Thank You!';
    const message =
      this.form?.settings?.thankYouMessage ||
      'Your feedback has been received and helps us improve the experience.';

    wrapper.innerHTML = `
      <div class="fl-header">
        <div></div>
        <button class="fl-close-btn" id="fl-close-action" aria-label="Close">&times;</button>
      </div>
      <div class="fl-thank-you">
        <div class="fl-thank-you-icon">✓</div>
        <h3 class="fl-thank-you-title">${this.escapeHtml(title)}</h3>
        <p class="fl-thank-you-msg">${this.escapeHtml(message)}</p>
      </div>
    `;

    wrapper.querySelector('#fl-close-action')?.addEventListener('click', () => this.close());

    const delay = this.form?.settings?.autoCloseDelay ?? 3500;
    if (delay > 0) {
      this.autoCloseTimer = setTimeout(() => {
        this.close();
      }, delay);
    }
  }

  public close(): void {
    if (this.autoCloseTimer) {
      clearTimeout(this.autoCloseTimer);
      this.autoCloseTimer = null;
    }
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.shadowRoot = null;
    this.form = null;
    if (this.onCloseCallback) {
      this.onCloseCallback();
      this.onCloseCallback = null;
    }
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
