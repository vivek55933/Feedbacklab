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

export interface FormSettings {
  allowMultipleResponses?: boolean;
  showBranding?: boolean;
  thankYouTitle?: string;
  thankYouMessage?: string;
  autoCloseDelay?: number; // ms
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
}

// Webhook Events
export const WebhookEvents = {
  FEEDBACK_SUBMITTED: 'feedback.submitted',
  FEEDBACK_CREATED: 'feedback.created',
  EVENT_RECEIVED: 'event.received',
  FORM_UPDATED: 'form.updated',
  SESSION_STARTED: 'session.started',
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

// Visual Inspection Types (Innovation 3)
export interface InspectedElementContext {
  tagName: string;
  componentId?: string | null;
  className?: string | null;
  selector: string;
  innerText?: string | null;
  rect: {
    top: number;
    left: number;
    width: number;
    height: number;
  };
  clientRect?: {
    top: number;
    left: number;
    width: number;
    height: number;
  };
  scroll?: {
    x: number;
    y: number;
  };
  pageUrl?: string;
  viewport?: {
    width: number;
    height: number;
  };
  recentInteractions?: string[];
  imageUrl?: string | null;
  imageAlt?: string | null;
  naturalDimensions?: {
    width: number;
    height: number;
  } | null;
  attributes?: Record<string, string>;
  outerHtml?: string | null;
  thumbnailUrl?: string | null;
}

// Predictive Frustration Detection Types (Innovation 2)
export type FrustrationLevel = 'low' | 'medium' | 'high' | 'critical';

export interface FrustrationSignal {
  type: 'rage_click' | 'dead_click' | 'rapid_retry' | 'unhandled_error' | 'stuck_interaction';
  description: string;
  timestamp: string;
  weight: number;
  target?: string | null;
}

export interface FrustrationContext {
  score: number; // 0 to 100
  level: FrustrationLevel;
  thresholdCrossed: boolean;
  signals: FrustrationSignal[];
  recentTriggers: string[];
  detectedAt?: string;
  suggestedAction?: string;
}

export interface FormContext {
  feature?: string;
  currentPage?: string;
  inspectedElement?: InspectedElementContext;
  frustration?: FrustrationContext;
  [key: string]: unknown;
}

// SDK Client Options
export interface FeedbackLabOptions {
  apiHost?: string;
  debug?: boolean;
  autoStartSession?: boolean;
  theme?: FormTheme;
  enableVisualInspector?: boolean; // Default true (Ctrl+I and shake to inspect)
  inspectorFormSlug?: string;      // Default 'website-feedback' or 'bug-report'
  enableFrustrationDetection?: boolean; // Default true (Innovation 2)
  frustrationThreshold?: number;        // Score threshold (0-100, default 65)
  frustrationFormSlug?: string;         // Default 'bug-report'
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
}
