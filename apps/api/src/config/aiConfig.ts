/**
 * Configurable server-side AI provider configuration.
 * API keys are read strictly from environment variables and never exposed to clients.
 */

export type AiProviderType = 'openai' | 'gemini';

export interface ResolvedAiConfig {
  configured: boolean;
  provider: AiProviderType | null;
  apiKey: string | null;
  baseUrl: string | null;
  model: string | null;
  timeoutMs: number;
  maxFollowUps: number;
  minConfidence: number;
  maxInputLength: number;
  setupInstructions?: string;
}

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_FOLLOW_UPS = 1;
const DEFAULT_MIN_CONFIDENCE = 0.5;
const DEFAULT_MAX_INPUT_LENGTH = 2000;

function parseBoundedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = raw ? parseInt(raw, 10) : NaN;
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

function parseBoundedFloat(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = raw ? parseFloat(raw) : NaN;
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

function isUsableKey(key: string | undefined): key is string {
  return Boolean(key && key.trim().length >= 8 && !key.includes('your_') && !key.includes('YOUR_'));
}

export function getAiConfig(): ResolvedAiConfig {
  const requestedProvider = (process.env.AI_PROVIDER || 'auto').trim().toLowerCase();
  const timeoutMs = parseBoundedInt(process.env.AI_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 2000, 60000);
  const maxFollowUps = parseBoundedInt(process.env.AI_MAX_FOLLOW_UPS, DEFAULT_MAX_FOLLOW_UPS, 0, 5);
  const minConfidence = parseBoundedFloat(process.env.AI_MIN_CONFIDENCE, DEFAULT_MIN_CONFIDENCE, 0, 1);

  const openAiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY;
  const openAiBaseUrl = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const openAiModel = (process.env.AI_MODEL || 'gpt-4o-mini').trim();

  const geminiKey = process.env.GEMINI_API_KEY;
  const geminiModel = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();

  if (requestedProvider === 'openai' || requestedProvider === 'openai-compatible') {
    if (isUsableKey(openAiKey)) {
      return {
        configured: true,
        provider: 'openai',
        apiKey: openAiKey.trim(),
        baseUrl: openAiBaseUrl,
        model: openAiModel,
        timeoutMs,
        maxFollowUps,
        minConfidence,
        maxInputLength: DEFAULT_MAX_INPUT_LENGTH,
      };
    }
  } else if (requestedProvider === 'gemini') {
    if (isUsableKey(geminiKey)) {
      return {
        configured: true,
        provider: 'gemini',
        apiKey: geminiKey.trim(),
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: geminiModel,
        timeoutMs,
        maxFollowUps,
        minConfidence,
        maxInputLength: DEFAULT_MAX_INPUT_LENGTH,
      };
    }
  } else {
    // Auto-detect: prefer OpenAI-compatible if AI_API_KEY/OPENAI_API_KEY set, else Gemini
    if (isUsableKey(openAiKey)) {
      return {
        configured: true,
        provider: 'openai',
        apiKey: openAiKey.trim(),
        baseUrl: openAiBaseUrl,
        model: openAiModel,
        timeoutMs,
        maxFollowUps,
        minConfidence,
        maxInputLength: DEFAULT_MAX_INPUT_LENGTH,
      };
    }
    if (isUsableKey(geminiKey)) {
      return {
        configured: true,
        provider: 'gemini',
        apiKey: geminiKey.trim(),
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: geminiModel,
        timeoutMs,
        maxFollowUps,
        minConfidence,
        maxInputLength: DEFAULT_MAX_INPUT_LENGTH,
      };
    }
  }

  return {
    configured: false,
    provider: null,
    apiKey: null,
    baseUrl: null,
    model: null,
    timeoutMs,
    maxFollowUps,
    minConfidence,
    maxInputLength: DEFAULT_MAX_INPUT_LENGTH,
    setupInstructions:
      'Set GEMINI_API_KEY (for Google Gemini) or AI_API_KEY / OPENAI_API_KEY (with optional AI_BASE_URL and AI_MODEL for OpenAI-compatible APIs) in Feedbacklab/.env, then restart the API server.',
  };
}

/**
 * Returns non-sensitive AI configuration metadata safe for admin diagnostics.
 */
export function getPublicAiStatus() {
  const cfg = getAiConfig();
  return {
    configured: cfg.configured,
    provider: cfg.provider,
    model: cfg.model,
    maxFollowUps: cfg.maxFollowUps,
    minConfidence: cfg.minConfidence,
    timeoutMs: cfg.timeoutMs,
    setupInstructions: cfg.configured ? undefined : cfg.setupInstructions,
  };
}
