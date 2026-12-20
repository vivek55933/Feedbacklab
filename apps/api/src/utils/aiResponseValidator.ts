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
      if (union > 0 && overlap / union >= 0.75) {
        return true;
      }
    }
  }

  return false;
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

export const InitialAnalysisSchema = z.object({
  needsFollowUp: z.boolean(),
  reason: z.string().min(1).max(600),
  followUpQuestion: z.string().max(320).nullable().optional(),
  category: z.string().min(1).max(80),
  sentiment: SentimentEnum,
  actionability: ActionabilityEnum,
  confidence: z.number().min(0).max(1),
  summary: z.string().max(800).nullable().optional(),
});

export type ValidatedInitialAnalysis = z.infer<typeof InitialAnalysisSchema>;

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
  const normalized = {
    needsFollowUp: Boolean(record.needsFollowUp),
    reason: sanitizeUserText(record.reason || 'Analysis completed.', 600),
    followUpQuestion:
      typeof record.followUpQuestion === 'string' && record.followUpQuestion.trim()
        ? sanitizeUserText(record.followUpQuestion, 320)
        : null,
    category: sanitizeUserText(record.category || 'General Feedback', 80),
    sentiment: normalizeSentiment(record.sentiment),
    actionability: normalizeActionability(record.actionability),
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
  if (!options.canAskFollowUp) {
    return { ...parsed, needsFollowUp: false, followUpQuestion: null };
  }

  if (parsed.confidence < options.minConfidence) {
    return { ...parsed, needsFollowUp: false, followUpQuestion: null };
  }

  if (parsed.needsFollowUp) {
    if (!parsed.followUpQuestion || parsed.followUpQuestion.length < 6) {
      return { ...parsed, needsFollowUp: false, followUpQuestion: null };
    }
    if (isDuplicateQuestion(parsed.followUpQuestion, options.previousQuestions)) {
      return {
        ...parsed,
        needsFollowUp: false,
        followUpQuestion: null,
        reason: `${parsed.reason} (Skipped duplicate follow-up question.)`,
      };
    }
  } else {
    return { ...parsed, followUpQuestion: null };
  }

  return parsed;
}

export const FinalSummarySchema = z.object({
  summary: z.string().min(5).max(1200),
  category: z.string().min(1).max(80),
  sentiment: SentimentEnum,
  actionability: ActionabilityEnum,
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
    confidence:
      typeof record.confidence === 'number' && !Number.isNaN(record.confidence)
        ? Math.min(Math.max(record.confidence > 1 ? record.confidence / 100 : record.confidence, 0), 1)
        : 0.85,
    reason: typeof record.reason === 'string' && record.reason.trim() ? sanitizeUserText(record.reason, 600) : undefined,
  };

  return FinalSummarySchema.parse(normalized);
}
