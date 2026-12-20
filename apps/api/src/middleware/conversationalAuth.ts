import { Request, Response, NextFunction } from 'express';
import { prisma } from '../db';
import { validateSdkKeyAndOrigin } from './auth';
import { ErrorCodes } from '@feedbacklab/shared';

export interface AdminAuthContext {
  projectId: string;
  environmentId: string;
  secretKeyId: string;
}

declare global {
  namespace Express {
    interface Request {
      adminAuth?: AdminAuthContext;
    }
  }
}

/**
 * Extracts a secret key (sk_...) from Authorization Bearer or X-FeedbackLab-Secret headers.
 */
function extractSecretKey(req: Request): string {
  const headerSecret = req.headers['x-feedbacklab-secret'];
  if (typeof headerSecret === 'string' && headerSecret.trim()) {
    return headerSecret.trim();
  }
  const authHeader = req.headers['authorization'];
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

/**
 * Authenticates public SDK requests using publishable key (pk_...) and allowed origin.
 * Never accepts secret keys on browser SDK endpoints.
 */
export async function authenticateSdkForConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const publishableKey =
    (typeof req.body?.publishableKey === 'string' && req.body.publishableKey.trim()) ||
    (typeof req.body?.apiKey === 'string' && req.body.apiKey.trim()) ||
    (typeof req.headers['x-feedbacklab-key'] === 'string' && req.headers['x-feedbacklab-key'].trim()) ||
    (typeof req.query?.key === 'string' && req.query.key.trim()) ||
    '';

  const origin =
    (typeof req.headers['x-feedbacklab-origin'] === 'string' && req.headers['x-feedbacklab-origin']) ||
    (typeof req.headers['origin'] === 'string' && req.headers['origin']) ||
    (typeof req.headers['referer'] === 'string' && req.headers['referer']) ||
    (typeof req.body?.origin === 'string' && req.body.origin) ||
    'http://localhost';

  const result = await validateSdkKeyAndOrigin(publishableKey, origin);
  if (!result.valid || !result.context) {
    res.status(result.error?.code === ErrorCodes.SDK_ORIGIN_NOT_ALLOWED ? 403 : 401).json({
      success: false,
      error: result.error,
    });
    return;
  }

  req.sdkContext = result.context;
  next();
}

/**
 * Authenticates admin / dashboard analytics endpoints using a project-scoped secret key (sk_...).
 * Prevents unauthorized access and cross-project data leakage.
 */
export async function authenticateProjectAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const secretKey = extractSecretKey(req);
  if (!secretKey || !secretKey.startsWith('sk_')) {
    res.status(401).json({
      success: false,
      error: {
        code: ErrorCodes.UNAUTHORIZED,
        message: 'Project secret key (Authorization: Bearer sk_... or X-FeedbackLab-Secret) is required.',
      },
    });
    return;
  }

  const keyRecord = await prisma.sDKKey.findUnique({
    where: { key: secretKey },
  });

  if (!keyRecord || keyRecord.keyType !== 'secret') {
    res.status(401).json({
      success: false,
      error: {
        code: ErrorCodes.UNAUTHORIZED,
        message: 'Invalid or deactivated project secret key.',
      },
    });
    return;
  }

  // Enforce strict project-level isolation if caller specifies a projectId
  const requestedProjectId =
    (typeof req.query.projectId === 'string' && req.query.projectId.trim()) ||
    (typeof req.body?.projectId === 'string' && req.body.projectId.trim()) ||
    null;

  if (requestedProjectId && requestedProjectId !== keyRecord.projectId) {
    res.status(403).json({
      success: false,
      error: {
        code: ErrorCodes.FORBIDDEN,
        message: 'Access denied: credentials do not belong to the requested project.',
      },
    });
    return;
  }

  // Update lastUsedAt asynchronously
  prisma.sDKKey
    .update({
      where: { id: keyRecord.id },
      data: { lastUsedAt: new Date() },
    })
    .catch(() => {});

  req.adminAuth = {
    projectId: keyRecord.projectId,
    environmentId: keyRecord.environmentId,
    secretKeyId: keyRecord.id,
  };
  next();
}

/**
 * Allows reading a specific conversation ONLY if:
 * 1. Caller presents a valid project secret key (sk_...) belonging to the same project, OR
 * 2. Caller presents a valid publishable key (pk_...) + matching conversationToken for that exact thread.
 */
export async function authenticateConversationRead(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const secretKey = extractSecretKey(req);
  if (secretKey) {
    if (!secretKey.startsWith('sk_')) {
      res.status(401).json({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'Invalid secret key format.' },
      });
      return;
    }

    const keyRecord = await prisma.sDKKey.findUnique({ where: { key: secretKey } });
    if (!keyRecord || keyRecord.keyType !== 'secret') {
      res.status(401).json({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'Invalid project secret key.' },
      });
      return;
    }

    req.adminAuth = {
      projectId: keyRecord.projectId,
      environmentId: keyRecord.environmentId,
      secretKeyId: keyRecord.id,
    };
    return next();
  }

  // Otherwise fallback to publishable key + conversationToken
  return authenticateSdkForConversation(req, res, next);
}
