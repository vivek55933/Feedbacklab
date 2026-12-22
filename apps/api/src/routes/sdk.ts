import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { prisma } from '../db';
import { validateSdkKeyAndOrigin } from '../middleware/auth';
import { rateLimiter } from '../middleware/rateLimit';
import { WebhookService } from '../services/webhookService';
import { ErrorCodes, WebhookEvents } from '@feedbacklab/shared';

const router = Router();

async function findOrCreateUserByAnonymousId(
  projectId: string,
  environmentId: string,
  anonymousId: string,
  externalUserId?: string | null
) {
  let user = await prisma.user.findUnique({
    where: {
      projectId_environmentId_anonymousId: {
        projectId,
        environmentId,
        anonymousId,
      },
    },
  });

  if (!user) {
    try {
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
    } catch (err: any) {
      // Handle concurrent session/identify requests racing to create the same anonymous user
      if (err?.code === 'P2002') {
        user = await prisma.user.findUnique({
          where: {
            projectId_environmentId_anonymousId: {
              projectId,
              environmentId,
              anonymousId,
            },
          },
        });
      } else {
        throw err;
      }
    }
  }

  return user;
}

/**
 * POST /api/v1/sdk/validate
 * Validates SDK key and origin connection
 */
router.post('/validate', rateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { publishableKey, origin: bodyOrigin, sdkVersion } = req.body;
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
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/sdk/session
 * Starts or establishes a website session
 */
router.post('/session', rateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { publishableKey, anonymousId, userId: externalUserId, origin: bodyOrigin, userAgent, sdkVersion } = req.body;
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

    // Find or create User record safely under concurrent requests
    let user = await findOrCreateUserByAnonymousId(projectId, environmentId, anonymousId, externalUserId);
    if (!user) {
      throw new Error('Failed to resolve user record for session');
    }

    if (externalUserId && user.externalUserId !== externalUserId) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { externalUserId, lastSeenAt: new Date() },
      });
    }

    // Create Session record
    const session = await prisma.session.create({
      data: {
        projectId,
        environmentId,
        userId: user.id,
        anonymousId,
        origin,
        userAgent: userAgent || (req.headers['user-agent'] as string) || null,
        sdkVersion: sdkVersion || '1.0.0',
        startedAt: new Date(),
        lastActivityAt: new Date(),
      },
    });

    // Track session_started event
    await prisma.event.create({
      data: {
        projectId,
        environmentId,
        sessionId: session.id,
        userId: user.id,
        eventName: 'session_started',
        properties: JSON.stringify({
          origin,
          sdkVersion: sdkVersion || '1.0.0',
          userAgent: userAgent || null,
        }),
        origin,
      },
    });

    // Dispatch webhook in background
    WebhookService.dispatch(projectId, environmentId, WebhookEvents.SESSION_STARTED, {
      sessionId: session.id,
      userId: user.id,
      externalUserId: user.externalUserId,
      anonymousId,
      origin,
      startedAt: session.startedAt,
    });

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
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/identify
 * Attaches user identifier and custom traits
 */
router.post('/identify', rateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { publishableKey, anonymousId, userId: externalUserId, traits, origin: bodyOrigin } = req.body;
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

    const resolvedAnonId = anonymousId || `anon_${crypto.randomUUID()}`;

    // Find or create User
    let user: any = null;
    if (externalUserId) {
      user = await prisma.user.findFirst({
        where: { projectId, environmentId, externalUserId },
      });
    }
    if (!user) {
      user = await findOrCreateUserByAnonymousId(projectId, environmentId, resolvedAnonId, externalUserId);
    }

    if (user) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          ...(externalUserId ? { externalUserId } : {}),
          lastSeenAt: new Date(),
        },
      });
    } else {
      throw new Error('Failed to resolve user record for identify');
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

    // Track user_identified event
    await prisma.event.create({
      data: {
        projectId,
        environmentId,
        userId: user.id,
        eventName: 'user_identified',
        properties: JSON.stringify({ externalUserId, traits }),
        origin,
      },
    });

    res.json({
      success: true,
      data: {
        identified: true,
        userId: externalUserId,
        traitsCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
