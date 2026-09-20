import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { validateSdkKeyAndOrigin } from '../middleware/auth';
import { rateLimiter } from '../middleware/rateLimit';
import { WebhookService } from '../services/webhookService';
import { ErrorCodes, WebhookEvents } from '@feedbacklab/shared';

const router = Router();

/**
 * POST /api/v1/events
 * Ingest arbitrary or built-in events from the SDK
 */
router.post('/events', rateLimiter, async (req: Request, res: Response) => {
  const {
    publishableKey,
    sessionId,
    anonymousId,
    userId: externalUserId,
    eventName,
    properties,
    origin: bodyOrigin,
    timestamp,
  } = req.body;

  const origin =
    (req.headers['x-feedbacklab-origin'] as string) ||
    (req.headers['origin'] as string) ||
    bodyOrigin ||
    'http://localhost';

  if (!eventName || typeof eventName !== 'string') {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'eventName is required' },
    });
    return;
  }

  const result = await validateSdkKeyAndOrigin(publishableKey, origin);
  if (!result.valid || !result.context) {
    res.status(result.error?.code === ErrorCodes.SDK_ORIGIN_NOT_ALLOWED ? 403 : 401).json({
      success: false,
      error: result.error,
    });
    return;
  }

  const { projectId, environmentId } = result.context;

  // Resolve internal user id if possible
  let internalUserId: string | null = null;
  if (externalUserId) {
    const user = await prisma.user.findFirst({
      where: { projectId, environmentId, externalUserId },
    });
    if (user) internalUserId = user.id;
  } else if (anonymousId) {
    const user = await prisma.user.findFirst({
      where: { projectId, environmentId, anonymousId },
    });
    if (user) internalUserId = user.id;
  }

  // Verify session if provided
  let validSessionId: string | null = null;
  if (sessionId) {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
    });
    if (session && session.projectId === projectId) {
      validSessionId = session.id;
      // Update session lastActivityAt
      prisma.session.update({
        where: { id: session.id },
        data: { lastActivityAt: new Date() },
      }).catch(() => {});
    }
  }

  const eventTime = timestamp ? new Date(timestamp) : new Date();

  const event = await prisma.event.create({
    data: {
      projectId,
      environmentId,
      sessionId: validSessionId,
      userId: internalUserId,
      eventName,
      properties: typeof properties === 'object' ? JSON.stringify(properties) : '{}',
      origin,
      timestamp: eventTime,
    },
  });

  // Dispatch event.received webhook in background
  WebhookService.dispatch(projectId, environmentId, WebhookEvents.EVENT_RECEIVED, {
    eventId: event.id,
    eventName: event.eventName,
    sessionId: validSessionId,
    userId: externalUserId || internalUserId,
    properties: properties || {},
    origin,
    timestamp: event.timestamp,
  });

  res.json({
    success: true,
    data: {
      eventId: event.id,
      eventName: event.eventName,
      timestamp: event.timestamp.toISOString(),
    },
  });
});

/**
 * GET /api/v1/projects/:projectId/events
 * Real-time event log querying with filters (used by Live Ingestion Console & Events page)
 */
router.get('/projects/:projectId/events', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const environmentId = req.query.environmentId as string | undefined;
  const environment = req.query.environment as string | undefined;
  const eventName = req.query.eventName as string | undefined;
  const sessionId = req.query.sessionId as string | undefined;
  const userId = req.query.userId as string | undefined;
  const limit = (req.query.limit as string) || '50';
  const since = req.query.since as string | undefined;

  const take = Math.min(parseInt(limit, 10) || 50, 100);

  // Resolve environment if slug provided
  let resolvedEnvId = environmentId;
  if (!resolvedEnvId && environment) {
    const envObj = await prisma.environment.findUnique({
      where: {
        projectId_slug: {
          projectId,
          slug: environment.toLowerCase(),
        },
      },
    });
    if (envObj) resolvedEnvId = envObj.id;
  }

  const where: any = { projectId };
  if (resolvedEnvId) where.environmentId = resolvedEnvId;
  if (eventName) where.eventName = eventName;
  if (sessionId) where.sessionId = sessionId;
  if (userId) where.userId = userId;
  if (since) {
    where.createdAt = { gt: new Date(since) };
  }

  const events = await prisma.event.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take,
    include: {
      environment: { select: { name: true, slug: true } },
      user: { select: { externalUserId: true, anonymousId: true } },
      session: { select: { origin: true, sdkVersion: true } },
    },
  });

  const formatted = events.map((e) => {
    let parsedProps = {};
    try {
      parsedProps = JSON.parse(e.properties);
    } catch {
      parsedProps = {};
    }

    return {
      id: e.id,
      eventName: e.eventName,
      projectId: e.projectId,
      environmentId: e.environmentId,
      environmentName: e.environment.name,
      environmentSlug: e.environment.slug,
      sessionId: e.sessionId,
      user: e.user ? e.user.externalUserId || e.user.anonymousId : 'anonymous',
      origin: e.origin || e.session?.origin || 'unknown',
      properties: parsedProps,
      timestamp: e.timestamp,
      createdAt: e.createdAt,
    };
  });

  res.json({
    success: true,
    data: formatted,
    meta: {
      count: formatted.length,
      latestTimestamp: formatted[0]?.createdAt || null,
    },
  });
});

/**
 * GET /api/v1/projects/:projectId/events/:eventId
 */
router.get('/projects/:projectId/events/:eventId', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const eventId = req.params.eventId as string;

  const event = await prisma.event.findFirst({
    where: { id: eventId, projectId },
    include: {
      environment: true,
      user: { include: { traits: true } },
      session: true,
    },
  });

  if (!event) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'Event not found' },
    });
    return;
  }

  let parsedProps = {};
  try {
    parsedProps = JSON.parse(event.properties);
  } catch {
    parsedProps = {};
  }

  res.json({
    success: true,
    data: {
      ...event,
      properties: parsedProps,
    },
  });
});

export default router;
