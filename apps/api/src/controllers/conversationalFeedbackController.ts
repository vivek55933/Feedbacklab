import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { getPublicAiStatus } from '../config/aiConfig';
import { FollowUpService, formatConversationDto } from '../services/followUpService';
import { FeedbackSummaryService } from '../services/feedbackSummaryService';
import { AiServiceError } from '../services/conversationalAiService';
import { ErrorCodes } from '@feedbacklab/shared';

const SubmitFeedbackSchema = z.object({
  campaignId: z.string().trim().min(1, 'campaignId is required').max(120),
  campaignTitle: z.string().trim().max(160).optional(),
  formId: z.string().trim().max(120).optional(),
  question: z.string().trim().min(1, 'question is required').max(500),
  response: z.string().trim().min(1, 'response is required').max(2000),
  userId: z.string().trim().max(120).optional(),
  anonymousId: z.string().trim().max(120).optional(),
  sessionId: z.string().trim().max(120).optional(),
  conversationalFollowUp: z.boolean().optional(),
  maxFollowUps: z.number().int().min(0).max(5).optional(),
  context: z.record(z.unknown()).optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

const SubmitAnswerSchema = z.object({
  conversationToken: z.string().trim().min(1, 'conversationToken is required').max(128),
  answer: z.string().trim().min(1, 'answer is required').max(2000),
});

const SkipFollowUpSchema = z.object({
  conversationToken: z.string().trim().min(1, 'conversationToken is required').max(128),
});

export class ConversationalFeedbackController {
  /**
   * GET /api/conversational-feedback/status
   * Public non-sensitive AI configuration status (never exposes API keys).
   */
  public static async getAiStatus(_req: Request, res: Response): Promise<void> {
    res.json({
      success: true,
      data: getPublicAiStatus(),
    });
  }

  /**
   * POST /api/conversational-feedback/submit
   */
  public static async submitInitialFeedback(req: Request, res: Response): Promise<void> {
    const sdkContext = req.sdkContext;
    if (!sdkContext) {
      res.status(401).json({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'SDK authentication required.' },
      });
      return;
    }

    const parsed = SubmitFeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: ErrorCodes.INVALID_REQUEST,
          message: 'Invalid feedback submission payload.',
          details: parsed.error.flatten().fieldErrors,
        },
      });
      return;
    }

    const origin =
      (typeof req.headers['x-feedbacklab-origin'] === 'string' && req.headers['x-feedbacklab-origin']) ||
      (typeof req.headers['origin'] === 'string' && req.headers['origin']) ||
      (typeof req.body?.origin === 'string' && req.body.origin) ||
      undefined;

    try {
      const result = await FollowUpService.submitInitialFeedback({
        projectId: sdkContext.projectId,
        environmentId: sdkContext.environmentId,
        campaignId: parsed.data.campaignId,
        campaignTitle: parsed.data.campaignTitle,
        formId: parsed.data.formId,
        userId: parsed.data.userId,
        anonymousId: parsed.data.anonymousId,
        sessionId: parsed.data.sessionId,
        origin,
        originalQuestion: parsed.data.question,
        originalResponse: parsed.data.response,
        conversationalFollowUp: parsed.data.conversationalFollowUp,
        maxFollowUps: parsed.data.maxFollowUps,
        context: parsed.data.context,
        idempotencyKey: parsed.data.idempotencyKey,
      });

      res.status(result.duplicate ? 200 : 201).json({
        success: true,
        data: result,
      });
    } catch (err: any) {
      const status = err instanceof AiServiceError ? err.statusCode : 500;
      res.status(status).json({
        success: false,
        error: {
          code: err?.code || ErrorCodes.INTERNAL_ERROR,
          message: err?.message || 'Failed to process feedback submission.',
        },
      });
    }
  }

  /**
   * POST /api/conversational-feedback/:feedbackId/answer
   */
  public static async submitFollowUpAnswer(req: Request, res: Response): Promise<void> {
    const sdkContext = req.sdkContext;
    if (!sdkContext) {
      res.status(401).json({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'SDK authentication required.' },
      });
      return;
    }

    const parsed = SubmitAnswerSchema.safeParse({
      conversationToken: req.body?.conversationToken || req.headers['x-conversation-token'],
      answer: req.body?.answer,
    });

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: ErrorCodes.INVALID_REQUEST,
          message: 'Invalid follow-up answer payload.',
          details: parsed.error.flatten().fieldErrors,
        },
      });
      return;
    }

    try {
      const result = await FollowUpService.submitFollowUpAnswer({
        feedbackId: String(req.params.feedbackId),
        projectId: sdkContext.projectId,
        environmentId: sdkContext.environmentId,
        conversationToken: parsed.data.conversationToken,
        answer: parsed.data.answer,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err: any) {
      const status = err instanceof AiServiceError ? err.statusCode : 500;
      res.status(status).json({
        success: false,
        error: {
          code: err?.code || ErrorCodes.INTERNAL_ERROR,
          message: err?.message || 'Failed to submit follow-up answer.',
        },
      });
    }
  }

  /**
   * POST /api/conversational-feedback/:feedbackId/skip
   */
  public static async skipFollowUp(req: Request, res: Response): Promise<void> {
    const sdkContext = req.sdkContext;
    if (!sdkContext) {
      res.status(401).json({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'SDK authentication required.' },
      });
      return;
    }

    const parsed = SkipFollowUpSchema.safeParse({
      conversationToken: req.body?.conversationToken || req.headers['x-conversation-token'],
    });

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: ErrorCodes.INVALID_REQUEST,
          message: 'conversationToken is required to skip a follow-up.',
          details: parsed.error.flatten().fieldErrors,
        },
      });
      return;
    }

    try {
      const result = await FollowUpService.skipFollowUp({
        feedbackId: String(req.params.feedbackId),
        projectId: sdkContext.projectId,
        environmentId: sdkContext.environmentId,
        conversationToken: parsed.data.conversationToken,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err: any) {
      const status = err instanceof AiServiceError ? err.statusCode : 500;
      res.status(status).json({
        success: false,
        error: {
          code: err?.code || ErrorCodes.INTERNAL_ERROR,
          message: err?.message || 'Failed to skip follow-up.',
        },
      });
    }
  }

  /**
   * GET /api/conversational-feedback/analytics
   * Protected by project secret key (sk_...).
   */
  public static async getAnalytics(req: Request, res: Response): Promise<void> {
    const adminAuth = req.adminAuth;
    if (!adminAuth) {
      res.status(401).json({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'Admin authentication required.' },
      });
      return;
    }

    const environmentId =
      typeof req.query.environmentId === 'string' && req.query.environmentId.trim()
        ? req.query.environmentId.trim()
        : undefined;
    const campaignId =
      typeof req.query.campaignId === 'string' && req.query.campaignId.trim()
        ? req.query.campaignId.trim()
        : undefined;

    const status = getPublicAiStatus();
    const analytics = await FeedbackSummaryService.getAnalytics({
      projectId: adminAuth.projectId,
      environmentId,
      campaignId,
      aiProviderStatus: {
        configured: status.configured,
        provider: status.provider,
        model: status.model,
      },
    });

    res.json({
      success: true,
      data: analytics,
    });
  }

  /**
   * GET /api/conversational-feedback/conversations
   * Paginated, searchable, filterable, sortable conversation history.
   * Protected by project secret key (sk_...).
   */
  public static async listConversations(req: Request, res: Response): Promise<void> {
    const adminAuth = req.adminAuth;
    if (!adminAuth) {
      res.status(401).json({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'Admin authentication required.' },
      });
      return;
    }

    const environmentId = typeof req.query.environmentId === 'string' ? req.query.environmentId.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const sentiment = typeof req.query.sentiment === 'string' ? req.query.sentiment.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const campaignId = typeof req.query.campaignId === 'string' ? req.query.campaignId.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy.trim() : 'createdAt';
    const sortOrder = req.query.sortOrder === 'asc' ? 'asc' : 'desc';
    const page = Math.max(parseInt(String(req.query.page || '1'), 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(String(req.query.pageSize || '10'), 10) || 10, 1), 100);

    const where: any = { projectId: adminAuth.projectId };
    if (environmentId) where.environmentId = environmentId;
    if (status && status !== 'all') where.status = status;
    if (sentiment && sentiment !== 'all') where.aiSentiment = sentiment;
    if (category && category !== 'all') where.aiCategory = category;
    if (campaignId && campaignId !== 'all') where.campaignId = campaignId;

    if (search) {
      where.OR = [
        { externalUserId: { contains: search } },
        { anonymousId: { contains: search } },
        { campaignId: { contains: search } },
        { originalQuestion: { contains: search } },
        { originalResponse: { contains: search } },
        { aiSummary: { contains: search } },
        { aiCategory: { contains: search } },
      ];
    }

    let orderBy: any = { createdAt: sortOrder };
    if (sortBy === 'confidence') orderBy = { aiConfidence: sortOrder };
    else if (sortBy === 'status') orderBy = { status: sortOrder };
    else if (sortBy === 'sentiment') orderBy = { aiSentiment: sortOrder };
    else if (sortBy === 'category') orderBy = { aiCategory: sortOrder };

    const [total, items] = await Promise.all([
      prisma.feedbackConversation.count({ where }),
      prisma.feedbackConversation.findMany({
        where,
        include: {
          followUps: { orderBy: { sequenceNumber: 'asc' } },
          user: { select: { externalUserId: true, anonymousId: true } },
        },
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    res.json({
      success: true,
      data: {
        items: items.map(formatConversationDto),
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.max(Math.ceil(total / pageSize), 1),
        },
      },
    });
  }

  /**
   * GET /api/conversational-feedback/:feedbackId
   * Protected by either project secret key (sk_...) OR publishable key + matching conversationToken.
   */
  public static async getConversationDetails(req: Request, res: Response): Promise<void> {
    const feedbackId = String(req.params.feedbackId);
    const conversation = await prisma.feedbackConversation.findUnique({
      where: { id: feedbackId },
      include: {
        followUps: { orderBy: { sequenceNumber: 'asc' } },
        user: { select: { externalUserId: true, anonymousId: true } },
      },
    });

    if (!conversation) {
      res.status(404).json({
        success: false,
        error: { code: ErrorCodes.CONVERSATION_NOT_FOUND, message: 'Feedback conversation not found.' },
      });
      return;
    }

    // Admin secret key check (strictly scoped to project)
    if (req.adminAuth) {
      if (conversation.projectId !== req.adminAuth.projectId) {
        res.status(403).json({
          success: false,
          error: {
            code: ErrorCodes.FORBIDDEN,
            message: 'Access denied: conversation belongs to a different project.',
          },
        });
        return;
      }

      res.json({
        success: true,
        data: formatConversationDto(conversation),
      });
      return;
    }

    // Public SDK caller check: must match project, environment, AND conversationToken
    if (req.sdkContext) {
      const providedToken =
        (typeof req.query.conversationToken === 'string' && req.query.conversationToken.trim()) ||
        (typeof req.headers['x-conversation-token'] === 'string' && req.headers['x-conversation-token'].trim()) ||
        '';

      if (
        conversation.projectId !== req.sdkContext.projectId ||
        conversation.environmentId !== req.sdkContext.environmentId ||
        !FollowUpService.tokensMatch(conversation.conversationToken, providedToken)
      ) {
        res.status(403).json({
          success: false,
          error: {
            code: ErrorCodes.FORBIDDEN,
            message: 'Access denied: invalid conversation ownership token or project scope.',
          },
        });
        return;
      }

      res.json({
        success: true,
        data: formatConversationDto(conversation),
      });
      return;
    }

    res.status(401).json({
      success: false,
      error: { code: ErrorCodes.UNAUTHORIZED, message: 'Authentication required.' },
    });
  }
}
