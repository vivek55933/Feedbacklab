/**
 * Scoped Shadow DOM styles for the AI Conversational Follow-Up Widget.
 * Inspired by Linear, Intercom, and Typeform.
 */

export function getConversationalWidgetStyles(
  primaryColor = '#6366f1',
  mode: 'dark' | 'light' = 'dark'
): string {
  const isLight = mode === 'light';

  return `
    :host {
      --ec-primary: ${primaryColor};
      --ec-primary-soft: ${isLight ? 'rgba(99, 102, 241, 0.10)' : 'rgba(99, 102, 241, 0.18)'};
      --ec-bg: ${isLight ? '#ffffff' : '#0f172a'};
      --ec-surface: ${isLight ? '#f8fafc' : 'rgba(30, 41, 59, 0.92)'};
      --ec-header-bg: ${isLight ? '#ffffff' : 'rgba(15, 23, 42, 0.85)'};
      --ec-border: ${isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255, 255, 255, 0.10)'};
      --ec-text: ${isLight ? '#0f172a' : '#f8fafc'};
      --ec-text-muted: ${isLight ? '#64748b' : '#94a3b8'};
      --ec-input-bg: ${isLight ? '#ffffff' : 'rgba(15, 23, 42, 0.85)'};
      --ec-ai-bubble: ${isLight ? '#f1f5f9' : 'rgba(30, 41, 59, 0.95)'};
      --ec-shadow: ${
        isLight
          ? '0 24px 48px -12px rgba(15, 23, 42, 0.18), 0 8px 16px -4px rgba(15, 23, 42, 0.08)'
          : '0 24px 48px -12px rgba(0, 0, 0, 0.65), 0 8px 20px -4px rgba(0, 0, 0, 0.4)'
      };
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      box-sizing: border-box;
      position: fixed;
      z-index: 2147483647;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .ec-container {
      position: fixed;
      bottom: 24px;
      right: 24px;
      width: min(410px, calc(100vw - 24px));
      max-height: min(640px, calc(100vh - 36px));
      background: var(--ec-bg);
      border: 1px solid var(--ec-border);
      border-radius: 18px;
      box-shadow: var(--ec-shadow);
      color: var(--ec-text);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      animation: ecSlideIn 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }

    @media (max-width: 480px) {
      .ec-container {
        bottom: 12px;
        right: 12px;
        left: 12px;
        width: auto;
        max-height: calc(100vh - 24px);
        border-radius: 16px;
      }
    }

    @keyframes ecSlideIn {
      from { opacity: 0; transform: translateY(16px) scale(0.97); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    @keyframes ecFadeUp {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @keyframes ecBounce {
      0%, 80%, 100% { transform: translateY(0); opacity: 0.4; }
      40% { transform: translateY(-4px); opacity: 1; }
    }

    .ec-header {
      padding: 16px 18px;
      background: var(--ec-header-bg);
      border-bottom: 1px solid var(--ec-border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      backdrop-filter: blur(12px);
    }

    .ec-header-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .ec-brand-mark {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: linear-gradient(135deg, var(--ec-primary), #06b6d4);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-weight: 800;
      font-size: 15px;
      flex-shrink: 0;
      box-shadow: 0 4px 12px rgba(99, 102, 241, 0.35);
    }

    .ec-title-wrap {
      min-width: 0;
    }

    .ec-title {
      font-size: 0.95rem;
      font-weight: 700;
      color: var(--ec-text);
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .ec-subtitle {
      font-size: 0.72rem;
      color: var(--ec-text-muted);
      display: flex;
      align-items: center;
      gap: 5px;
      margin-top: 2px;
    }

    .ec-live-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #10b981;
      display: inline-block;
    }

    .ec-close-btn {
      width: 28px;
      height: 28px;
      border: none;
      background: transparent;
      color: var(--ec-text-muted);
      border-radius: 8px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      line-height: 1;
      transition: background 0.15s, color 0.15s;
      flex-shrink: 0;
    }

    .ec-close-btn:hover {
      background: ${isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.08)'};
      color: var(--ec-text);
    }

    .ec-thread {
      flex: 1;
      overflow-y: auto;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      scroll-behavior: smooth;
    }

    .ec-msg {
      display: flex;
      flex-direction: column;
      gap: 4px;
      animation: ecFadeUp 0.22s ease forwards;
      max-width: 90%;
    }

    .ec-msg-ai {
      align-self: flex-start;
    }

    .ec-msg-user {
      align-self: flex-end;
      align-items: flex-end;
    }

    .ec-msg-label {
      font-size: 0.68rem;
      font-weight: 600;
      color: var(--ec-text-muted);
      letter-spacing: 0.02em;
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 0 2px;
    }

    .ec-ai-tag {
      font-size: 0.62rem;
      font-weight: 700;
      text-transform: uppercase;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--ec-primary-soft);
      color: ${isLight ? '#4f46e5' : '#a5b4fc'};
      border: 1px solid ${isLight ? 'rgba(99,102,241,0.22)' : 'rgba(165,180,252,0.25)'};
    }

    .ec-bubble {
      padding: 11px 14px;
      border-radius: 14px;
      font-size: 0.88rem;
      line-height: 1.48;
      word-break: break-word;
      white-space: pre-wrap;
    }

    .ec-bubble-initial {
      background: var(--ec-ai-bubble);
      border: 1px solid var(--ec-border);
      color: var(--ec-text);
      border-top-left-radius: 4px;
      font-weight: 500;
    }

    .ec-bubble-followup {
      background: ${isLight ? '#eef2ff' : 'rgba(79, 70, 229, 0.16)'};
      border: 1px solid ${isLight ? 'rgba(99, 102, 241, 0.28)' : 'rgba(129, 140, 248, 0.35)'};
      color: var(--ec-text);
      border-top-left-radius: 4px;
    }

    .ec-bubble-user {
      background: var(--ec-primary);
      color: #ffffff;
      border-top-right-radius: 4px;
      box-shadow: 0 4px 12px rgba(99, 102, 241, 0.24);
    }

    .ec-bubble-loading {
      background: var(--ec-ai-bubble);
      border: 1px solid var(--ec-border);
      border-top-left-radius: 4px;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 11px 14px;
      color: var(--ec-text-muted);
      font-size: 0.82rem;
    }

    .ec-dots {
      display: inline-flex;
      gap: 4px;
    }

    .ec-dots span {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--ec-primary);
      animation: ecBounce 1.1s infinite ease-in-out;
    }

    .ec-dots span:nth-child(2) { animation-delay: 0.15s; }
    .ec-dots span:nth-child(3) { animation-delay: 0.3s; }

    .ec-notice {
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 0.78rem;
      line-height: 1.4;
      animation: ecFadeUp 0.2s ease forwards;
    }

    .ec-notice-warn {
      background: ${isLight ? '#fffbeb' : 'rgba(245, 158, 11, 0.12)'};
      border: 1px solid ${isLight ? '#fcd34d' : 'rgba(245, 158, 11, 0.3)'};
      color: ${isLight ? '#92400e' : '#fcd34d'};
    }

    .ec-notice-error {
      background: ${isLight ? '#fef2f2' : 'rgba(244, 63, 94, 0.12)'};
      border: 1px solid ${isLight ? '#fecdd3' : 'rgba(244, 63, 94, 0.35)'};
      color: ${isLight ? '#be123c' : '#fda4af'};
    }

    .ec-confirm-card {
      background: ${isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.12)'};
      border: 1px solid ${isLight ? '#a7f3d0' : 'rgba(16, 185, 129, 0.3)'};
      border-radius: 14px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
      animation: ecFadeUp 0.25s ease forwards;
    }

    .ec-confirm-head {
      display: flex;
      align-items: center;
      gap: 8px;
      color: ${isLight ? '#047857' : '#34d399'};
      font-weight: 700;
      font-size: 0.9rem;
    }

    .ec-confirm-check {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #10b981;
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      font-weight: 800;
      flex-shrink: 0;
    }

    .ec-confirm-text {
      font-size: 0.82rem;
      color: ${isLight ? '#065f46' : '#d1fae5'};
      line-height: 1.45;
    }

    .ec-composer {
      padding: 14px 16px 12px 16px;
      border-top: 1px solid var(--ec-border);
      background: var(--ec-header-bg);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .ec-textarea {
      width: 100%;
      min-height: 68px;
      max-height: 140px;
      resize: vertical;
      background: var(--ec-input-bg);
      border: 1px solid var(--ec-border);
      border-radius: 11px;
      padding: 10px 12px;
      color: var(--ec-text);
      font-family: inherit;
      font-size: 0.86rem;
      line-height: 1.4;
      outline: none;
      transition: border-color 0.15s, box-shadow 0.15s;
    }

    .ec-textarea:focus {
      border-color: var(--ec-primary);
      box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.18);
    }

    .ec-textarea:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .ec-composer-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .ec-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .ec-char-count {
      font-size: 0.7rem;
      color: var(--ec-text-muted);
    }

    .ec-btn {
      border: none;
      border-radius: 9px;
      padding: 8px 14px;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.12s, opacity 0.15s, background 0.15s;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .ec-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
      transform: none;
    }

    .ec-btn-primary {
      background: var(--ec-primary);
      color: #ffffff;
    }

    .ec-btn-primary:hover:not(:disabled) {
      filter: brightness(1.08);
      transform: translateY(-1px);
    }

    .ec-btn-ghost {
      background: transparent;
      color: var(--ec-text-muted);
      border: 1px solid var(--ec-border);
    }

    .ec-btn-ghost:hover:not(:disabled) {
      color: var(--ec-text);
      background: ${isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.06)'};
    }

    .ec-footer {
      padding: 8px 16px 10px 16px;
      border-top: 1px solid var(--ec-border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.69rem;
      color: var(--ec-text-muted);
      background: ${isLight ? '#f8fafc' : 'rgba(15, 23, 42, 0.95)'};
    }

    .ec-footer strong {
      color: var(--ec-text);
    }
  `;
}
