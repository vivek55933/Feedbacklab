import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { prisma } from '../db';
import { validateSdkKeyAndOrigin } from '../middleware/auth';
import { rateLimiter } from '../middleware/rateLimit';
import { WebhookService } from '../services/webhookService';
import { ingestionDiagnostics } from '../services/ingestionDiagnostics';
import { ErrorCodes, WebhookEvents } from '@feedbacklab/shared';

const router = Router();

/**
 * POST /api/v1/sdk/validate
 * Validates SDK key and origin connection
 */
router.post('/validate', rateLimiter, async (req: Request, res: Response) => {
  const { publishableKey, origin: bodyOrigin } = req.body;
  const origin =
    (req.headers['x-feedbacklab-origin'] as string) ||
    (req.headers['origin'] as string) ||
    bodyOrigin ||
    'http://localhost';

  const result = await validateSdkKeyAndOrigin(publishableKey, origin);

  if (!result.valid || !result.context) {
    res.status(result.error?.code === ErrorCodes.SDK_ORIGIN_NOT_ALLOWED ? 403 : 401).json({
      success: false,
      error: result.error,
    });
    return;
  }

  res.json({
    success: true,
    data: {
      valid: true,
      projectId: result.context.projectId,
      projectName: result.context.projectName,
      environmentId: result.context.environmentId,
      environment: result.context.environment,
      allowedOrigin: true,
    },
  });
});

/**
 * POST /api/v1/sdk/session
 * Starts or resumes an existing website session without duplicating records
 */
router.post('/session', rateLimiter, async (req: Request, res: Response) => {
  const {
    publishableKey,
    sessionId: existingSessionId,
    forceNew,
    anonymousId,
    userId: externalUserId,
    origin: bodyOrigin,
    userAgent,
    sdkVersion,
  } = req.body;

  const origin =
    (req.headers['x-feedbacklab-origin'] as string) ||
    (req.headers['origin'] as string) ||
    bodyOrigin ||
    'http://localhost';

  if (!anonymousId) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'anonymousId is required' },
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

  // Find or create User record
  let user = await prisma.user.findUnique({
    where: {
      projectId_environmentId_anonymousId: {
        projectId,
        environmentId,
        anonymousId,
      },
    },
  });

  if (!user && externalUserId) {
    user = await prisma.user.findFirst({
      where: { projectId, environmentId, externalUserId },
    });
  }

  if (!user) {
    user = await prisma.user.create({
      data: {
        projectId,
        environmentId,
        anonymousId,
        externalUserId: externalUserId || null,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
  } else {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        externalUserId: externalUserId || user.externalUserId,
        lastSeenAt: new Date(),
      },
    });
  }

  // Resume existing session if valid & within active window (30 mins)
  let session = null;
  if (existingSessionId && typeof existingSessionId === 'string') {
    const candidate = await prisma.session.findUnique({
      where: { id: existingSessionId },
    });
    if (
      candidate &&
      candidate.projectId === projectId &&
      candidate.environmentId === environmentId &&
      Date.now() - candidate.lastActivityAt.getTime() < 30 * 60 * 1000
    ) {
      session = await prisma.session.update({
        where: { id: candidate.id },
        data: {
          userId: user.id,
          lastActivityAt: new Date(),
          userAgent: userAgent || candidate.userAgent,
        },
      });
    }
  }

  if (!session) {
    // Also check if an identical session was just created within last 3 seconds (StrictMode race protection)
    const threeSecondsAgo = new Date(Date.now() - 3000);
    const recentSession = !forceNew
      ? await prisma.session.findFirst({
          where: {
            projectId,
            environmentId,
            anonymousId,
            startedAt: { gte: threeSecondsAgo },
          },
          orderBy: { startedAt: 'desc' },
        })
      : null;

    if (recentSession) {
      session = await prisma.session.update({
        where: { id: recentSession.id },
        data: { lastActivityAt: new Date(), userId: user.id },
      });
    } else {
      session = await prisma.session.create({
        data: {
          projectId,
          environmentId,
          userId: user.id,
          anonymousId,
          origin,
          userAgent: userAgent || (req.headers['user-agent'] as string) || null,
          sdkVersion: sdkVersion || '1.1.0',
          startedAt: new Date(),
          lastActivityAt: new Date(),
        },
      });

      ingestionDiagnostics.recordReceived(projectId, environmentId);
      await prisma.event.create({
        data: {
          projectId,
          environmentId,
          sessionId: session.id,
          userId: user.id,
          eventName: 'session_started',
          properties: JSON.stringify({
            origin,
            sdkVersion: sdkVersion || '1.1.0',
            userAgent: userAgent || null,
          }),
          origin,
        },
      });
      ingestionDiagnostics.recordSuccess(
        projectId,
        environmentId,
        {},
        { type: 'event', eventName: 'session_started', timestamp: new Date().toISOString() }
      );

      WebhookService.dispatch(projectId, environmentId, WebhookEvents.SESSION_STARTED, {
        sessionId: session.id,
        userId: user.id,
        externalUserId: user.externalUserId,
        anonymousId,
        origin,
        startedAt: session.startedAt,
      });
    }
  }

  res.json({
    success: true,
    data: {
      sessionId: session.id,
      projectId,
      environmentId,
      anonymousId,
      userId: user.externalUserId || user.id,
      createdAt: session.createdAt,
    },
  });
});

/**
 * POST /api/v1/identify
 * Attaches user identifier, custom traits, and links active session
 */
router.post('/identify', rateLimiter, async (req: Request, res: Response) => {
  const { publishableKey, sessionId, anonymousId, userId: externalUserId, traits, origin: bodyOrigin } = req.body;
  const origin =
    (req.headers['x-feedbacklab-origin'] as string) ||
    (req.headers['origin'] as string) ||
    bodyOrigin ||
    'http://localhost';

  if (!externalUserId) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'userId is required for identification' },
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

  // Find or create User (prefer matching externalUserId or anonymousId)
  let user = await prisma.user.findFirst({
    where: {
      projectId,
      environmentId,
      OR: [
        { externalUserId },
        ...(anonymousId ? [{ anonymousId }] : []),
      ],
    },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        projectId,
        environmentId,
        anonymousId: anonymousId || `anon_${crypto.randomUUID()}`,
        externalUserId,
        lastSeenAt: new Date(),
      },
    });
  } else {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { externalUserId, lastSeenAt: new Date() },
    });
  }

  // Link active session to identified user
  let validSessionId: string | null = null;
  if (sessionId && typeof sessionId === 'string') {
    const sess = await prisma.session.findUnique({ where: { id: sessionId } });
    if (sess && sess.projectId === projectId && sess.environmentId === environmentId) {
      validSessionId = sess.id;
      await prisma.session.update({
        where: { id: sess.id },
        data: { userId: user.id, lastActivityAt: new Date() },
      });
    }
  }

  // Store traits
  let traitsCount = 0;
  if (traits && typeof traits === 'object') {
    for (const [k, v] of Object.entries(traits)) {
      const valString = typeof v === 'object' ? JSON.stringify(v) : String(v);
      await prisma.userTrait.upsert({
        where: {
          userId_key: {
            userId: user.id,
            key: k,
          },
        },
        update: { value: valString },
        create: {
          userId: user.id,
          key: k,
          value: valString,
        },
      });
      traitsCount++;
    }
  }

  ingestionDiagnostics.recordReceived(projectId, environmentId);
  await prisma.event.create({
    data: {
      projectId,
      environmentId,
      sessionId: validSessionId,
      userId: user.id,
      eventName: 'user_identified',
      properties: JSON.stringify({ externalUserId, traits }),
      origin,
    },
  });
  ingestionDiagnostics.recordSuccess(
    projectId,
    environmentId,
    {},
    { type: 'event', eventName: 'user_identified', timestamp: new Date().toISOString() }
  );

  res.json({
    success: true,
    data: {
      identified: true,
      userId: externalUserId,
      anonymousId: user.anonymousId,
      traitsCount,
    },
  });
});

/**
 * GET /api/v1/sdk/forms
 * Lists active forms (and targeting metadata) scoped to the SDK key's project & environment
 */
router.get('/forms', async (req: Request, res: Response) => {
  const publishableKey =
    (req.query.key as string) || (req.headers['x-feedbacklab-key'] as string);
  const origin =
    (req.headers['x-feedbacklab-origin'] as string) ||
    (req.headers['origin'] as string) ||
    'http://localhost';

  const result = await validateSdkKeyAndOrigin(publishableKey, origin);
  if (!result.valid || !result.context) {
    res.status(result.error?.code === ErrorCodes.SDK_ORIGIN_NOT_ALLOWED ? 403 : 401).json({
      success: false,
      error: result.error,
    });
    return;
  }

  const { projectId, environmentId } = result.context;
  const forms = await prisma.form.findMany({
    where: { projectId, environmentId, status: 'active' },
    select: {
      id: true,
      name: true,
      slug: true,
      shareId: true,
      description: true,
      settings: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: 'desc' },
  });

  const formatted = forms.map((f) => {
    let settings: any = {};
    try {
      settings = typeof f.settings === 'string' ? JSON.parse(f.settings) : f.settings || {};
    } catch {}
    return {
      id: f.id,
      name: f.name,
      slug: f.slug,
      shareId: f.shareId,
      description: f.description,
      targeting: settings.targeting || null,
    };
  });

  res.json({ success: true, data: formatted });
});

export default router;
