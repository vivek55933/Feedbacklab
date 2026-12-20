import { Request, Response, NextFunction } from 'express';
import { prisma } from '../db';
import { ErrorCodes } from '@feedbacklab/shared';

export interface SdkAuthContext {
  projectId: string;
  projectName: string;
  environmentId: string;
  environment: string;
  sdkKeyId: string;
  publishableKey: string;
}

declare global {
  namespace Express {
    interface Request {
      sdkContext?: SdkAuthContext;
    }
  }
}

/**
 * Validates domain matching supporting exact match and wildcard (e.g. *.domain.com)
 */
export function isDomainAllowed(configuredDomain: string, requestOrigin: string): boolean {
  if (!configuredDomain || !requestOrigin) return false;

  try {
    const cleanConfig = configuredDomain.trim().toLowerCase().replace(/\/$/, '');
    const cleanOrigin = requestOrigin.trim().toLowerCase().replace(/\/$/, '');

    // Exact match (e.g. http://localhost:3000 === http://localhost:3000)
    if (cleanConfig === cleanOrigin) return true;

    // Parse hostnames
    const originUrl = new URL(cleanOrigin);
    const originHostname = originUrl.hostname;
    const originPort = originUrl.port ? `:${originUrl.port}` : '';

    // Handle http:// or https:// prefix in config
    let configHostname = cleanConfig;
    if (cleanConfig.includes('://')) {
      const configUrl = new URL(cleanConfig);
      configHostname = configUrl.hostname;
      const configPort = configUrl.port ? `:${configUrl.port}` : '';

      // If scheme and port were specified in config, check them
      if (configUrl.protocol !== originUrl.protocol) return false;
      if (configPort && configPort !== originPort) return false;
    }

    // Check wildcard subdomain (e.g. *.example.com matches app.example.com)
    if (configHostname.startsWith('*.')) {
      const baseDomain = configHostname.slice(2);
      if (originHostname.endsWith(`.${baseDomain}`) || originHostname === baseDomain) {
        return true;
      }
    }

    // Direct hostname match
    if (configHostname === originHostname) return true;

    return false;
  } catch {
    // If URL parsing fails, fallback to direct string comparison
    return configuredDomain.trim().toLowerCase() === requestOrigin.trim().toLowerCase();
  }
}

export async function validateSdkKeyAndOrigin(
  publishableKey: string,
  rawOrigin: string
): Promise<{ valid: boolean; context?: SdkAuthContext; error?: { code: string; message: string } }> {
  if (!publishableKey) {
    return {
      valid: false,
      error: {
        code: ErrorCodes.INVALID_API_KEY,
        message: 'Publishable SDK key is required.',
      },
    };
  }

  const sdkKey = await prisma.sDKKey.findUnique({
    where: { key: publishableKey },
    include: {
      project: true,
      environment: true,
    },
  });

  if (!sdkKey || sdkKey.keyType !== 'publishable') {
    return {
      valid: false,
      error: {
        code: ErrorCodes.INVALID_API_KEY,
        message: 'Invalid or deactivated publishable SDK key.',
      },
    };
  }

  // Update lastUsedAt asynchronously
  prisma.sDKKey.update({
    where: { id: sdkKey.id },
    data: { lastUsedAt: new Date() },
  }).catch(() => {});

  // Origin check
  const allowedDomains = await prisma.allowedDomain.findMany({
    where: {
      projectId: sdkKey.projectId,
      environmentId: sdkKey.environmentId,
      isActive: true,
    },
  });

  const originToCheck = rawOrigin || 'http://localhost';

  // In development environments, allow all localhost, 127.0.0.1 origins (any port), and local file origins
  const isDev =
    sdkKey.environment.slug === 'development' ||
    sdkKey.environment.name.toLowerCase().includes('dev');

  const isLocalOrigin = (orig: string) => {
    if (!orig) return false;
    try {
      const u = new URL(orig);
      return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || orig === 'null';
    } catch {
      return orig.includes('localhost') || orig.includes('127.0.0.1') || orig === 'null';
    }
  };

  // If in dev mode with local origin, or no domains are configured yet, or any domain matches:
  const isAllowed =
    (isDev && isLocalOrigin(originToCheck)) ||
    allowedDomains.length === 0 ||
    allowedDomains.some((d) => isDomainAllowed(d.domain, originToCheck));

  if (!isAllowed && allowedDomains.length > 0) {
    return {
      valid: false,
      error: {
        code: ErrorCodes.SDK_ORIGIN_NOT_ALLOWED,
        message: `Origin "${originToCheck}" is not registered as an Allowed Domain for project "${sdkKey.project.name}" (${sdkKey.environment.name}). Please add it in FeedbackLab Dashboard -> Allowed Domains.`,
      },
    };
  }


  return {
    valid: true,
    context: {
      projectId: sdkKey.projectId,
      projectName: sdkKey.project.name,
      environmentId: sdkKey.environmentId,
      environment: sdkKey.environment.name,
      sdkKeyId: sdkKey.id,
      publishableKey: sdkKey.key,
    },
  };
}

export async function sdkAuthMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const publishableKey =
    (req.body?.publishableKey as string) ||
    (req.headers['x-feedbacklab-key'] as string) ||
    (req.query?.key as string) ||
    '';

  const origin =
    (req.headers['x-feedbacklab-origin'] as string) ||
    (req.headers['origin'] as string) ||
    (req.headers['referer'] as string) ||
    (req.body?.origin as string) ||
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
