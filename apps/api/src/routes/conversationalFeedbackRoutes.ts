import { Router } from 'express';
import { ConversationalFeedbackController } from '../controllers/conversationalFeedbackController';
import {
  authenticateSdkForConversation,
  authenticateProjectAdmin,
  authenticateConversationRead,
} from '../middleware/conversationalAuth';
import { rateLimiter } from '../middleware/rateLimit';

const router = Router();

// Diagnostic endpoint (non-sensitive provider configuration status)
router.get('/status', rateLimiter, ConversationalFeedbackController.getAiStatus);

// Admin Analytics & Conversation History (protected by project secret key sk_...)
router.get('/analytics', rateLimiter, authenticateProjectAdmin, ConversationalFeedbackController.getAnalytics);
router.get('/conversations', rateLimiter, authenticateProjectAdmin, ConversationalFeedbackController.listConversations);

// SDK Public Conversational Flow (protected by publishable key pk_... + origin check)
router.post('/submit', rateLimiter, authenticateSdkForConversation, ConversationalFeedbackController.submitInitialFeedback);
router.post('/:feedbackId/answer', rateLimiter, authenticateSdkForConversation, ConversationalFeedbackController.submitFollowUpAnswer);
router.post('/:feedbackId/skip', rateLimiter, authenticateSdkForConversation, ConversationalFeedbackController.skipFollowUp);

// Conversation Details (protected by project secret key OR publishable key + conversationToken)
router.get('/:feedbackId', rateLimiter, authenticateConversationRead, ConversationalFeedbackController.getConversationDetails);

export default router;
