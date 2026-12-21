import { z } from 'zod';

/**
 * Sanitizes untrusted user text before embedding into LLM prompts or storing.
 * Removes null bytes and non-printing control characters while preserving newlines/tabs.
 */
export function sanitizeUserText(input: unknown, maxLength = 2000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Redacts common sensitive patterns (API keys, bearer tokens, card-like digits)
 * before sending user feedback text to an external AI provider.
 */
export function redactSensitiveDataForAi(text: string): string {
  return text
    .replace(/\b(sk|pk|AIza|ghp|xox[baprs])[_-][A-Za-z0-9_-]{12,}\b/g, '[REDACTED_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/\b(?:\d[ -]*?){13,19}\b/g, '[REDACTED_NUMBER]');
}

/**
 * Escapes XML delimiter tags inside untrusted user feedback to resist prompt injection.
 */
export function fenceForPrompt(text: string, tag: string): string {
  const cleaned = redactSensitiveDataForAi(text).replace(new RegExp(`</?${tag}[^>]*>`, 'gi'), '');
  return `<${tag}>\n${cleaned}\n</${tag}>`;
}

/**
 * Normalizes a question string for duplicate comparison.
 */
function normalizeQuestion(q: string): string {
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes Jaccard word overlap to avoid asking semantically identical questions twice.
 */
export function isDuplicateQuestion(candidate: string, previousQuestions: string[]): boolean {
  const normCandidate = normalizeQuestion(candidate);
  if (!normCandidate) return true;

  const stopWords = new Set([
    'the', 'a', 'an', 'is', 'was', 'were', 'are', 'to', 'of', 'in', 'on', 'for', 'with',
    'you', 'your', 'did', 'do', 'does', 'could', 'would', 'can', 'please', 'tell', 'us', 'more', 'about',
  ]);
  const candTokens = new Set(normCandidate.split(' ').filter((w) => w.length > 2 && !stopWords.has(w)));

  for (const prev of previousQuestions) {
    const normPrev = normalizeQuestion(prev);
    if (!normPrev) continue;
    if (normCandidate === normPrev) return true;

    const prevTokens = new Set(normPrev.split(' ').filter((w) => w.length > 2 && !stopWords.has(w)));
    if (candTokens.size > 0 && prevTokens.size > 0) {
      let overlap = 0;
      for (const tok of candTokens) {
        if (prevTokens.has(tok)) overlap++;
      }
      const union = new Set([...candTokens, ...prevTokens]).size;
      if (union > 0 && overlap / union >= 0.72) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Detects generic live-support chatbot greetings that shouldn't appear in feedback forms.
 */
export function isGenericChatbotQuestion(question: string): boolean {
  const q = normalizeQuestion(question);
  return (
    /^hi there/.test(q) ||
    /how can (i|we) help( you)?( today)?\b/.test(q) ||
    /how may (i|we) assist/.test(q) ||
    /what can (i|we) do for you/.test(q) ||
    /what can (i|we) help you with/.test(q)
  );
}

/**
 * Trims multi-question responses down to a single crisp question (first interrogative sentence).
 */
export function ensureSingleQuestion(raw: string, maxLen = 190): string {
  const clean = sanitizeUserText(raw, 400).replace(/\s+/g, ' ');
  if (!clean) return '';

  // Keep only up to the first question mark if multiple distinct questions are concatenated
  const firstQMark = clean.indexOf('?');
  if (firstQMark !== -1 && clean.indexOf('?', firstQMark + 1) !== -1) {
    const first = clean.slice(0, firstQMark + 1).trim();
    if (first.length >= 12) {
      return first.slice(0, maxLen);
    }
  }

  return clean.length > maxLen ? `${clean.slice(0, maxLen - 3).trim()}...` : clean;
}

/**
 * Detects empty, punctuation-only, or obvious test noise text submissions
 * so we avoid wasting LLM calls or inventing chatbot greetings.
 */
export function isPureNoiseText(text: string): boolean {
  const cleaned = text.trim().toLowerCase();
  if (!cleaned) return true;
  if (/^[^a-z0-9]+$/.test(cleaned)) return true; // punctuation/symbols only
  if (/^(\d+|asdf[a-z]*|qwer[a-z]*|zxcv[a-z]*|hjkl+|test+|testing|xyz+|abc+|n\/a|na|none|nil|hi|hello|hey|yo|sup|\.+)$/.test(cleaned)) {
    return true;
  }
  if (/(.)\1{5,}/.test(cleaned)) return true; // repeated single character spam e.g. "aaaaaa"
  return false;
}

/**
 * Sanitizes and deduplicates contextual quick-reply chips (2-4 short taps).
 */
export function sanitizeSuggestedReplies(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = sanitizeUserText(item, 44).replace(/[\r\n]+/g, ' ').trim();
    if (clean.length < 2) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 4) break;
  }

  return out;
}

/**
 * Extracts raw JSON object from LLM text output (handles accidental markdown fences).
 */
export function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('AI returned an empty response.');
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fencedMatch?.[1]) {
      return JSON.parse(fencedMatch[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('AI output did not contain valid JSON.');
  }
}

const SentimentEnum = z.enum(['Positive', 'Neutral', 'Negative', 'Mixed']);
const ActionabilityEnum = z.enum(['High', 'Medium', 'Low']);
const SeverityEnum = z.enum(['low', 'medium', 'high', 'critical']);

function normalizeSentiment(val: unknown): 'Positive' | 'Neutral' | 'Negative' | 'Mixed' {
  const s = String(val || '').trim().toLowerCase();
  if (s.includes('pos') && s.includes('neg')) return 'Mixed';
  if (s.includes('mix')) return 'Mixed';
  if (s.includes('pos')) return 'Positive';
  if (s.includes('neg')) return 'Negative';
  return 'Neutral';
}

function normalizeActionability(val: unknown): 'High' | 'Medium' | 'Low' {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'high') return 'High';
  if (s === 'medium' || s === 'med') return 'Medium';
  return 'Low';
}

function normalizeSeverity(val: unknown): 'low' | 'medium' | 'high' | 'critical' {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'critical' || s === 'blocker' || s === 'urgent') return 'critical';
  if (s === 'high' || s === 'major') return 'high';
  if (s === 'medium' || s === 'med' || s === 'moderate') return 'medium';
  return 'low';
}

export const InitialAnalysisSchema = z.object({
  needsFollowUp: z.boolean(),
  reason: z.string().min(1).max(600),
  followUpQuestion: z.string().max(240).nullable().optional(),
  suggestedReplies: z.array(z.string().max(48)).max(4).optional().default([]),
  category: z.string().min(1).max(80),
  sentiment: SentimentEnum,
  actionability: ActionabilityEnum,
  severity: SeverityEnum.optional().default('low'),
  missingContext: z.string().max(300).nullable().optional(),
  suggestedAction: z.string().max(400).nullable().optional(),
  confidence: z.number().min(0).max(1),
  summary: z.string().max(800).nullable().optional(),
});

export type ValidatedInitialAnalysis = z.infer<typeof InitialAnalysisSchema>;

export interface QualityIssue {
  code: 'GENERIC_GREETING' | 'DUPLICATE_QUESTION' | 'EMPTY_QUESTION';
  message: string;
}

export function checkFollowUpQuality(
  question: string | null | undefined,
  previousQuestions: string[]
): QualityIssue | null {
  if (!question || question.trim().length < 6) {
    return { code: 'EMPTY_QUESTION', message: 'Follow-up question was empty or too short.' };
  }
  if (isGenericChatbotQuestion(question)) {
    return {
      code: 'GENERIC_GREETING',
      message: 'Follow-up sounded like a generic support chatbot greeting rather than a feedback clarification question.',
    };
  }
  if (isDuplicateQuestion(question, previousQuestions)) {
    return { code: 'DUPLICATE_QUESTION', message: 'Follow-up duplicated an earlier question.' };
  }
  return null;
}

export function validateInitialAnalysisOutput(
  raw: unknown,
  options: {
    previousQuestions: string[];
    canAskFollowUp: boolean;
    minConfidence: number;
  }
): ValidatedInitialAnalysis {
  if (!raw || typeof raw !== 'object') {
    throw new Error('AI analysis output must be a JSON object.');
  }

  const record = raw as Record<string, unknown>;
  const cleanedQuestion =
    typeof record.followUpQuestion === 'string' && record.followUpQuestion.trim()
      ? ensureSingleQuestion(record.followUpQuestion, 190)
      : null;

  const normalized = {
    needsFollowUp: Boolean(record.needsFollowUp),
    reason: sanitizeUserText(record.reason || 'Analysis completed.', 600),
    followUpQuestion: cleanedQuestion,
    suggestedReplies: sanitizeSuggestedReplies(record.suggestedReplies),
    category: sanitizeUserText(record.category || 'General Feedback', 80),
    sentiment: normalizeSentiment(record.sentiment),
    actionability: normalizeActionability(record.actionability),
    severity: record.severity ? normalizeSeverity(record.severity) : 'low',
    missingContext:
      typeof record.missingContext === 'string' && record.missingContext.trim()
        ? sanitizeUserText(record.missingContext, 300)
        : null,
    suggestedAction:
      typeof record.suggestedAction === 'string' && record.suggestedAction.trim()
        ? sanitizeUserText(record.suggestedAction, 400)
        : null,
    confidence:
      typeof record.confidence === 'number' && !Number.isNaN(record.confidence)
        ? Math.min(Math.max(record.confidence > 1 ? record.confidence / 100 : record.confidence, 0), 1)
        : 0.7,
    summary:
      typeof record.summary === 'string' && record.summary.trim()
        ? sanitizeUserText(record.summary, 800)
        : null,
  };

  const parsed = InitialAnalysisSchema.parse(normalized);

  // Enforce backend safety & decision rules regardless of what the LLM returned
  if (!options.canAskFollowUp || parsed.confidence < options.minConfidence || !parsed.needsFollowUp) {
    return { ...parsed, needsFollowUp: false, followUpQuestion: null, suggestedReplies: [] };
  }

  const qualityIssue = checkFollowUpQuality(parsed.followUpQuestion, options.previousQuestions);
  if (qualityIssue) {
    return {
      ...parsed,
      needsFollowUp: false,
      followUpQuestion: null,
      suggestedReplies: [],
      reason: `${parsed.reason} (Suppressed: ${qualityIssue.message})`,
    };
  }

  return parsed;
}

export const FinalSummarySchema = z.object({
  summary: z.string().min(5).max(1200),
  category: z.string().min(1).max(80),
  sentiment: SentimentEnum,
  actionability: ActionabilityEnum,
  severity: SeverityEnum.optional().default('low'),
  suggestedAction: z.string().max(400).nullable().optional(),
  confidence: z.number().min(0).max(1),
  reason: z.string().max(600).optional(),
});

export type ValidatedFinalSummary = z.infer<typeof FinalSummarySchema>;

export function validateFinalSummaryOutput(raw: unknown): ValidatedFinalSummary {
  if (!raw || typeof raw !== 'object') {
    throw new Error('AI summary output must be a JSON object.');
  }

  const record = raw as Record<string, unknown>;
  const normalized = {
    summary: sanitizeUserText(record.summary, 1200),
    category: sanitizeUserText(record.category || 'General Feedback', 80),
    sentiment: normalizeSentiment(record.sentiment),
    actionability: normalizeActionability(record.actionability),
    severity: record.severity ? normalizeSeverity(record.severity) : 'low',
    suggestedAction:
      typeof record.suggestedAction === 'string' && record.suggestedAction.trim()
        ? sanitizeUserText(record.suggestedAction, 400)
        : null,
    confidence:
      typeof record.confidence === 'number' && !Number.isNaN(record.confidence)
        ? Math.min(Math.max(record.confidence > 1 ? record.confidence / 100 : record.confidence, 0), 1)
        : 0.85,
    reason: typeof record.reason === 'string' && record.reason.trim() ? sanitizeUserText(record.reason, 600) : undefined,
  };

  return FinalSummarySchema.parse(normalized);
}
