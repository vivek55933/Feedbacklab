import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { validateSdkKeyAndOrigin } from '../middleware/auth';
import { rateLimiter } from '../middleware/rateLimit';
import { WebhookService } from '../services/webhookService';
import { AnalyticsService } from '../services/analyticsService';
import { AiAnalysisService } from '../services/aiAnalysisService';
<<<<<<< HEAD
import { AiFollowUpEngine, StructuredAnswerContext, publicFollowUpPayload } from '../services/aiFollowUpEngine';
import { AiServiceError } from '../services/conversationalAiService';
=======
import { ingestionDiagnostics } from '../services/ingestionDiagnostics';
>>>>>>> 99f1bd1 (silent user intelligence)
import { ErrorCodes, WebhookEvents } from '@feedbacklab/shared';

const router = Router();

/**
 * POST /api/v1/responses
 * Submits feedback response from either in-app SDK or Public Form Link
 */
router.post('/responses', rateLimiter, async (req: Request, res: Response) => {
  const {
    publishableKey,
    shareId,
    formId,
    sessionId,
    anonymousId,
    userId: externalUserId,
    source = 'sdk',
    origin: bodyOrigin,
    context = {},
    answers = [],
  } = req.body;

  const origin =
    (req.headers['x-feedbacklab-origin'] as string) ||
    (req.headers['origin'] as string) ||
    bodyOrigin ||
    'http://localhost';

  let resolvedForm: any = null;
  let projectId: string = '';
  let environmentId: string = '';

  if (source === 'public_link') {
    // Look up form by shareId or formId without requiring SDK publishable key
    resolvedForm = await prisma.form.findFirst({
      where: {
        OR: [{ shareId: shareId || formId }, { id: formId || shareId }],
      },
      include: { questions: true },
    });

    if (!resolvedForm) {
      res.status(404).json({
        success: false,
        error: { code: ErrorCodes.FORM_NOT_FOUND, message: 'Public form link is invalid' },
      });
      return;
    }

    projectId = resolvedForm.projectId;
    environmentId = resolvedForm.environmentId;
  } else {
    // SDK submission: validate key and origin
    const authResult = await validateSdkKeyAndOrigin(publishableKey, origin);
    if (!authResult.valid || !authResult.context) {
      res.status(authResult.error?.code === ErrorCodes.SDK_ORIGIN_NOT_ALLOWED ? 403 : 401).json({
        success: false,
        error: authResult.error,
      });
      return;
    }

    projectId = authResult.context.projectId;
    environmentId = authResult.context.environmentId;

    resolvedForm = await prisma.form.findFirst({
      where: {
        projectId,
        environmentId,
        OR: [{ id: formId }, { slug: formId }],
      },
      include: { questions: true },
    });

    if (!resolvedForm) {
      res.status(404).json({
        success: false,
        error: { code: ErrorCodes.FORM_NOT_FOUND, message: 'Form not found for this environment' },
      });
      return;
    }
  }

  // Resolve user (externalUserId -> anonymousId -> create user if anonymousId provided)
  let internalUserId: string | null = null;
  let userRecord = null;
  if (externalUserId) {
    userRecord = await prisma.user.findFirst({
      where: { projectId, environmentId, externalUserId },
    });
  }
  if (!userRecord && anonymousId) {
    userRecord = await prisma.user.findUnique({
      where: {
        projectId_environmentId_anonymousId: {
          projectId,
          environmentId,
          anonymousId,
        },
      },
    });
  }
  if (!userRecord && anonymousId) {
    userRecord = await prisma.user.create({
      data: {
        projectId,
        environmentId,
        anonymousId,
        externalUserId: externalUserId || null,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
  }
  if (userRecord) {
    internalUserId = userRecord.id;
  }

  // Link session to user if needed
  let validSessionId: string | null = null;
  if (sessionId && typeof sessionId === 'string') {
    const sess = await prisma.session.findUnique({ where: { id: sessionId } });
    if (sess && sess.projectId === projectId && sess.environmentId === environmentId) {
      validSessionId = sess.id;
      await prisma.session
        .update({
          where: { id: sess.id },
          data: {
            lastActivityAt: new Date(),
            userId: sess.userId || internalUserId,
          },
        })
        .catch(() => {});
    }
  }

  // Calculate sentiment / average rating score if rating/NPS questions exist
  let calculatedScore: number | null = null;
  let calculatedSentiment: string | null = null;

  const scoreValues: number[] = [];
  for (const a of answers) {
    const q = resolvedForm.questions.find((question: any) => question.id === a.questionId);
    if (q) {
      if (q.type === 'rating' && typeof a.value === 'number') {
        scoreValues.push((a.value / (q.settings?.max || 5)) * 100);
      } else if (q.type === 'nps' && typeof a.value === 'number') {
        scoreValues.push((a.value / 10) * 100);
      }
    }
  }

  if (scoreValues.length > 0) {
    calculatedScore = Math.round(scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length);
    if (calculatedScore >= 75) calculatedSentiment = 'positive';
    else if (calculatedScore >= 45) calculatedSentiment = 'neutral';
    else calculatedSentiment = 'negative';
  }

  // Create Response Record
  const responseRecord = await prisma.response.create({
    data: {
      formId: resolvedForm.id,
      projectId,
      environmentId,
      sessionId: validSessionId,
      userId: internalUserId,
      source,
      origin,
      context: typeof context === 'object' ? JSON.stringify(context) : '{}',
      sentiment: calculatedSentiment,
      score: calculatedScore,
      reviewStatus: 'unreviewed',
      isComplete: true,
      submittedAt: new Date(),
    },
  });

  // Create Response Answers
  const structuredAnswers: StructuredAnswerContext[] = [];
  for (const a of answers) {
    let textVal: string | null = null;
    let numVal: number | null = null;

    if (typeof a.value === 'number') {
      numVal = a.value;
      textVal = String(a.value);
    } else if (typeof a.value === 'string') {
      textVal = a.value;
    } else if (typeof a.value === 'boolean') {
      textVal = a.value ? 'true' : 'false';
    } else if (Array.isArray(a.value)) {
      textVal = a.value.join(', ');
    }

    await prisma.responseAnswer.create({
      data: {
        responseId: responseRecord.id,
        questionId: a.questionId,
        value: typeof a.value === 'object' ? JSON.stringify(a.value) : String(a.value),
        textValue: textVal,
        numericValue: numVal,
      },
    });

    const q = resolvedForm.questions.find((question: any) => question.id === a.questionId);
    let opts: string[] = [];
    try {
      opts = typeof q?.options === 'string' ? JSON.parse(q.options) : q?.options || [];
    } catch {}
    structuredAnswers.push({
      questionId: a.questionId,
      questionType: q?.type || 'text',
      questionTitle: q?.title || 'Question',
      options: opts,
      value: a.value,
      numericValue: numVal,
    });
  }

  // Track feedback_submitted event
  ingestionDiagnostics.recordReceived(projectId, environmentId);
  await prisma.event.create({
    data: {
      projectId,
      environmentId,
      sessionId: validSessionId,
      userId: internalUserId,
      eventName: 'feedback_submitted',
      properties: JSON.stringify({
        formId: resolvedForm.id,
        formName: resolvedForm.name,
        responseId: responseRecord.id,
        source,
        context,
      }),
      origin,
    },
  });
  ingestionDiagnostics.recordSuccess(
    projectId,
    environmentId,
    { missingSession: !validSessionId, missingVisitor: !internalUserId && !anonymousId },
    { type: 'response', eventName: 'feedback_submitted', timestamp: responseRecord.submittedAt.toISOString() }
  );

  // Centralized Context-Aware AI Follow-Up Engine (runs automatically when enabled on campaign settings)
  let parsedFormSettings: any = {};
  try {
    parsedFormSettings =
      typeof resolvedForm.settings === 'string'
        ? JSON.parse(resolvedForm.settings || '{}')
        : resolvedForm.settings || {};
  } catch {}

  const parsedContext = typeof context === 'object' && context !== null ? context : {};

  const followUpDecision = await AiFollowUpEngine.evaluateSubmission({
    projectId,
    environmentId,
    formId: resolvedForm.id,
    formSlug: resolvedForm.slug,
    formName: resolvedForm.name,
    formDescription: resolvedForm.description,
    campaignSettings: {
      aiFollowUpEnabled: Boolean(parsedFormSettings.aiFollowUpEnabled),
      aiMaxFollowUps: parsedFormSettings.aiMaxFollowUps,
      aiFollowUpBehavior: parsedFormSettings.aiFollowUpBehavior,
      aiLanguage: parsedFormSettings.aiLanguage,
      aiObjective: parsedFormSettings.aiObjective,
    },
    sessionId: sessionId || null,
    userId: internalUserId,
    origin,
    context: parsedContext,
    answers: structuredAnswers,
    calculatedScore,
    calculatedSentiment,
  });

  const isAwaitingFollowUp = followUpDecision.shouldAwaitFollowUp;

  // Persist AI follow-up state directly on the unified Response record
  await prisma.response.update({
    where: { id: responseRecord.id },
    data: {
      aiFollowUp: JSON.stringify(followUpDecision.state),
      aiFollowUpStatus: followUpDecision.state.status,
      aiFollowUpTriggered: followUpDecision.state.triggered,
      isComplete: !isAwaitingFollowUp,
    },
  });

  if (isAwaitingFollowUp) {
    prisma.event
      .create({
        data: {
          projectId,
          environmentId,
          sessionId: sessionId || null,
          userId: internalUserId,
          eventName: 'feedback_followup_generated',
          properties: JSON.stringify({
            formId: resolvedForm.id,
            responseId: responseRecord.id,
            category: followUpDecision.state.analysis.category,
            sentiment: followUpDecision.state.analysis.sentiment,
          }),
          origin,
        },
      })
      .catch(() => {});
  } else {
    // No follow-up needed: run existing background AI analysis & webhook immediately
    AiAnalysisService.analyzeResponse(responseRecord.id).catch((err) => {
      console.warn('Async AI analysis encountered error:', err?.message);
    });

    WebhookService.dispatch(projectId, environmentId, WebhookEvents.FEEDBACK_SUBMITTED, {
      responseId: responseRecord.id,
      formId: resolvedForm.id,
      formName: resolvedForm.name,
      source,
      context,
      sentiment: calculatedSentiment,
      score: calculatedScore,
      answers,
      aiFollowUp: publicFollowUpPayload(followUpDecision.state),
      submittedAt: responseRecord.submittedAt,
    });
  }

  res.status(201).json({
    success: true,
    data: {
      responseId: responseRecord.id,
      formId: resolvedForm.id,
      submittedAt: responseRecord.submittedAt.toISOString(),
      isComplete: !isAwaitingFollowUp,
      ...(followUpDecision.followUpToken ? { followUpToken: followUpDecision.followUpToken } : {}),
      aiFollowUp: publicFollowUpPayload(followUpDecision.state),
    },
  });
});

/**
 * POST /api/v1/responses/:responseId/follow-up
 * Submits the user's answer to an AI-generated follow-up question right onto the existing Response record.
 */
router.post('/responses/:responseId/follow-up', rateLimiter, async (req: Request, res: Response) => {
  const responseId = req.params.responseId as string;
  const followUpToken =
    (typeof req.body?.followUpToken === 'string' && req.body.followUpToken.trim()) ||
    (typeof req.headers['x-followup-token'] === 'string' && req.headers['x-followup-token'].trim()) ||
    '';
  const answer = typeof req.body?.answer === 'string' ? req.body.answer : '';

  if (!followUpToken) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'followUpToken is required.' },
    });
    return;
  }

  let scopedProjectId: string | undefined;
  const publishableKey =
    (typeof req.body?.publishableKey === 'string' && req.body.publishableKey.trim()) ||
    (typeof req.headers['x-feedbacklab-key'] === 'string' && req.headers['x-feedbacklab-key'].trim()) ||
    '';
  if (publishableKey) {
    const origin =
      (req.headers['x-feedbacklab-origin'] as string) ||
      (req.headers['origin'] as string) ||
      'http://localhost';
    const authResult = await validateSdkKeyAndOrigin(publishableKey, origin);
    if (!authResult.valid || !authResult.context) {
      res.status(authResult.error?.code === ErrorCodes.SDK_ORIGIN_NOT_ALLOWED ? 403 : 401).json({
        success: false,
        error: authResult.error,
      });
      return;
    }
    scopedProjectId = authResult.context.projectId;
  }

  try {
    const result = await AiFollowUpEngine.submitFollowUpAnswer({
      responseId,
      followUpToken,
      answer,
      projectId: scopedProjectId,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    const status = err instanceof AiServiceError ? err.statusCode : 500;
    res.status(status).json({
      success: false,
      error: {
        code: err?.code || ErrorCodes.INTERNAL_ERROR,
        message: err?.message || 'Failed to save follow-up answer.',
      },
    });
  }
});

/**
 * POST /api/v1/responses/:responseId/follow-up/skip
 * Marks the follow-up question as skipped while preserving the original feedback submission.
 */
router.post('/responses/:responseId/follow-up/skip', rateLimiter, async (req: Request, res: Response) => {
  const responseId = req.params.responseId as string;
  const followUpToken =
    (typeof req.body?.followUpToken === 'string' && req.body.followUpToken.trim()) ||
    (typeof req.headers['x-followup-token'] === 'string' && req.headers['x-followup-token'].trim()) ||
    '';

  if (!followUpToken) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'followUpToken is required.' },
    });
    return;
  }

  let scopedProjectId: string | undefined;
  const publishableKey =
    (typeof req.body?.publishableKey === 'string' && req.body.publishableKey.trim()) ||
    (typeof req.headers['x-feedbacklab-key'] === 'string' && req.headers['x-feedbacklab-key'].trim()) ||
    '';
  if (publishableKey) {
    const origin =
      (req.headers['x-feedbacklab-origin'] as string) ||
      (req.headers['origin'] as string) ||
      'http://localhost';
    const authResult = await validateSdkKeyAndOrigin(publishableKey, origin);
    if (!authResult.valid || !authResult.context) {
      res.status(authResult.error?.code === ErrorCodes.SDK_ORIGIN_NOT_ALLOWED ? 403 : 401).json({
        success: false,
        error: authResult.error,
      });
      return;
    }
    scopedProjectId = authResult.context.projectId;
  }

  try {
    const result = await AiFollowUpEngine.skipFollowUp({
      responseId,
      followUpToken,
      projectId: scopedProjectId,
    });
    res.json({ success: true, data: result });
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
});

/**
 * GET /api/v1/projects/:projectId/responses
 * List all responses with filters (environment, formId, source, limit)
 */
router.get('/projects/:projectId/responses', async (req: Request, res: Response) => {
  const { projectId } = req.params;
  const { environmentId, formId, source, reviewStatus, followUpStatus, limit = '50' } = req.query;

  const take = Math.min(parseInt(limit as string, 10) || 50, 100);

  const where: any = { projectId };
  if (environmentId) where.environmentId = environmentId as string;
  if (formId) where.formId = formId as string;
  if (source && source !== 'all') where.source = source as string;
  if (reviewStatus) where.reviewStatus = reviewStatus as string;
  if (followUpStatus && followUpStatus !== 'all') {
    if (followUpStatus === 'triggered') {
      where.aiFollowUpTriggered = true;
    } else {
      where.aiFollowUpStatus = followUpStatus as string;
    }
  }

  const responses = await prisma.response.findMany({
    where,
    orderBy: { submittedAt: 'desc' },
    take,
    include: {
      form: { select: { id: true, name: true, slug: true } },
      environment: { select: { id: true, name: true, slug: true } },
      user: { select: { externalUserId: true, anonymousId: true } },
      session: { select: { id: true, origin: true, sdkVersion: true } },
      answers: {
        include: {
          question: { select: { id: true, title: true, type: true } },
        },
      },
    },
  });

  const formatted = responses.map((r) => {
    let parsedContext = {};
    try {
      parsedContext = JSON.parse(r.context);
    } catch {}
    let parsedFollowUp = null;
    try {
      if (r.aiFollowUp) {
        parsedFollowUp = publicFollowUpPayload(JSON.parse(r.aiFollowUp));
      }
    } catch {}

    return {
      id: r.id,
      formId: r.form.id,
      formName: r.form.name,
      environmentName: r.environment.name,
      environmentSlug: r.environment.slug,
      user: r.user ? r.user.externalUserId || r.user.anonymousId : 'anonymous',
      sessionId: r.sessionId,
      source: r.source,
      origin: r.origin,
      sentiment: r.sentiment,
      score: r.score,
      reviewStatus: r.reviewStatus || 'unreviewed',
      aiFollowUpStatus: r.aiFollowUpStatus || 'none',
      aiFollowUpTriggered: Boolean(r.aiFollowUpTriggered),
      aiFollowUp: parsedFollowUp,
      context: parsedContext,
      submittedAt: r.submittedAt,
      answers: r.answers.map((a) => ({
        questionId: a.questionId,
        questionTitle: a.question.title,
        questionType: a.question.type,
        value: a.textValue || a.value,
        numericValue: a.numericValue,
      })),
    };
  });

  res.json({
    success: true,
    data: formatted,
  });
});

/**
 * GET /api/v1/responses/:responseId
 * Deep-dive inspector with real benchmarks, timeline, user traits, and AI synthesis
 */
router.get('/responses/:responseId', async (req: Request, res: Response) => {
  const responseId = req.params.responseId as string;

  const data = await AnalyticsService.getResponseIntelligence(responseId);

  if (!data) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'Response not found' },
    });
    return;
  }

  res.json({
    success: true,
    data,
  });
});

/**
 * POST /api/v1/responses/:responseId/analyze
 * Generates/refreshes Gemini AI analysis for a specific response
 */
router.post('/responses/:responseId/analyze', async (req: Request, res: Response) => {
  const responseId = req.params.responseId as string;

  try {
    const analysis = await AiAnalysisService.analyzeResponse(responseId);
    if (!analysis) {
      res.status(404).json({
        success: false,
        error: { code: ErrorCodes.INVALID_REQUEST, message: 'Response not found for analysis' },
      });
      return;
    }

    res.json({
      success: true,
      data: analysis,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: ErrorCodes.INTERNAL_ERROR, message: err.message || 'Failed to analyze response' },
    });
  }
});

/**
 * PATCH /api/v1/responses/:responseId/status
 * Updates review/triage status for a response (e.g. 'unreviewed', 'triaged', 'flagged', 'archived')
 */
router.patch('/responses/:responseId/status', async (req: Request, res: Response) => {
  const responseId = req.params.responseId as string;
  const { reviewStatus } = req.body;

  if (!reviewStatus) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'reviewStatus is required' },
    });
    return;
  }

  try {
    const updated = await prisma.response.update({
      where: { id: responseId },
      data: { reviewStatus },
    });

    res.json({
      success: true,
      data: {
        id: updated.id,
        reviewStatus: updated.reviewStatus,
      },
    });
  } catch (err: any) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'Response not found' },
    });
  }
});

export default router;
