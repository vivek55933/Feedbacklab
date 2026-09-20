import { FeedbackLabClient } from './client';

export * from './client';
export * from './types';
export * from './session';

// Create singleton instance
const FeedbackLab = new FeedbackLabClient();

// Support browser global window.FeedbackLab
if (typeof window !== 'undefined') {
  (window as any).FeedbackLab = FeedbackLab;
}

export default FeedbackLab;
