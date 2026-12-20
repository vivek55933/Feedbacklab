import type {
  ConversationalFeedbackOptions,
  ConversationalSubmitData,
  ConversationalAnswerData,
  ConversationalSkipData,
} from './types';
import { getConversationalWidgetStyles } from './conversationalStyle';

export interface ConversationalWidgetHandlers {
  onSubmitInitial: (response: string, idempotencyKey: string) => Promise<ConversationalSubmitData>;
  onSubmitAnswer: (feedbackId: string, conversationToken: string, answer: string) => Promise<ConversationalAnswerData>;
  onSkipFollowUp: (feedbackId: string, conversationToken: string) => Promise<ConversationalSkipData>;
  onClose?: () => void;
}

type Stage =
  | 'initial'
  | 'analyzing'
  | 'awaiting_follow_up'
  | 'summarizing'
  | 'completed'
  | 'skipped';

interface ChatMessage {
  role: 'initial' | 'user' | 'followup' | 'warning' | 'error';
  text: string;
}

const MAX_INPUT_CHARS = 2000;

export class ConversationalWidgetRenderer {
  private container: HTMLDivElement | null = null;
  private shadowRoot: ShadowRoot | null = null;
  private wrapper: HTMLDivElement | null = null;
  private options: ConversationalFeedbackOptions | null = null;
  private handlers: ConversationalWidgetHandlers | null = null;

  private stage: Stage = 'initial';
  private messages: ChatMessage[] = [];
  private feedbackId: string | null = null;
  private conversationToken: string | null = null;
  private pendingIdempotencyKey: string = '';
  private completionMessage: string = '';
  private busy = false;

  public render(options: ConversationalFeedbackOptions, handlers: ConversationalWidgetHandlers): void {
    this.close();

    if (typeof document === 'undefined') return;

    this.options = options;
    this.handlers = handlers;
    this.stage = 'initial';
    this.messages = [{ role: 'initial', text: options.question || 'How can we improve your experience?' }];
    this.feedbackId = null;
    this.conversationToken = null;
    this.pendingIdempotencyKey = this.generateIdempotencyKey();
    this.completionMessage = '';
    this.busy = false;

    this.container = document.createElement('div');
    this.container.id = 'encatch-conversational-widget-root';
    this.shadowRoot = this.container.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = getConversationalWidgetStyles(
      options.theme?.primaryColor || '#6366f1',
      options.theme?.mode || 'dark'
    );
    this.shadowRoot.appendChild(styleEl);

    this.wrapper = document.createElement('div');
    this.wrapper.className = 'ec-container';
    this.shadowRoot.appendChild(this.wrapper);

    document.body.appendChild(this.container);
    this.renderView();
  }

  private renderView(): void {
    if (!this.wrapper || !this.options) return;

    const brandName = this.options.brandName || 'Encatch';
    const title = this.options.title || 'Share Your Feedback';
    const subtitle = this.options.subtitle || 'AI-powered conversational feedback';

    const messagesHtml = this.messages
      .map((msg) => {
        if (msg.role === 'initial') {
          return `
            <div class="ec-msg ec-msg-ai">
              <div class="ec-msg-label">
                <span>${this.escapeHtml(brandName)}</span>
                <span class="ec-ai-tag">Question</span>
              </div>
              <div class="ec-bubble ec-bubble-initial">${this.escapeHtml(msg.text)}</div>
            </div>
          `;
        }
        if (msg.role === 'followup') {
          return `
            <div class="ec-msg ec-msg-ai">
              <div class="ec-msg-label">
                <span>${this.escapeHtml(brandName)} AI</span>
                <span class="ec-ai-tag">Follow-up</span>
              </div>
              <div class="ec-bubble ec-bubble-followup">${this.escapeHtml(msg.text)}</div>
            </div>
          `;
        }
        if (msg.role === 'user') {
          return `
            <div class="ec-msg ec-msg-user">
              <div class="ec-msg-label">You</div>
              <div class="ec-bubble ec-bubble-user">${this.escapeHtml(msg.text)}</div>
            </div>
          `;
        }
        if (msg.role === 'warning') {
          return `<div class="ec-notice ec-notice-warn">${this.escapeHtml(msg.text)}</div>`;
        }
        return `<div class="ec-notice ec-notice-error">${this.escapeHtml(msg.text)}</div>`;
      })
      .join('');

    let statusHtml = '';
    if (this.stage === 'analyzing') {
      statusHtml = `
        <div class="ec-msg ec-msg-ai">
          <div class="ec-msg-label">${this.escapeHtml(brandName)} AI</div>
          <div class="ec-bubble-loading">
            <span class="ec-dots"><span></span><span></span><span></span></span>
            <span>Analyzing your feedback...</span>
          </div>
        </div>
      `;
    } else if (this.stage === 'summarizing') {
      statusHtml = `
        <div class="ec-msg ec-msg-ai">
          <div class="ec-msg-label">${this.escapeHtml(brandName)} AI</div>
          <div class="ec-bubble-loading">
            <span class="ec-dots"><span></span><span></span><span></span></span>
            <span>Recording your feedback...</span>
          </div>
        </div>
      `;
    } else if (this.stage === 'completed' || this.stage === 'skipped') {
      statusHtml = `
        <div class="ec-confirm-card">
          <div class="ec-confirm-head">
            <span class="ec-confirm-check">✓</span>
            <span>${this.stage === 'skipped' ? 'Feedback Saved' : 'Feedback Recorded'}</span>
          </div>
          <p class="ec-confirm-text">${this.escapeHtml(
            this.completionMessage || 'Thank you! Your feedback has been recorded.'
          )}</p>
        </div>
      `;
    }

    let composerHtml = '';
    if (this.stage === 'initial' || this.stage === 'awaiting_follow_up') {
      const placeholder =
        this.stage === 'initial'
          ? this.options.placeholder || 'Share your thoughts...'
          : 'Type your answer to help us understand better...';
      const btnLabel =
        this.stage === 'initial' ? this.options.submitLabel || 'Submit Feedback' : 'Send Answer';

      composerHtml = `
        <form class="ec-composer" id="ec-composer-form">
          <textarea
            id="ec-input"
            class="ec-textarea"
            maxlength="${MAX_INPUT_CHARS}"
            placeholder="${this.escapeHtml(placeholder)}"
            ${this.busy ? 'disabled' : ''}
          ></textarea>
          <div class="ec-composer-meta">
            <span class="ec-char-count" id="ec-char-count">0 / ${MAX_INPUT_CHARS}</span>
            <div class="ec-actions">
              ${
                this.stage === 'awaiting_follow_up'
                  ? `<button type="button" class="ec-btn ec-btn-ghost" id="ec-skip-btn" ${
                      this.busy ? 'disabled' : ''
                    }>Skip</button>`
                  : ''
              }
              <button type="submit" class="ec-btn ec-btn-primary" id="ec-submit-btn" ${
                this.busy ? 'disabled' : ''
              }>${this.escapeHtml(btnLabel)}</button>
            </div>
          </div>
        </form>
      `;
    } else if (this.stage === 'completed' || this.stage === 'skipped') {
      composerHtml = `
        <div class="ec-composer" style="align-items: flex-end;">
          <button type="button" class="ec-btn ec-btn-primary" id="ec-done-btn">Done</button>
        </div>
      `;
    }

    this.wrapper.innerHTML = `
      <div class="ec-header">
        <div class="ec-header-left">
          <div class="ec-brand-mark">${this.escapeHtml(brandName.slice(0, 1).toUpperCase())}</div>
          <div class="ec-title-wrap">
            <div class="ec-title">${this.escapeHtml(title)}</div>
            <div class="ec-subtitle">
              <span class="ec-live-dot"></span>
              <span>${this.escapeHtml(subtitle)}</span>
            </div>
          </div>
        </div>
        <button class="ec-close-btn" id="ec-close-btn" aria-label="Close feedback widget">&times;</button>
      </div>
      <div class="ec-thread" id="ec-thread">
        ${messagesHtml}
        ${statusHtml}
      </div>
      ${composerHtml}
      <div class="ec-footer">
        <span>Powered by <strong>${this.escapeHtml(brandName)}</strong></span>
        <span>${
          this.stage === 'awaiting_follow_up' ? 'Optional follow-up' : this.escapeHtml(this.options.campaignId)
        }</span>
      </div>
    `;

    this.bindEvents();
    this.scrollToBottom();
  }

  private bindEvents(): void {
    if (!this.wrapper) return;

    this.wrapper.querySelector('#ec-close-btn')?.addEventListener('click', () => this.close());
    this.wrapper.querySelector('#ec-done-btn')?.addEventListener('click', () => this.close());

    const inputEl = this.wrapper.querySelector('#ec-input') as HTMLTextAreaElement | null;
    const countEl = this.wrapper.querySelector('#ec-char-count') as HTMLElement | null;

    if (inputEl && countEl) {
      inputEl.addEventListener('input', () => {
        countEl.textContent = `${inputEl.value.length} / ${MAX_INPUT_CHARS}`;
      });
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          const form = this.wrapper?.querySelector('#ec-composer-form') as HTMLFormElement | null;
          form?.requestSubmit();
        }
      });
      setTimeout(() => inputEl.focus(), 50);
    }

    const formEl = this.wrapper.querySelector('#ec-composer-form') as HTMLFormElement | null;
    formEl?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.stage === 'initial') {
        this.handleInitialSubmit(inputEl?.value || '');
      } else if (this.stage === 'awaiting_follow_up') {
        this.handleFollowUpSubmit(inputEl?.value || '');
      }
    });

    this.wrapper.querySelector('#ec-skip-btn')?.addEventListener('click', () => {
      this.handleSkip();
    });
  }

  private async handleInitialSubmit(rawValue: string): Promise<void> {
    if (this.busy || !this.handlers) return;
    const text = rawValue.trim();
    if (!text) {
      this.messages = [
        ...this.messages.filter((m) => m.role !== 'error'),
        { role: 'error', text: 'Please enter your feedback before submitting.' },
      ];
      this.renderView();
      return;
    }

    this.busy = true;
    this.messages = [
      ...this.messages.filter((m) => m.role !== 'error'),
      { role: 'user', text },
    ];
    this.stage = 'analyzing';
    this.renderView();

    try {
      const result = await this.handlers.onSubmitInitial(text, this.pendingIdempotencyKey);
      this.feedbackId = result.feedbackId;
      this.conversationToken = result.conversationToken;

      if (result.needsFollowUp && result.followUpQuestion) {
        this.messages.push({ role: 'followup', text: result.followUpQuestion });
        this.stage = 'awaiting_follow_up';
        this.busy = false;
        this.renderView();
        return;
      }

      if (result.aiStatus === 'not_configured') {
        this.messages.push({
          role: 'warning',
          text: 'Your feedback was saved. Note: AI follow-up is currently not configured on the server.',
        });
      } else if (result.aiStatus === 'unavailable') {
        this.messages.push({
          role: 'warning',
          text: 'Your feedback was saved. AI follow-up analysis is temporarily unavailable.',
        });
      }

      this.completionMessage = result.message || 'Thank you! Your feedback has been recorded.';
      this.stage = 'completed';
      this.busy = false;
      this.renderView();

      this.options?.onComplete?.({
        feedbackId: result.feedbackId,
        status: result.status,
        summary: result.aiAnalysis?.summary || null,
      });
    } catch (err: any) {
      // Remove the optimistic user bubble so they can retry cleanly
      this.messages = this.messages.slice(0, -1);
      this.messages.push({
        role: 'error',
        text: err?.message || 'Unable to submit feedback right now. Please try again.',
      });
      this.stage = 'initial';
      this.busy = false;
      this.renderView();
    }
  }

  private async handleFollowUpSubmit(rawValue: string): Promise<void> {
    if (this.busy || !this.handlers || !this.feedbackId || !this.conversationToken) return;
    const text = rawValue.trim();
    if (!text) {
      this.messages = [
        ...this.messages.filter((m) => m.role !== 'error'),
        { role: 'error', text: 'Please enter a response, or click Skip.' },
      ];
      this.renderView();
      return;
    }

    this.busy = true;
    this.messages = [
      ...this.messages.filter((m) => m.role !== 'error'),
      { role: 'user', text },
    ];
    this.stage = 'summarizing';
    this.renderView();

    try {
      const result = await this.handlers.onSubmitAnswer(this.feedbackId, this.conversationToken, text);

      if (result.aiStatus === 'not_configured' || result.aiStatus === 'unavailable') {
        this.messages.push({
          role: 'warning',
          text: 'Your detailed response was saved, but AI summary generation is currently unavailable.',
        });
      }

      this.completionMessage = result.message || 'Thank you! Your detailed feedback has been recorded.';
      this.stage = 'completed';
      this.busy = false;
      this.renderView();

      this.options?.onComplete?.({
        feedbackId: result.feedbackId,
        status: result.status,
        summary: result.aiAnalysis?.summary || null,
      });
    } catch (err: any) {
      this.messages = this.messages.slice(0, -1);
      this.messages.push({
        role: 'error',
        text: err?.message || 'Failed to save your follow-up answer. Please try again or click Skip.',
      });
      this.stage = 'awaiting_follow_up';
      this.busy = false;
      this.renderView();
    }
  }

  private async handleSkip(): Promise<void> {
    if (this.busy || !this.handlers || !this.feedbackId || !this.conversationToken) return;
    this.busy = true;
    this.stage = 'summarizing';
    this.renderView();

    try {
      const result = await this.handlers.onSkipFollowUp(this.feedbackId, this.conversationToken);
      this.completionMessage = result.message || 'Thank you! Your original feedback has been saved.';
      this.stage = 'skipped';
      this.busy = false;
      this.renderView();

      this.options?.onComplete?.({
        feedbackId: result.feedbackId,
        status: 'skipped',
        summary: null,
      });
    } catch (err: any) {
      this.messages.push({
        role: 'error',
        text: err?.message || 'Could not skip follow-up right now. Please try again.',
      });
      this.stage = 'awaiting_follow_up';
      this.busy = false;
      this.renderView();
    }
  }

  private scrollToBottom(): void {
    const thread = this.wrapper?.querySelector('#ec-thread') as HTMLElement | null;
    if (thread) {
      thread.scrollTop = thread.scrollHeight;
    }
  }

  public close(): void {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.shadowRoot = null;
    this.wrapper = null;
    const cb = this.handlers?.onClose;
    const optCb = this.options?.onClose;
    this.handlers = null;
    this.options = null;
    cb?.();
    optCb?.();
  }

  private generateIdempotencyKey(): string {
    return `cf_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  }

  private escapeHtml(str: string): string {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
