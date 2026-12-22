import type {
  FeedbackLabOptions,
  FormDto,
  SdkStatus,
  QuestionType,
  InspectedElementContext,
  FormContext,
} from '@feedbacklab/shared';

export type {
  FeedbackLabOptions,
  FormDto,
  SdkStatus,
  QuestionType,
  InspectedElementContext,
  FormContext,
};

export interface SubmitFeedbackPayload {
  formId: string;
  answers: {
    questionId: string;
    value: string | number | boolean | string[];
  }[];
  context?: FormContext;
}

export interface StartInspectionOptions {
  formSlug?: string;
  context?: FormContext;
}
