import { Router, Request, Response } from 'express';
import { AnalyticsService } from '../services/analyticsService';
import { AiAnalysisService } from '../services/aiAnalysisService';
import { ErrorCodes } from '@feedbacklab/shared';

const router = Router();

/**
 * GET /api/v1/projects/:projectId/analytics/overview
 */
router.get('/projects/:projectId/analytics/overview', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const environmentId = req.query.environmentId as string;
  const days = (req.query.days as string) || '30';

  if (!environmentId) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'environmentId is required for analytics' },
    });
    return;
  }

  const numDays = parseInt(days, 10) || 30;
  const overview = await AnalyticsService.getOverview(projectId, environmentId, numDays);

  res.json({
    success: true,
    data: overview,
  });
});

/**
 * GET /api/v1/projects/:projectId/forms/:formId/analytics
 * Form-level analytics with time range, environment, and source filters
 */
router.get('/projects/:projectId/forms/:formId/analytics', async (req: Request, res: Response) => {
  const formId = req.params.formId as string;
  const environmentId = req.query.environmentId as string | undefined;
  const source = req.query.source as string | undefined;
  const days = parseInt((req.query.days as string) || '30', 10);

  const formAnalytics = await AnalyticsService.getFormAnalytics(formId, {
    days,
    environmentId,
    source,
  });

  if (!formAnalytics) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.FORM_NOT_FOUND, message: 'Form not found' },
    });
    return;
  }

  res.json({
    success: true,
    data: formAnalytics,
  });
});

/**
 * Alias: GET /api/v1/projects/:projectId/analytics/forms/:formId
 */
router.get('/projects/:projectId/analytics/forms/:formId', async (req: Request, res: Response) => {
  const formId = req.params.formId as string;
  const environmentId = req.query.environmentId as string | undefined;
  const source = req.query.source as string | undefined;
  const days = parseInt((req.query.days as string) || '30', 10);

  const formAnalytics = await AnalyticsService.getFormAnalytics(formId, {
    days,
    environmentId,
    source,
  });

  if (!formAnalytics) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.FORM_NOT_FOUND, message: 'Form not found' },
    });
    return;
  }

  res.json({
    success: true,
    data: formAnalytics,
  });
});

/**
 * POST /api/v1/projects/:projectId/forms/:formId/analyze
 * Triggers aggregate AI themes clustering & synthesis for a form
 */
router.post('/projects/:projectId/forms/:formId/analyze', async (req: Request, res: Response) => {
  const formId = req.params.formId as string;

  try {
    const insights = await AiAnalysisService.analyzeFormResponses(formId);
    if (!insights) {
      res.status(400).json({
        success: false,
        error: { code: ErrorCodes.INVALID_REQUEST, message: 'No responses available to analyze yet' },
      });
      return;
    }

    res.json({
      success: true,
      data: insights,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: ErrorCodes.INTERNAL_ERROR, message: err.message || 'Failed to generate form insights' },
    });
  }
});

export default router;
