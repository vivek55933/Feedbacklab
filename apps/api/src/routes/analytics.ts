import { Router, Request, Response } from 'express';
import { AnalyticsService } from '../services/analyticsService';
import { AiAnalysisService } from '../services/aiAnalysisService';
import { SilentUsersService } from '../services/silentUsersService';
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

/**
 * GET /api/v1/projects/:projectId/analytics/silent-users
 * Computes Silent Users Intelligence with configurable event mappings and eligibility settings
 */
router.get('/projects/:projectId/analytics/silent-users', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const environmentId = req.query.environmentId as string;

  if (!environmentId) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'environmentId is required for silent users analytics' },
    });
    return;
  }

  try {
    const parseList = (raw: unknown): string[] | undefined => {
      if (typeof raw !== 'string' || !raw.trim()) return undefined;
      return raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    };

    const data = await SilentUsersService.getIntelligence(projectId, environmentId, {
      days: req.query.days ? parseInt(req.query.days as string, 10) : 30,
      website: (req.query.website as string) || undefined,
      segmentFilter: (req.query.segment as string) || undefined,
      activeTimeoutMinutes: req.query.activeTimeoutMinutes
        ? parseInt(req.query.activeTimeoutMinutes as string, 10)
        : 15,
      minSessionSeconds:
        req.query.minSessionSeconds !== undefined
          ? parseInt(req.query.minSessionSeconds as string, 10)
          : 15,
      minPageViews:
        req.query.minPageViews !== undefined
          ? parseInt(req.query.minPageViews as string, 10)
          : 2,
      frequencyCapDays:
        req.query.frequencyCapDays !== undefined
          ? parseInt(req.query.frequencyCapDays as string, 10)
          : 7,
      activeEvents: parseList(req.query.activeEvents),
      inviteEvents: parseList(req.query.inviteEvents),
      errorEvents: parseList(req.query.errorEvents),
    });

    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: ErrorCodes.INTERNAL_ERROR, message: err.message || 'Failed to compute silent users intelligence' },
    });
  }
});

/**
 * POST /api/v1/projects/:projectId/analytics/silent-users/analyze
 * Generates 3 explainable observations grounded strictly in actual Silent Users telemetry
 */
router.post('/projects/:projectId/analytics/silent-users/analyze', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const { environmentId, days, website, minSessionSeconds, minPageViews, frequencyCapDays, activeEvents, inviteEvents, errorEvents } =
    req.body || {};

  if (!environmentId) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'environmentId is required' },
    });
    return;
  }

  try {
    const result = await SilentUsersService.generateExplainableObservations(projectId, environmentId, {
      days,
      website,
      minSessionSeconds,
      minPageViews,
      frequencyCapDays,
      activeEvents,
      inviteEvents,
      errorEvents,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: ErrorCodes.INTERNAL_ERROR, message: err.message || 'Failed to synthesize silent user insights' },
    });
  }
});

/**
 * POST /api/v1/projects/:projectId/analytics/silent-users/campaigns
 * Creates a real targeted Feedback Form / Micro-Survey campaign for an underrepresented segment
 */
router.post('/projects/:projectId/analytics/silent-users/campaigns', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const {
    environmentId,
    name,
    slug,
    description,
    questionTitle,
    options,
    targetSegmentKey,
    targetSegmentLabel,
    triggerEvent,
    frequencyCapDays,
    baselineSnapshot,
  } = req.body || {};

  if (!environmentId || !name || !questionTitle) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.INVALID_REQUEST,
        message: 'environmentId, name, and questionTitle are required to create a campaign',
      },
    });
    return;
  }

  try {
    const created = await SilentUsersService.createCampaignForm(projectId, environmentId, {
      name,
      slug,
      description,
      questionTitle,
      options: Array.isArray(options) ? options : [],
      targetSegmentKey: targetSegmentKey || 'general',
      targetSegmentLabel: targetSegmentLabel || 'Target Segment',
      triggerEvent: triggerEvent || 'page_viewed',
      frequencyCapDays: frequencyCapDays || 7,
      baselineSnapshot,
    });

    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: ErrorCodes.INTERNAL_ERROR, message: err.message || 'Failed to create campaign' },
    });
  }
});

export default router;
