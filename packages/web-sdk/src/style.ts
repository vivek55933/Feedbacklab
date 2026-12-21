/**
 * Scoped styles for FeedbackLab in-app feedback widget (Shadow DOM)
 */

export function getWidgetStyles(primaryColor = '#6366f1'): string {
  return `
    :host {
      --fl-primary: ${primaryColor};
      --fl-primary-hover: #4f46e5;
      --fl-bg: #0f172a;
      --fl-card-bg: rgba(30, 41, 59, 0.95);
      --fl-border: rgba(255, 255, 255, 0.12);
      --fl-text: #f8fafc;
      --fl-text-muted: #94a3b8;
      --fl-input-bg: rgba(15, 23, 42, 0.8);
      --fl-shadow: 0 20px 35px -5px rgba(0, 0, 0, 0.5), 0 10px 15px -5px rgba(0, 0, 0, 0.3);
      --fl-radius: 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      box-sizing: border-box;
      z-index: 2147483647;
      position: fixed;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .fl-overlay {
      position: fixed;
      bottom: 24px;
      right: 24px;
      max-width: 420px;
      width: calc(100vw - 48px);
      background: var(--fl-card-bg);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid var(--fl-border);
      border-radius: var(--fl-radius);
      box-shadow: var(--fl-shadow);
      color: var(--fl-text);
      overflow: hidden;
      animation: flSlideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      display: flex;
      flex-direction: column;
      max-height: calc(100vh - 48px);
    }

    @keyframes flSlideUp {
      from {
        opacity: 0;
        transform: translateY(20px) scale(0.96);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    .fl-header {
      padding: 20px 24px 16px 24px;
      border-bottom: 1px solid var(--fl-border);
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      background: rgba(15, 23, 42, 0.4);
    }

    .fl-title {
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--fl-text);
      line-height: 1.3;
    }

    .fl-desc {
      font-size: 0.85rem;
      color: var(--fl-text-muted);
      margin-top: 4px;
      line-height: 1.4;
    }

    .fl-close-btn {
      background: transparent;
      border: none;
      color: var(--fl-text-muted);
      cursor: pointer;
      padding: 4px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.15s ease;
      font-size: 1.25rem;
      line-height: 1;
    }

    .fl-close-btn:hover {
      color: var(--fl-text);
      background: rgba(255, 255, 255, 0.1);
    }

    .fl-body {
      padding: 20px 24px;
      overflow-y: auto;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .fl-question-group {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .fl-question-title {
      font-size: 0.95rem;
      font-weight: 600;
      color: var(--fl-text);
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .fl-required-star {
      color: #f43f5e;
      font-weight: bold;
    }

    .fl-question-desc {
      font-size: 0.8rem;
      color: var(--fl-text-muted);
    }

    /* Rating & NPS styles */
    .fl-rating-stars {
      display: flex;
      gap: 8px;
      margin-top: 4px;
    }

    .fl-star-btn {
      background: var(--fl-input-bg);
      border: 1px solid var(--fl-border);
      border-radius: 8px;
      padding: 8px 14px;
      font-size: 1.2rem;
      color: var(--fl-text-muted);
      cursor: pointer;
      transition: all 0.2s ease;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .fl-star-btn:hover, .fl-star-btn.active {
      border-color: #fbbf24;
      background: rgba(251, 191, 36, 0.15);
      color: #fbbf24;
      transform: scale(1.08);
    }

    .fl-nps-grid {
      display: grid;
      grid-template-columns: repeat(11, 1fr);
      gap: 4px;
      margin-top: 6px;
    }

    .fl-nps-btn {
      background: var(--fl-input-bg);
      border: 1px solid var(--fl-border);
      border-radius: 6px;
      padding: 8px 0;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--fl-text);
      cursor: pointer;
      text-align: center;
      transition: all 0.15s ease;
    }

    .fl-nps-btn:hover, .fl-nps-btn.active {
      background: var(--fl-primary);
      border-color: var(--fl-primary);
      color: #fff;
    }

    .fl-nps-labels {
      display: flex;
      justify-content: space-between;
      font-size: 0.72rem;
      color: var(--fl-text-muted);
      margin-top: 4px;
    }

    /* Choice Options */
    .fl-choice-options {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .fl-choice-item {
      display: flex;
      align-items: center;
      gap: 10px;
      background: var(--fl-input-bg);
      border: 1px solid var(--fl-border);
      border-radius: 8px;
      padding: 10px 14px;
      cursor: pointer;
      transition: all 0.15s ease;
      user-select: none;
      font-size: 0.9rem;
    }

    .fl-choice-item:hover {
      border-color: var(--fl-primary);
      background: rgba(99, 102, 241, 0.08);
    }

    .fl-choice-item.selected {
      border-color: var(--fl-primary);
      background: rgba(99, 102, 241, 0.18);
      font-weight: 600;
    }

    .fl-yes-no-group {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .fl-yes-no-btn {
      padding: 10px;
      text-align: center;
      background: var(--fl-input-bg);
      border: 1px solid var(--fl-border);
      border-radius: 8px;
      font-weight: 600;
      cursor: pointer;
      color: var(--fl-text);
      transition: all 0.15s ease;
    }

    .fl-yes-no-btn:hover, .fl-yes-no-btn.active {
      background: var(--fl-primary);
      border-color: var(--fl-primary);
      color: #fff;
    }

    /* Inputs */
    .fl-text-input, .fl-textarea, .fl-select {
      width: 100%;
      background: var(--fl-input-bg);
      border: 1px solid var(--fl-border);
      border-radius: 8px;
      padding: 10px 14px;
      color: var(--fl-text);
      font-size: 0.9rem;
      outline: none;
      font-family: inherit;
      transition: border-color 0.15s ease;
    }

    .fl-text-input:focus, .fl-textarea:focus, .fl-select:focus {
      border-color: var(--fl-primary);
      box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2);
    }

    .fl-textarea {
      resize: vertical;
      min-height: 80px;
    }

    .fl-error-text {
      color: #f43f5e;
      font-size: 0.78rem;
      margin-top: 4px;
    }

    .fl-footer {
      padding: 14px 24px 18px 24px;
      border-top: 1px solid var(--fl-border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(15, 23, 42, 0.4);
    }

    .fl-branding {
      font-size: 0.72rem;
      color: var(--fl-text-muted);
      display: flex;
      align-items: center;
      gap: 4px;
      text-decoration: none;
    }

    .fl-branding strong {
      color: var(--fl-text);
    }

    .fl-submit-btn {
      background: var(--fl-primary);
      border: none;
      color: #ffffff;
      padding: 10px 20px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      transition: all 0.2s ease;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .fl-submit-btn:hover {
      background: var(--fl-primary-hover);
      transform: translateY(-1px);
    }

    .fl-submit-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      transform: none;
    }

    /* Thank You Screen */
    .fl-thank-you {
      padding: 40px 24px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }

    .fl-thank-you-icon {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: rgba(16, 185, 129, 0.15);
      color: #10b981;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.5rem;
      margin-bottom: 4px;
    }

    .fl-thank-you-title {
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--fl-text);
    }

    .fl-thank-you-msg {
      font-size: 0.9rem;
      color: var(--fl-text-muted);
      line-height: 1.4;
      max-width: 320px;
    }

    /* Inline AI Conversational Follow-Up continuation inside existing widget */
    .fl-ai-stage {
      padding: 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      animation: flSlideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }

    .fl-ai-context-chip {
      font-size: 0.72rem;
      color: var(--fl-text-muted);
      background: rgba(15, 23, 42, 0.55);
      border: 1px solid var(--fl-border);
      border-radius: 10px;
      padding: 7px 10px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .fl-ai-bubble {
      background: rgba(99, 102, 241, 0.14);
      border: 1px solid rgba(129, 140, 248, 0.35);
      border-radius: 14px;
      border-top-left-radius: 4px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .fl-ai-badge {
      font-size: 0.64rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #a5b4fc;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    .fl-ai-question-text {
      font-size: 0.92rem;
      line-height: 1.45;
      color: var(--fl-text);
      font-weight: 500;
    }

    .fl-ai-notice {
      font-size: 0.76rem;
      color: #fcd34d;
      background: rgba(245, 158, 11, 0.12);
      border: 1px solid rgba(245, 158, 11, 0.3);
      border-radius: 8px;
      padding: 8px 10px;
    }

    .fl-ai-error {
      font-size: 0.76rem;
      color: #fda4af;
      background: rgba(244, 63, 94, 0.12);
      border: 1px solid rgba(244, 63, 94, 0.35);
      border-radius: 8px;
      padding: 8px 10px;
    }

    .fl-skip-btn {
      background: transparent;
      border: 1px solid var(--fl-border);
      color: var(--fl-text-muted);
      padding: 9px 14px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.85rem;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .fl-skip-btn:hover:not(:disabled) {
      color: var(--fl-text);
      background: rgba(255, 255, 255, 0.08);
    }

    .fl-skip-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .fl-footer-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .fl-quick-replies {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .fl-quick-chip {
      background: rgba(99, 102, 241, 0.12);
      border: 1px solid rgba(129, 140, 248, 0.35);
      color: #c7d2fe;
      border-radius: 999px;
      padding: 6px 11px;
      font-size: 0.76rem;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.15s ease;
      font-family: inherit;
    }

    .fl-quick-chip:hover:not(:disabled) {
      background: rgba(99, 102, 241, 0.28);
      border-color: var(--fl-primary);
      color: #ffffff;
      transform: translateY(-1px);
    }

    .fl-quick-chip.selected {
      background: var(--fl-primary);
      border-color: var(--fl-primary);
      color: #ffffff;
    }

    .fl-quick-chip:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `;
}
