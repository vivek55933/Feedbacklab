import type {
  FeedbackLabOptions,
  FormDto,
  SdkStatus,
  QuestionType,
} from '@feedbacklab/shared';

export type { FeedbackLabOptions, FormDto, SdkStatus, QuestionType };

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
