import { FeedbackLabClient } from './client';

export * from './client';
export * from './types';
export * from './session';
export * from './conversationalWidget';

// Create singleton instance
const FeedbackLab = new FeedbackLabClient();

// Alias for Encatch developer API compatibility
export const Encatch = FeedbackLabClient;

// Support browser global window.FeedbackLab and window.Encatch
if (typeof window !== 'undefined') {
  (window as any).FeedbackLab = FeedbackLab;
  (window as any).Encatch = FeedbackLabClient;
}

export default FeedbackLab;
