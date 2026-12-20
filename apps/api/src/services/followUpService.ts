import crypto from 'crypto';
import { prisma } from '../db';
import { getAiConfig } from '../config/aiConfig';
import { sanitizeUserText } from '../utils/aiResponseValidator';
import { ConversationalAiService, AiServiceError } from './conversationalAiService';
import { FeedbackSummaryService } from './feedbackSummaryService';
import { ErrorCodes, WebhookEvents } from '@feedbacklab/shared';
import { WebhookService } from './webhookService';

export interface SubmitInitialFeedbackParams {
  projectId: string;
  environmentId: string;
  campaignId: string;
  campaignTitle?: string;
  formId?: string;
  userId?: string; // external user id string
  anonymousId?: string;
  sessionId?: string;
  origin?: string;
  originalQuestion: string;
  originalResponse: string;
  conversationalFollowUp?: boolean;
  maxFollowUps?: number;
  context?: Record<string, unknown>;
  idempotencyKey?: string;
}

export interface SubmitFollowUpAnswerParams {
  feedbackId: string;
  projectId: string;
  environmentId: string;
  conversationToken: string;
  answer: string;
}

export interface SkipFollowUpParams {
  feedbackId: string;
  projectId: string;
  environmentId: string;
  conversationToken: string;
}

export function formatConversationDto(c: any) {
  let parsedContext: Record<string, unknown> = {};
  try {
    parsedContext = typeof c.context === 'string' ? JSON.parse(c.context) : c.context || {};
  } catch {}

  return {
    id: c.id,
    projectId: c.projectId,
    environmentId: c.environmentId,
    campaignId: c.campaignId,
    campaignTitle: c.campaignTitle,
    userId: c.externalUserId || c.user?.externalUserId || c.anonymousId || null,
    anonymousId: c.anonymousId,
    sessionId: c.sessionId,
    origin: c.origin,
    context: parsedContext,
    originalQuestion: c.originalQuestion,
    originalResponse: c.originalResponse,
    maxFollowUps: c.maxFollowUps,
    needsFollowUp: c.needsFollowUp,
    followUps: (c.followUps || []).map((f: any) => ({
      id: f.id,
      sequenceNumber: f.sequenceNumber,
      question: f.question,
      answer: f.answer,
      reason: f.reason,
      skipped: f.skipped,
      generatedAt: f.generatedAt instanceof Date ? f.generatedAt.toISOString() : f.generatedAt,
      answeredAt: f.answeredAt instanceof Date ? f.answeredAt.toISOString() : f.answeredAt,
    })),
    aiAnalysis: {
      reason: c.aiReason,
      category: c.aiCategory,
      sentiment: c.aiSentiment,
      actionability: c.aiActionability,
      confidence: c.aiConfidence,
      summary: c.aiSummary,
      provider: c.aiProvider,
      model: c.aiModel,
      error: c.aiError,
    },
    status: c.status,
    createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : c.createdAt,
    updatedAt: c.updatedAt instanceof Date ? c.updatedAt.toISOString() : c.updatedAt,
    completedAt: c.completedAt instanceof Date ? c.completedAt.toISOString() : c.completedAt,
  };
}

export class FollowUpService {
  /**
   * Step 1: Stores initial feedback, analyzes it with the configured LLM,
   * and returns either one relevant follow-up question or immediate completion.
   */
  public static async submitInitialFeedback(params: SubmitInitialFeedbackParams) {
    const config = getAiConfig();
    const cleanQuestion = sanitizeUserText(params.originalQuestion, 500);
    const cleanResponse = sanitizeUserText(params.originalResponse, config.maxInputLength);
    const cleanCampaignId = sanitizeUserText(params.campaignId, 120);
    const cleanCampaignTitle = params.campaignTitle ? sanitizeUserText(params.campaignTitle, 160) : null;

    // Duplicate submission protection via idempotencyKey
    if (params.idempotencyKey) {
      const existing = await prisma.feedbackConversation.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
        include: { followUps: { orderBy: { sequenceNumber: 'asc' } } },
      });
      if (existing && existing.projectId === params.projectId && existing.environmentId === params.environmentId) {
        const pendingFu = existing.followUps.find((f) => !f.skipped && !f.answer);
        return {
          duplicate: true,
          feedbackId: existing.id,
          conversationToken: existing.conversationToken,
          status: existing.status,
          needsFollowUp: existing.needsFollowUp && Boolean(pendingFu),
          followUpQuestion: pendingFu ? pendingFu.question : null,
          aiConfigured: config.configured,
          aiStatus: existing.aiError
            ? existing.aiError.startsWith(ErrorCodes.AI_NOT_CONFIGURED)
              ? 'not_configured'
              : 'unavailable'
            : 'analyzed',
          aiWarning: existing.aiError || null,
          aiAnalysis: formatConversationDto(existing).aiAnalysis,
          message:
            existing.status === 'awaiting_follow_up'
              ? 'Please share a bit more detail.'
              : 'Thank you! Your feedback has already been recorded.',
        };
      }
    }

    // Resolve internal userId & sessionId scoped strictly to this project/environment
    let internalUserId: string | null = null;
    if (params.userId) {
      const user = await prisma.user.findFirst({
        where: { projectId: params.projectId, environmentId: params.environmentId, externalUserId: params.userId },
      });
      if (user) internalUserId = user.id;
    } else if (params.anonymousId) {
      const user = await prisma.user.findFirst({
        where: { projectId: params.projectId, environmentId: params.environmentId, anonymousId: params.anonymousId },
      });
      if (user) internalUserId = user.id;
    }

    let validSessionId: string | null = null;
    let recentEvents: Array<{ eventName: string; properties: string }> = [];
    if (params.sessionId) {
      const session = await prisma.session.findFirst({
        where: { id: params.sessionId, projectId: params.projectId, environmentId: params.environmentId },
      });
      if (session) {
        validSessionId = session.id;
        recentEvents = await prisma.event.findMany({
          where: { sessionId: session.id, projectId: params.projectId },
          orderBy: { timestamp: 'desc' },
          take: 5,
          select: { eventName: true, properties: true },
        });
      }
    }

    // Merge supplied context with recent telemetry events (without overwriting caller fields)
    const enrichedContext: Record<string, unknown> = {
      ...(params.context || {}),
    };
    if (recentEvents.length > 0 && !enrichedContext.recentEvents) {
      enrichedContext.recentEvents = recentEvents.map((e) => {
        let props = {};
        try {
          props = JSON.parse(e.properties || '{}');
        } catch {}
        return { event: e.eventName, properties: props };
      });
    }

    // Respect configurable maxFollowUps cap
    const requestedMax =
      typeof params.maxFollowUps === 'number' ? Math.max(0, Math.min(params.maxFollowUps, 5)) : config.maxFollowUps;
    const effectiveMaxFollowUps =
      params.conversationalFollowUp === false ? 0 : Math.min(requestedMax, Math.max(config.maxFollowUps, requestedMax));

    const conversationToken = crypto.randomBytes(24).toString('hex');

    // Create initial conversation record
    const conversation = await prisma.feedbackConversation.create({
      data: {
        projectId: params.projectId,
        environmentId: params.environmentId,
        formId: params.formId || null,
        userId: internalUserId,
        externalUserId: params.userId ? sanitizeUserText(params.userId, 120) : null,
        anonymousId: params.anonymousId ? sanitizeUserText(params.anonymousId, 120) : null,
        sessionId: validSessionId,
        campaignId: cleanCampaignId,
        campaignTitle: cleanCampaignTitle,
        origin: params.origin || null,
        context: JSON.stringify(enrichedContext),
        conversationToken,
        idempotencyKey: params.idempotencyKey || null,
        originalQuestion: cleanQuestion,
        originalResponse: cleanResponse,
        maxFollowUps: effectiveMaxFollowUps,
        status: 'analyzing',
      },
    });

    // Track event in existing telemetry pipeline
    await prisma.event
      .create({
        data: {
          projectId: params.projectId,
          environmentId: params.environmentId,
          sessionId: validSessionId,
          userId: internalUserId,
          eventName: 'conversational_feedback_submitted',
          properties: JSON.stringify({
            feedbackId: conversation.id,
            campaignId: cleanCampaignId,
            conversationalFollowUp: params.conversationalFollowUp !== false,
          }),
          origin: params.origin || null,
        },
      })
      .catch(() => {});

    // If caller explicitly disabled conversational follow-up, complete immediately
    if (params.conversationalFollowUp === false || effectiveMaxFollowUps === 0) {
      const completed = await prisma.feedbackConversation.update({
        where: { id: conversation.id },
        data: {
          needsFollowUp: false,
          status: 'completed',
          completedAt: new Date(),
        },
        include: { followUps: true },
      });

      return {
        duplicate: false,
        feedbackId: completed.id,
        conversationToken,
        status: completed.status,
        needsFollowUp: false,
        followUpQuestion: null,
        aiConfigured: config.configured,
        aiStatus: 'disabled' as const,
        aiWarning: null,
        aiAnalysis: formatConversationDto(completed).aiAnalysis,
        message: 'Thank you! Your feedback has been recorded.',
      };
    }

    // Call real configured AI provider
    try {
      const { analysis, provider, model } = await ConversationalAiService.analyzeFeedback({
        campaignId: cleanCampaignId,
        campaignTitle: cleanCampaignTitle,
        originalQuestion: cleanQuestion,
        originalResponse: cleanResponse,
        context: enrichedContext,
        previousMessages: [
          { role: 'assistant', content: cleanQuestion },
          { role: 'user', content: cleanResponse },
        ],
        previousQuestions: [cleanQuestion],
        canAskFollowUp: effectiveMaxFollowUps > 0,
      });

      if (analysis.needsFollowUp && analysis.followUpQuestion) {
        await prisma.feedbackFollowUp.create({
          data: {
            conversationId: conversation.id,
            sequenceNumber: 1,
            question: analysis.followUpQuestion,
            reason: analysis.reason,
          },
        });

        const updated = await prisma.feedbackConversation.update({
          where: { id: conversation.id },
          data: {
            needsFollowUp: true,
            aiReason: analysis.reason,
            aiCategory: analysis.category,
            aiSentiment: analysis.sentiment,
            aiActionability: analysis.actionability,
            aiConfidence: analysis.confidence,
            aiProvider: provider,
            aiModel: model,
            status: 'awaiting_follow_up',
          },
          include: { followUps: { orderBy: { sequenceNumber: 'asc' } } },
        });

        await prisma.event
          .create({
            data: {
              projectId: params.projectId,
              environmentId: params.environmentId,
              sessionId: validSessionId,
              userId: internalUserId,
              eventName: 'conversational_followup_generated',
              properties: JSON.stringify({
                feedbackId: conversation.id,
                campaignId: cleanCampaignId,
                category: analysis.category,
                sentiment: analysis.sentiment,
              }),
              origin: params.origin || null,
            },
          })
          .catch(() => {});

        return {
          duplicate: false,
          feedbackId: updated.id,
          conversationToken,
          status: updated.status,
          needsFollowUp: true,
          followUpQuestion: analysis.followUpQuestion,
          aiConfigured: true,
          aiStatus: 'analyzed' as const,
          aiWarning: null,
          aiAnalysis: formatConversationDto(updated).aiAnalysis,
          message: 'Could you share a little more detail?',
        };
      }

      // Feedback is already specific & actionable (or positive) — complete immediately
      const updated = await prisma.feedbackConversation.update({
        where: { id: conversation.id },
        data: {
          needsFollowUp: false,
          aiReason: analysis.reason,
          aiCategory: analysis.category,
          aiSentiment: analysis.sentiment,
          aiActionability: analysis.actionability,
          aiConfidence: analysis.confidence,
          aiSummary: analysis.summary || cleanResponse,
          aiProvider: provider,
          aiModel: model,
          status: 'completed',
          completedAt: new Date(),
        },
        include: { followUps: { orderBy: { sequenceNumber: 'asc' } } },
      });

      await prisma.event
        .create({
          data: {
            projectId: params.projectId,
            environmentId: params.environmentId,
            sessionId: validSessionId,
            userId: internalUserId,
            eventName: 'conversational_feedback_completed',
            properties: JSON.stringify({
              feedbackId: conversation.id,
              campaignId: cleanCampaignId,
              category: analysis.category,
              sentiment: analysis.sentiment,
              followUpSkippedByAi: true,
            }),
            origin: params.origin || null,
          },
        })
        .catch(() => {});

      WebhookService.dispatch(
        params.projectId,
        params.environmentId,
        WebhookEvents.CONVERSATION_COMPLETED,
        {
          feedbackId: updated.id,
          campaignId: updated.campaignId,
          userId: updated.externalUserId || updated.anonymousId || 'anonymous',
          originalQuestion: updated.originalQuestion,
          originalResponse: updated.originalResponse,
          followUps: [],
          aiAnalysis: formatConversationDto(updated).aiAnalysis,
          completedAt: updated.completedAt,
        }
      ).catch(() => {});

      return {
        duplicate: false,
        feedbackId: updated.id,
        conversationToken,
        status: updated.status,
        needsFollowUp: false,
        followUpQuestion: null,
        aiConfigured: true,
        aiStatus: 'analyzed' as const,
        aiWarning: null,
        aiAnalysis: formatConversationDto(updated).aiAnalysis,
        message: 'Thank you! Your feedback has been recorded.',
      };
    } catch (err: any) {
      // Graceful fallback: ALWAYS preserve original feedback and never fake AI output
      const isNotConfigured = err instanceof AiServiceError && err.code === ErrorCodes.AI_NOT_CONFIGURED;
      const errorCode = err instanceof AiServiceError ? err.code : ErrorCodes.AI_GENERATION_FAILED;
      const warning =
        err?.message || 'AI follow-up analysis is currently unavailable. Your feedback has been saved.';

      const failed = await prisma.feedbackConversation.update({
        where: { id: conversation.id },
        data: {
          needsFollowUp: false,
          aiError: `${errorCode}: ${warning}`.slice(0, 500),
          status: 'failed',
          completedAt: new Date(),
        },
        include: { followUps: true },
      });

      return {
        duplicate: false,
        feedbackId: failed.id,
        conversationToken,
        status: failed.status,
        needsFollowUp: false,
        followUpQuestion: null,
        aiConfigured: !isNotConfigured,
        aiStatus: isNotConfigured ? ('not_configured' as const) : ('unavailable' as const),
        aiWarning: warning,
        aiAnalysis: formatConversationDto(failed).aiAnalysis,
        message: 'Thank you! Your feedback has been recorded.',
      };
    }
  }

  /**
   * Step 2: Saves follow-up answer, validates ownership & state, and triggers final AI summary.
   */
  public static async submitFollowUpAnswer(params: SubmitFollowUpAnswerParams) {
    const conversation = await prisma.feedbackConversation.findUnique({
      where: { id: params.feedbackId },
      include: { followUps: { orderBy: { sequenceNumber: 'asc' } } },
    });

    if (!conversation) {
      throw new AiServiceError(ErrorCodes.CONVERSATION_NOT_FOUND, 'Feedback conversation not found.', 404);
    }

    // Strict project/environment & conversation token ownership validation
    if (
      conversation.projectId !== params.projectId ||
      conversation.environmentId !== params.environmentId ||
      !this.tokensMatch(conversation.conversationToken, params.conversationToken)
    ) {
      throw new AiServiceError(
        ErrorCodes.FORBIDDEN,
        'You do not have permission to update this feedback conversation.',
        403
      );
    }

    if (conversation.status !== 'awaiting_follow_up') {
      throw new AiServiceError(
        ErrorCodes.CONVERSATION_INVALID_STATE,
        `Conversation cannot accept a follow-up answer while in status "${conversation.status}".`,
        409
      );
    }

    const pendingFollowUp = [...conversation.followUps].reverse().find((f) => !f.skipped && !f.answer);
    if (!pendingFollowUp) {
      throw new AiServiceError(
        ErrorCodes.CONVERSATION_INVALID_STATE,
        'No pending follow-up question found for this conversation.',
        409
      );
    }

    const config = getAiConfig();
    const cleanAnswer = sanitizeUserText(params.answer, config.maxInputLength);
    if (!cleanAnswer) {
      throw new AiServiceError(ErrorCodes.INVALID_REQUEST, 'Follow-up answer cannot be empty.', 400);
    }

    await prisma.feedbackFollowUp.update({
      where: { id: pendingFollowUp.id },
      data: {
        answer: cleanAnswer,
        answeredAt: new Date(),
      },
    });

    await prisma.event
      .create({
        data: {
          projectId: conversation.projectId,
          environmentId: conversation.environmentId,
          sessionId: conversation.sessionId || null,
          userId: conversation.userId || null,
          eventName: 'conversational_followup_answered',
          properties: JSON.stringify({
            feedbackId: conversation.id,
            campaignId: conversation.campaignId,
            followUpId: pendingFollowUp.id,
          }),
          origin: conversation.origin || null,
        },
      })
      .catch(() => {});

    // Combine original + follow-up answer and generate final AI summary
    const finalized = await FeedbackSummaryService.finalizeConversation(conversation.id);
    return {
      feedbackId: finalized.conversation.id,
      status: finalized.conversation.status,
      needsFollowUp: false,
      followUpQuestion: null,
      aiConfigured: finalized.aiConfigured,
      aiStatus: finalized.aiStatus,
      aiWarning: finalized.aiWarning,
      aiAnalysis: formatConversationDto(finalized.conversation).aiAnalysis,
      message: 'Thank you! Your detailed feedback has been recorded.',
    };
  }

  /**
   * Step 3 (Optional): Allows user to skip follow-up question while preserving original feedback.
   */
  public static async skipFollowUp(params: SkipFollowUpParams) {
    const conversation = await prisma.feedbackConversation.findUnique({
      where: { id: params.feedbackId },
      include: { followUps: { orderBy: { sequenceNumber: 'asc' } } },
    });

    if (!conversation) {
      throw new AiServiceError(ErrorCodes.CONVERSATION_NOT_FOUND, 'Feedback conversation not found.', 404);
    }

    if (
      conversation.projectId !== params.projectId ||
      conversation.environmentId !== params.environmentId ||
      !this.tokensMatch(conversation.conversationToken, params.conversationToken)
    ) {
      throw new AiServiceError(
        ErrorCodes.FORBIDDEN,
        'You do not have permission to modify this feedback conversation.',
        403
      );
    }

    if (conversation.status === 'skipped') {
      return {
        feedbackId: conversation.id,
        status: 'skipped',
        message: 'Thank you! Your original feedback has been saved.',
      };
    }

    if (conversation.status !== 'awaiting_follow_up') {
      throw new AiServiceError(
        ErrorCodes.CONVERSATION_INVALID_STATE,
        `Conversation cannot be skipped while in status "${conversation.status}".`,
        409
      );
    }

    const pendingFollowUp = [...conversation.followUps].reverse().find((f) => !f.skipped && !f.answer);
    if (pendingFollowUp) {
      await prisma.feedbackFollowUp.update({
        where: { id: pendingFollowUp.id },
        data: { skipped: true },
      });
    }

    const updated = await prisma.feedbackConversation.update({
      where: { id: conversation.id },
      data: {
        status: 'skipped',
        completedAt: new Date(),
      },
      include: { followUps: { orderBy: { sequenceNumber: 'asc' } } },
    });

    await prisma.event
      .create({
        data: {
          projectId: conversation.projectId,
          environmentId: conversation.environmentId,
          sessionId: conversation.sessionId || null,
          userId: conversation.userId || null,
          eventName: 'conversational_feedback_skipped',
          properties: JSON.stringify({
            feedbackId: conversation.id,
            campaignId: conversation.campaignId,
          }),
          origin: conversation.origin || null,
        },
      })
      .catch(() => {});

    WebhookService.dispatch(
      conversation.projectId,
      conversation.environmentId,
      WebhookEvents.CONVERSATION_SKIPPED,
      {
        feedbackId: updated.id,
        campaignId: updated.campaignId,
        userId: updated.externalUserId || updated.anonymousId || 'anonymous',
        originalQuestion: updated.originalQuestion,
        originalResponse: updated.originalResponse,
      }
    ).catch(() => {});

    return {
      feedbackId: updated.id,
      status: updated.status,
      aiAnalysis: formatConversationDto(updated).aiAnalysis,
      message: 'Thank you! Your original feedback has been saved.',
    };
  }

  /**
   * Constant-time token comparison to avoid timing attacks.
   */
  public static tokensMatch(stored: string, provided: string): boolean {
    if (!stored || !provided) return false;
    const a = Buffer.from(stored, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
}
