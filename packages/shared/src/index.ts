/**
 * FeedbackLab Shared Types & Constants
 */

// Error Codes
export const ErrorCodes = {
  INVALID_API_KEY: 'INVALID_API_KEY',
  SDK_ORIGIN_NOT_ALLOWED: 'SDK_ORIGIN_NOT_ALLOWED',
  PROJECT_NOT_FOUND: 'PROJECT_NOT_FOUND',
  ENVIRONMENT_NOT_FOUND: 'ENVIRONMENT_NOT_FOUND',
  FORM_NOT_FOUND: 'FORM_NOT_FOUND',
  FORM_INACTIVE: 'FORM_INACTIVE',
  INVALID_REQUEST: 'INVALID_REQUEST',
  SESSION_REQUIRED: 'SESSION_REQUIRED',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  AI_NOT_CONFIGURED: 'AI_NOT_CONFIGURED',
  AI_GENERATION_FAILED: 'AI_GENERATION_FAILED',
  AI_TIMEOUT: 'AI_TIMEOUT',
  CONVERSATION_NOT_FOUND: 'CONVERSATION_NOT_FOUND',
  CONVERSATION_INVALID_STATE: 'CONVERSATION_INVALID_STATE',
  FORBIDDEN: 'FORBIDDEN',
} as const;

export type ErrorCode = typeof ErrorCodes[keyof typeof ErrorCodes];

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ErrorCode | string;
    message: string;
    details?: Record<string, unknown> | unknown[];
  };
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

// Form Question Types
export const QuestionTypes = {
  RATING: 'rating',
  NPS: 'nps',
  SINGLE_CHOICE: 'single_choice',
  MULTIPLE_CHOICE: 'multiple_choice',
  YES_NO: 'yes_no',
  SHORT_TEXT: 'short_text',
  LONG_TEXT: 'long_text',
  DROPDOWN: 'dropdown',
} as const;

export type QuestionType = typeof QuestionTypes[keyof typeof QuestionTypes];

export interface FormQuestionDto {
  id: string;
  formId: string;
  type: QuestionType;
  title: string;
  description?: string | null;
  isRequired: boolean;
  orderIndex: number;
  options?: string[]; // Parsed from JSON
  settings?: {
    min?: number;
    max?: number;
    minLabel?: string;
    maxLabel?: string;
    placeholder?: string;
    maxLength?: number;
    [key: string]: unknown;
  };
}

export interface FormTheme {
  primaryColor?: string;
  backgroundColor?: string;
  textColor?: string;
  borderRadius?: string;
  position?: 'bottom-right' | 'bottom-left' | 'center' | 'top-right';
}

export interface FormTargetingConfig {
  enabled?: boolean;
  websiteDomain?: string;
  targetSegments?: string[];
  triggerEvent?: string;
  pagePattern?: string;
  deviceTarget?: 'all' | 'desktop' | 'mobile' | 'tablet';
  frequencyDays?: number;
  delaySeconds?: number;
  minPageViews?: number;
  campaignStatus?: 'active' | 'paused' | 'draft';
  baselineSnapshot?: Record<string, unknown>;
}

export interface FormSettings {
  allowMultipleResponses?: boolean;
  showBranding?: boolean;
  thankYouTitle?: string;
  thankYouMessage?: string;
  autoCloseDelay?: number; // ms
<<<<<<< HEAD
  // Campaign-level AI Conversational Follow-Up configuration
  aiFollowUpEnabled?: boolean;
  aiMaxFollowUps?: number;
  aiFollowUpBehavior?: 'smart' | 'low_score_and_vague' | 'always_when_vague' | 'include_positive';
  aiLanguage?: string;
  aiObjective?: string;
=======
  targeting?: FormTargetingConfig;
  [key: string]: unknown;
>>>>>>> 99f1bd1 (silent user intelligence)
}

export interface FormDto {
  id: string;
  projectId: string;
  environmentId: string;
  name: string;
  slug: string;
  shareId: string;
  description?: string | null;
  status: 'active' | 'draft' | 'archived';
  theme: FormTheme;
  settings: FormSettings;
  questions: FormQuestionDto[];
  createdAt: string;
  updatedAt: string;
}

// AI Form Generator Types
export interface GenerateFormRequest {
  topic: string;
  audience?: string;
  goal?: string;
  questionCount?: number;
  style?: 'balanced' | 'short' | 'detailed';
  projectId?: string;
  environmentId?: string;
}

export interface GeneratedFormQuestion {
  type: QuestionType;
  title: string;
  description?: string | null;
  isRequired: boolean;
  options?: Array<{ label: string; value: string }> | string[];
  settings?: Record<string, unknown>;
}

export interface GeneratedFormDraft {
  title: string;
  description: string;
  questions: GeneratedFormQuestion[];
}

export interface GenerateFormResponse {
  form: GeneratedFormDraft;
  provider: string;
  model: string;
}

// SDK Endpoints Payload Types
export interface SdkValidateRequest {
  publishableKey: string;
  origin: string;
  sdkVersion?: string;
}

export interface SdkValidateResponse {
  valid: boolean;
  projectId: string;
  projectName: string;
  environmentId: string;
  environment: string;
  allowedOrigin: boolean;
}

export interface SdkSessionRequest {
  publishableKey: string;
  anonymousId: string;
  userId?: string;
  origin: string;
  userAgent?: string;
  sdkVersion?: string;
}

export interface SdkSessionResponse {
  sessionId: string;
  projectId: string;
  environmentId: string;
  anonymousId: string;
  userId?: string | null;
  createdAt: string;
}

export interface IdentifyRequest {
  publishableKey: string;
  sessionId?: string;
  anonymousId: string;
  userId: string;
  traits?: Record<string, unknown>;
}

export interface IdentifyResponse {
  identified: boolean;
  userId: string;
  traitsCount: number;
}

export interface TrackEventRequest {
  publishableKey: string;
  eventId?: string;
  sessionId?: string;
  anonymousId: string;
  userId?: string;
  eventName: string;
  properties?: Record<string, unknown>;
  origin?: string;
  timestamp?: string;
}

export interface TrackEventResponse {
  eventId: string;
  eventName: string;
  timestamp: string;
  deduplicated?: boolean;
}

export interface SubmitResponseRequest {
  publishableKey?: string; // Optional if submitted from public share link
  shareId?: string;       // Used if submitted via public share link
  formId?: string;        // Used if submitted via SDK
  sessionId?: string;
  anonymousId?: string;
  userId?: string;
  source: 'sdk' | 'public_link';
  origin?: string;
  context?: Record<string, unknown>;
  answers: {
    questionId: string;
    value: string | number | boolean | string[];
  }[];
}

export interface SubmitResponseResult {
  responseId: string;
  formId: string;
  submittedAt: string;
  isComplete: boolean;
  followUpToken?: string;
  aiFollowUp?: ResponseAiFollowUpState;
}

// Unified AI Follow-Up state embedded inside Response records
export type ResponseAiFollowUpStatus =
  | 'none'
  | 'awaiting_follow_up'
  | 'completed'
  | 'skipped'
  | 'failed';

export type ResponseAiSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface ResponseFollowUpQuestionItem {
  id: string;
  question: string;
  answer: string | null;
  reason?: string | null;
  suggestedReplies?: string[];
  skipped: boolean;
  createdAt: string;
  answeredAt: string | null;
}

export interface ResponseAiFollowUpState {
  enabled: boolean;
  triggered: boolean;
  status: ResponseAiFollowUpStatus;
  followUpQuestion?: string | null;
  followUpId?: string | null;
  suggestedReplies?: string[];
  turnNumber?: number;
  maxFollowUps?: number;
  aiStatus?: 'analyzed' | 'not_configured' | 'unavailable' | 'disabled' | 'skipped';
  aiWarning?: string | null;
  questions: ResponseFollowUpQuestionItem[];
  analysis: {
    category: string | null;
    sentiment: string | null;
    actionability: string | null;
    initialActionability?: string | null;
    confidence: number | null;
    severity?: ResponseAiSeverity | null;
    missingContext?: string | null;
    suggestedAction?: string | null;
    summary: string | null;
    reason?: string | null;
    provider?: string | null;
    model?: string | null;
    error?: string | null;
  };
}

export interface AiFollowUpAnalyticsSummary {
  totalSubmissions: number;
  clarificationNeeded: number;
  followUpsGenerated: number;
  completedFollowUps: number;
  skippedFollowUps: number;
  awaitingFollowUps: number;
  failedFollowUps: number;
  completionRate: number;
  enrichmentRate: number;
  avgConfidence?: number;
  actionabilityUpliftCount?: number;
  severityBreakdown?: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  topClarificationTopics: Array<{ topic: string; count: number }>;
  sentimentDistribution: Array<{ name: string; count: number; percentage: number }>;
  actionableBreakdown: {
    high: number;
    medium: number;
    low: number;
    unknown: number;
  };
}

// Webhook Events
export const WebhookEvents = {
  FEEDBACK_SUBMITTED: 'feedback.submitted',
  FEEDBACK_CREATED: 'feedback.created',
  EVENT_RECEIVED: 'event.received',
  FORM_UPDATED: 'form.updated',
  SESSION_STARTED: 'session.started',
  CONVERSATION_COMPLETED: 'feedback.conversation.completed',
  CONVERSATION_SKIPPED: 'feedback.conversation.skipped',
} as const;

export type WebhookEventType = typeof WebhookEvents[keyof typeof WebhookEvents];

export interface WebhookPayload<T = unknown> {
  id: string;
  event: WebhookEventType;
  projectId: string;
  environmentId: string;
  timestamp: string;
  data: T;
}

// SDK Client Options
export interface FeedbackLabOptions {
  apiHost?: string;
  debug?: boolean;
  autoStartSession?: boolean;
  autoTrackPageViews?: boolean;
  autoTrackExit?: boolean;
  sessionTimeoutMinutes?: number;
  maxRetries?: number;
  theme?: FormTheme;
}

export interface SdkDiagnostics {
  eventsSent: number;
  eventsSucceeded: number;
  eventsFailed: number;
  duplicatesBlocked: number;
  queuedRetries: number;
  lastSyncAt: string | null;
  recentFailures: Array<{
    eventName: string;
    error: string;
    timestamp: string;
  }>;
}

export interface SdkStatus {
  initialized: boolean;
  connected: boolean;
  publishableKey: string | null;
  projectId: string | null;
  environment: string | null;
  sessionId: string | null;
  anonymousId: string | null;
  userId: string | null;
  lastEvent: string | null;
  lastError: string | null;
  version: string;
  diagnostics?: SdkDiagnostics;
}

// AI Conversational Follow-Up Types
export type ConversationStatus =
  | 'analyzing'
  | 'awaiting_follow_up'
  | 'completed'
  | 'skipped'
  | 'failed';

export type ConversationSentiment = 'Positive' | 'Neutral' | 'Negative' | 'Mixed';
export type ConversationActionability = 'High' | 'Medium' | 'Low';

export interface FollowUpEntryDto {
  id: string;
  sequenceNumber: number;
  question: string;
  answer: string | null;
  reason?: string | null;
  skipped: boolean;
  generatedAt: string;
  answeredAt: string | null;
}

export interface ConversationAiAnalysisDto {
  reason: string | null;
  category: string | null;
  sentiment: ConversationSentiment | string | null;
  actionability: ConversationActionability | string | null;
  confidence: number | null;
  summary: string | null;
  provider?: string | null;
  model?: string | null;
  error?: string | null;
}

export interface FeedbackConversationDto {
  id: string;
  projectId: string;
  environmentId: string;
  campaignId: string;
  campaignTitle?: string | null;
  userId: string | null;
  anonymousId: string | null;
  sessionId: string | null;
  origin: string | null;
  context: Record<string, unknown>;
  originalQuestion: string;
  originalResponse: string;
  maxFollowUps: number;
  needsFollowUp: boolean;
  followUps: FollowUpEntryDto[];
  aiAnalysis: ConversationAiAnalysisDto;
  status: ConversationStatus;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface ConversationalSubmitResponse {
  feedbackId: string;
  conversationToken: string;
  status: ConversationStatus;
  needsFollowUp: boolean;
  followUpQuestion: string | null;
  aiConfigured: boolean;
  aiStatus: 'analyzed' | 'not_configured' | 'unavailable' | 'disabled';
  aiWarning?: string | null;
  aiAnalysis: ConversationAiAnalysisDto;
  message: string;
}

export interface ConversationalAnswerResponse {
  feedbackId: string;
  status: ConversationStatus;
  needsFollowUp: boolean;
  followUpQuestion: string | null;
  aiConfigured: boolean;
  aiStatus: 'analyzed' | 'not_configured' | 'unavailable';
  aiWarning?: string | null;
  aiAnalysis: ConversationAiAnalysisDto;
  message: string;
}

export interface ConversationalAnalyticsDto {
  totals: {
    totalFeedback: number;
    followUpsGenerated: number;
    completedConversations: number;
    completedWithFollowUp: number;
    completedWithoutFollowUp: number;
    skippedFollowUps: number;
    awaitingFollowUp: number;
    failedAnalysis: number;
    enrichmentRate: number; // % of follow-ups generated that users answered
  };
  categories: Array<{ name: string; count: number; percentage: number }>;
  sentiments: Array<{ name: string; count: number; percentage: number }>;
  actionability: Array<{ name: string; count: number; percentage: number }>;
  campaigns: Array<{ campaignId: string; count: number; followUpCount: number; completedCount: number }>;
  topIssues: Array<{
    category: string;
    count: number;
    negativeCount: number;
    sampleReason: string | null;
    sampleSummary: string | null;
  }>;
  purchaseDropOffReasons: Array<{
    reason: string;
    category: string;
    count: number;
  }>;
  insights: string[];
  aiProvider: {
    configured: boolean;
    provider: string | null;
    model: string | null;
  };
}

export interface ConversationalFeedbackOptions {
  campaignId: string;
  question: string;
  title?: string;
  subtitle?: string;
  conversationalFollowUp?: boolean;
  maxFollowUps?: number;
  context?: Record<string, unknown>;
  placeholder?: string;
  submitLabel?: string;
  brandName?: string;
  theme?: {
    primaryColor?: string;
    mode?: 'dark' | 'light';
  };
  onComplete?: (result: { feedbackId: string; status: ConversationStatus; summary?: string | null }) => void;
  onClose?: () => void;
}
