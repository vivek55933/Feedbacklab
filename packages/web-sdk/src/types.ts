export type QuestionType =
  | 'rating'
  | 'nps'
  | 'single_choice'
  | 'multiple_choice'
  | 'yes_no'
  | 'short_text'
  | 'long_text'
  | 'dropdown';

export interface FormQuestionDto {
  id: string;
  formId: string;
  type: QuestionType;
  title: string;
  description?: string | null;
  isRequired: boolean;
  orderIndex: number;
  options?: string[];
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
  autoCloseDelay?: number;
  aiFollowUpEnabled?: boolean;
  aiMaxFollowUps?: number;
  aiFollowUpBehavior?: 'smart' | 'low_score_and_vague' | 'always_when_vague' | 'include_positive';
  aiLanguage?: string;
  aiObjective?: string;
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

export interface SdkValidateResponse {
  valid: boolean;
  projectId: string;
  projectName: string;
  environmentId: string;
  environment: string;
  allowedOrigin: boolean;
}

export interface SdkSessionResponse {
  sessionId: string;
  projectId: string;
  environmentId: string;
  anonymousId: string;
  userId?: string | null;
  createdAt: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown> | unknown[];
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface FormContext {
  [key: string]: unknown;
}

export interface SubmitFeedbackPayload {
  formId: string;
  answers: {
    questionId: string;
    value: string | number | boolean | string[];
  }[];
  context?: FormContext;
}

// Conversational Follow-Up Types
export type ConversationStatus =
  | 'analyzing'
  | 'awaiting_follow_up'
  | 'completed'
  | 'skipped'
  | 'failed';

export interface FeedbackLabConstructorConfig {
  projectId?: string;
  apiKey?: string;
  publishableKey?: string;
  apiHost?: string;
  debug?: boolean;
  autoStartSession?: boolean;
  brandName?: string;
}

export interface ConversationalFeedbackOptions {
  campaignId: string;
  question?: string;
  title?: string;
  subtitle?: string;
  conversationalFollowUp?: boolean;
  maxFollowUps?: number;
  context?: FormContext;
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

export interface ConversationalAiAnalysis {
  reason: string | null;
  category: string | null;
  sentiment: string | null;
  actionability: string | null;
  confidence: number | null;
  summary: string | null;
  provider?: string | null;
  model?: string | null;
  error?: string | null;
}

export interface ConversationalSubmitData {
  feedbackId: string;
  conversationToken: string;
  status: ConversationStatus;
  needsFollowUp: boolean;
  followUpQuestion: string | null;
  aiConfigured: boolean;
  aiStatus: 'analyzed' | 'not_configured' | 'unavailable' | 'disabled';
  aiWarning?: string | null;
  aiAnalysis: ConversationalAiAnalysis;
  message: string;
}

export interface ConversationalAnswerData {
  feedbackId: string;
  status: ConversationStatus;
  needsFollowUp: boolean;
  followUpQuestion: string | null;
  aiConfigured: boolean;
  aiStatus: 'analyzed' | 'not_configured' | 'unavailable';
  aiWarning?: string | null;
  aiAnalysis: ConversationalAiAnalysis;
  message: string;
}

export interface ConversationalSkipData {
  feedbackId: string;
  status: ConversationStatus;
  aiAnalysis?: ConversationalAiAnalysis;
  message: string;
}

