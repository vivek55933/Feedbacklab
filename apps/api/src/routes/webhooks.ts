import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { WebhookService } from '../services/webhookService';
import { ErrorCodes, WebhookEvents } from '@feedbacklab/shared';
import crypto from 'crypto';

const router = Router();

/**
 * GET /api/v1/projects/:projectId/webhooks
 */
router.get('/projects/:projectId/webhooks', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const environmentId = req.query.environmentId as string | undefined;

  const where: any = { projectId };
  if (environmentId) where.environmentId = environmentId;

  const webhooks = await prisma.webhook.findMany({
    where,
    include: {
      environment: { select: { name: true, slug: true } },
      _count: { select: { deliveries: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    success: true,
    data: webhooks.map((w) => {
      let events: string[] = [];
      try {
        events = JSON.parse(w.events);
      } catch {}

      return {
        id: w.id,
        projectId: w.projectId,
        environmentId: w.environmentId,
        environmentName: w.environment.name,
        name: w.name,
        url: w.url,
        secret: w.secret,
        events,
        isActive: w.isActive,
        deliveriesCount: w._count.deliveries,
        createdAt: w.createdAt,
      };
    }),
  });
});

/**
 * POST /api/v1/projects/:projectId/webhooks
 */
router.post('/projects/:projectId/webhooks', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const { environmentId, name, url, secret, events } = req.body;

  if (!environmentId || !name || !url) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'environmentId, name, and url are required' },
    });
    return;
  }

  const generatedSecret = secret || `whsec_${crypto.randomBytes(24).toString('hex')}`;
  const eventsArray = Array.isArray(events) ? events : [WebhookEvents.FEEDBACK_SUBMITTED];

  const created = await prisma.webhook.create({
    data: {
      projectId,
      environmentId,
      name,
      url,
      secret: generatedSecret,
      events: JSON.stringify(eventsArray),
      isActive: true,
    },
  });

  res.status(201).json({
    success: true,
    data: {
      id: created.id,
      name: created.name,
      url: created.url,
      secret: created.secret,
      events: eventsArray,
      isActive: created.isActive,
    },
  });
});

/**
 * POST /api/v1/webhooks/:webhookId/test
 * Fire a test webhook delivery
 */
router.post('/webhooks/:webhookId/test', async (req: Request, res: Response) => {
  const webhookId = req.params.webhookId as string;

  const webhook = await prisma.webhook.findUnique({
    where: { id: webhookId },
  });

  if (!webhook) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'Webhook not found' },
    });
    return;
  }

  const testPayload = {
    id: crypto.randomUUID(),
    event: WebhookEvents.FEEDBACK_SUBMITTED,
    projectId: webhook.projectId,
    environmentId: webhook.environmentId,
    timestamp: new Date().toISOString(),
    data: {
      test: true,
      message: 'This is a test webhook event from FeedbackLab',
      sampleFeedback: {
        score: 95,
        sentiment: 'positive',
        answers: [{ question: 'How was your experience?', value: 5 }],
      },
    },
  };

  const deliveryResult = await WebhookService.deliver(
    webhook.id,
    webhook.url,
    webhook.secret,
    testPayload as any,
    JSON.stringify(testPayload),
    WebhookEvents.FEEDBACK_SUBMITTED
  );

  res.json({
    success: deliveryResult.success,
    data: deliveryResult,
  });
});

/**
 * GET /api/v1/webhooks/:webhookId/deliveries
 */
router.get('/webhooks/:webhookId/deliveries', async (req: Request, res: Response) => {
  const webhookId = req.params.webhookId as string;

  const deliveries = await prisma.webhookDelivery.findMany({
    where: { webhookId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  res.json({
    success: true,
    data: deliveries.map((d) => {
      let parsedPayload = {};
      try {
        parsedPayload = JSON.parse(d.payload);
      } catch {}

      return {
        id: d.id,
        eventType: d.eventType,
        statusCode: d.statusCode,
        durationMs: d.durationMs,
        status: d.status,
        error: d.error,
        attempts: d.attempts,
        payload: parsedPayload,
        createdAt: d.createdAt,
      };
    }),
  });
});

/**
 * DELETE /api/v1/webhooks/:webhookId
 */
router.delete('/webhooks/:webhookId', async (req: Request, res: Response) => {
  const webhookId = req.params.webhookId as string;

  try {
    await prisma.webhook.delete({
      where: { id: webhookId },
    });
    res.json({
      success: true,
      data: { id: webhookId, deleted: true },
    });
  } catch {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'Webhook not found' },
    });
  }
});

export default router;
