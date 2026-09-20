import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { AiFormService } from '../services/aiFormService';
import { ErrorCodes } from '@feedbacklab/shared';

const router = Router();

// In-memory rate limiting store: key -> timestamp array
const rateLimitMap = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 15; // 15 requests per minute

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const timestamps = rateLimitMap.get(key) || [];
  const validTimestamps = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);

  if (validTimestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    rateLimitMap.set(key, validTimestamps);
    return false;
  }

  validTimestamps.push(now);
  rateLimitMap.set(key, validTimestamps);
  return true;
}

/**
 * POST /api/v1/ai/generate-form
 * Generates an editable feedback form draft using server-side Gemini API
 */
router.post('/generate-form', async (req: Request, res: Response) => {
  const {
    topic,
    audience,
    goal,
    questionCount = 7,
    style = 'balanced',
    projectId,
    environmentId,
  } = req.body;

  // Rate Limiting by Project ID or IP address
  const clientIdentifier = (projectId as string) || req.ip || 'anonymous-client';
  if (!checkRateLimit(clientIdentifier)) {
    res.status(429).json({
      success: false,
      error: {
        code: ErrorCodes.RATE_LIMITED,
        message: 'AI generation limit reached. Try again later.',
      },
    });
    return;
  }

  // Validate topic
  if (!topic || typeof topic !== 'string' || !topic.trim()) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.INVALID_REQUEST,
        message: 'Form topic or purpose is required.',
      },
    });
    return;
  }

  // Verify Project & Environment isolation if provided
  if (projectId) {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      res.status(404).json({
        success: false,
        error: {
          code: ErrorCodes.PROJECT_NOT_FOUND,
          message: 'Target project not found.',
        },
      });
      return;
    }

    if (environmentId) {
      const environment = await prisma.environment.findFirst({
        where: { id: environmentId, projectId },
      });

      if (!environment) {
        res.status(404).json({
          success: false,
          error: {
            code: ErrorCodes.ENVIRONMENT_NOT_FOUND,
            message: 'Target environment not found for this project.',
          },
        });
        return;
      }
    }
  }

  try {
    const count = typeof questionCount === 'number' ? questionCount : parseInt(questionCount, 10) || 7;
    const result = await AiFormService.generateForm({
      topic: topic.trim(),
      audience: typeof audience === 'string' ? audience.trim() : undefined,
      goal: typeof goal === 'string' ? goal.trim() : undefined,
      questionCount: Math.min(Math.max(count, 1), 25),
      style: (style as any) || 'balanced',
      projectId,
      environmentId,
    });

    res.json({
      success: true,
      data: {
        form: result.form,
        provider: result.provider,
        model: result.model,
      },
      form: result.form,
      provider: result.provider,
      model: result.model,
    });
  } catch (err: any) {
    const statusCode = err.statusCode || (err.code === 'AI_NOT_CONFIGURED' ? 503 : 500);
    const errorCode = err.code || ErrorCodes.INTERNAL_ERROR;

    res.status(statusCode).json({
      success: false,
      error: {
        code: errorCode,
        message: err.message || 'AI generation failed.',
      },
    });
  }
});

export default router;
