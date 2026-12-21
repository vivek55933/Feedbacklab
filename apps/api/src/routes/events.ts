import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { validateSdkKeyAndOrigin } from '../middleware/auth';
import { rateLimiter } from '../middleware/rateLimit';
import { WebhookService } from '../services/webhookService';
import { ingestionDiagnostics } from '../services/ingestionDiagnostics';
import { ErrorCodes, WebhookEvents } from '@feedbacklab/shared';

const router = Router();

/**
 * POST /api/v1/events
 * Ingest arbitrary or built-in events from the SDK with idempotency, visitor resolution, and diagnostics
 */
router.post('/events', rateLimiter, async (req: Request, res: Response) => {
  const {
    publishableKey,
    eventId: bodyEventId,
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
  ingestionDiagnostics.recordReceived(projectId, environmentId);

  // Idempotency check (prevents duplicate records from retries / React StrictMode)
  const eventId =
    typeof bodyEventId === 'string' && bodyEventId.trim()
      ? bodyEventId.trim()
      : typeof properties?._eventId === 'string'
        ? properties._eventId
        : null;

  if (eventId && ingestionDiagnostics.isDuplicateEventId(projectId, environmentId, eventId)) {
    ingestionDiagnostics.recordDuplicate(projectId, environmentId);
    res.json({
      success: true,
      data: {
        eventId,
        eventName,
        timestamp: timestamp || new Date().toISOString(),
        deduplicated: true,
      },
    });
    return;
  }

  try {
    // Resolve internal user with fallback from externalUserId -> anonymousId -> auto-create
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
    } else if (userRecord) {
      await prisma.user
        .update({
          where: { id: userRecord.id },
          data: {
            externalUserId: externalUserId || userRecord.externalUserId,
            lastSeenAt: new Date(),
          },
        })
        .catch(() => { });
    }

    if (userRecord) {
      internalUserId = userRecord.id;
    }

    // Resolve session (direct sessionId -> fallback active session by anonymousId)
    let validSessionId: string | null = null;
    if (sessionId && typeof sessionId === 'string') {
      const session = await prisma.session.findUnique({
        where: { id: sessionId },
      });
      if (session && session.projectId === projectId && session.environmentId === environmentId) {
        validSessionId = session.id;
        prisma.session
          .update({
            where: { id: session.id },
            data: {
              lastActivityAt: new Date(),
              userId: session.userId || internalUserId,
            },
          })
          .catch(() => { });
      }
    }

    if (!validSessionId && anonymousId) {
      const recentActiveThreshold = new Date(Date.now() - 30 * 60 * 1000);
      const fallbackSession = await prisma.session.findFirst({
        where: {
          projectId,
          environmentId,
          anonymousId,
          lastActivityAt: { gte: recentActiveThreshold },
        },
        orderBy: { lastActivityAt: 'desc' },
      });
      if (fallbackSession) {
        validSessionId = fallbackSession.id;
        prisma.session
          .update({
            where: { id: fallbackSession.id },
            data: {
              lastActivityAt: new Date(),
              userId: fallbackSession.userId || internalUserId,
            },
          })
          .catch(() => { });
      }
    }

    const parsedTime = timestamp ? new Date(timestamp) : new Date();
    const eventTime = Number.isNaN(parsedTime.getTime()) ? new Date() : parsedTime;

    const propsObj: Record<string, unknown> =
      properties && typeof properties === 'object' ? { ...properties } : {};
    if (eventId) {
      propsObj._eventId = eventId;
    }

    const event = await prisma.event.create({
      data: {
        projectId,
        environmentId,
        sessionId: validSessionId,
        userId: internalUserId,
        eventName,
        properties: JSON.stringify(propsObj),
        origin,
        timestamp: eventTime,
      },
    });

    const isMissingProps =
      !properties || typeof properties !== 'object' || Object.keys(properties).length === 0;

    ingestionDiagnostics.recordSuccess(
      projectId,
      environmentId,
      {
        missingSession: !validSessionId,
        missingVisitor: !internalUserId && !anonymousId,
        missingProps: isMissingProps,
      },
      {
        type: 'event',
        eventName: event.eventName,
        timestamp: event.timestamp.toISOString(),
      }
    );

    WebhookService.dispatch(projectId, environmentId, WebhookEvents.EVENT_RECEIVED, {
      eventId: event.id,
      eventName: event.eventName,
      sessionId: validSessionId,
      userId: externalUserId || internalUserId,
      properties: propsObj,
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
  } catch (err: any) {
    ingestionDiagnostics.recordFailure(projectId, environmentId, eventName, err?.message || 'DB error');
    res.status(500).json({
      success: false,
      error: { code: ErrorCodes.INTERNAL_ERROR, message: err?.message || 'Failed to persist event' },
    });
  }
});

/**
 * GET /api/v1/projects/:projectId/events/stream
 * Server-Sent Events (SSE) stream for live telemetry updates
 */
router.get('/projects/:projectId/events/stream', (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const environmentId = req.query.environmentId as string;

  if (!environmentId) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'environmentId is required for SSE stream' },
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ type: 'connected', projectId, environmentId, timestamp: new Date().toISOString() })}\n\n`);

  const unsubscribe = ingestionDiagnostics.subscribe(projectId, environmentId, (payload) => {
    res.write(`event: telemetry\ndata: ${JSON.stringify(payload)}\n\n`);
  });

  const keepAlive = setInterval(() => {
    res.write(`: heartbeat\n\n`);
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
    res.end();
  });
});

/**
 * GET /api/v1/projects/:projectId/events
 * Real-time event log querying with filters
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
