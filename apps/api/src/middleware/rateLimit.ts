import { Request, Response, NextFunction } from 'express';
import { ErrorCodes } from '@feedbacklab/shared';

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const windowMs = 60 * 1000; // 1 minute
const maxRequests = 120; // 120 requests per minute per IP
const ipTracker = new Map<string, RateLimitRecord>();

// Cleanup stale records periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of ipTracker.entries()) {
    if (now > record.resetAt) {
      ipTracker.delete(key);
    }
  }
}, 60000);

export function rateLimiter(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.headers['x-forwarded-for']?.toString() || 'unknown';
  const now = Date.now();

  let record = ipTracker.get(ip);
  if (!record || now > record.resetAt) {
    record = {
      count: 1,
      resetAt: now + windowMs,
    };
    ipTracker.set(ip, record);
    return next();
  }

  record.count += 1;
  if (record.count > maxRequests) {
    res.status(429).json({
      success: false,
      error: {
        code: ErrorCodes.RATE_LIMITED,
        message: 'Too many requests. Please slow down and try again later.',
      },
    });
    return;
  }

  next();
}
