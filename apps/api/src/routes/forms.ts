import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { validateSdkKeyAndOrigin } from '../middleware/auth';
import { WebhookService } from '../services/webhookService';
import { ErrorCodes, WebhookEvents, FormDto, FormQuestionDto } from '@feedbacklab/shared';
import crypto from 'crypto';

const router = Router();

function formatFormDto(form: any): FormDto {
  let parsedTheme = {};
  let parsedSettings = {};
  try {
    parsedTheme = typeof form.theme === 'string' ? JSON.parse(form.theme) : form.theme;
  } catch {}
  try {
    parsedSettings = typeof form.settings === 'string' ? JSON.parse(form.settings) : form.settings;
  } catch {}

  const questions: FormQuestionDto[] = (form.questions || []).map((q: any) => {
    let parsedOptions: string[] = [];
    let parsedQSettings: any = {};
    try {
      parsedOptions = typeof q.options === 'string' ? JSON.parse(q.options) : q.options;
    } catch {}
    try {
      parsedQSettings = typeof q.settings === 'string' ? JSON.parse(q.settings) : q.settings;
    } catch {}

    return {
      id: q.id,
      formId: q.formId,
      type: q.type,
      title: q.title,
      description: q.description,
      isRequired: q.isRequired,
      orderIndex: q.orderIndex,
      options: parsedOptions,
      settings: parsedQSettings,
    };
  });

  return {
    id: form.id,
    projectId: form.projectId,
    environmentId: form.environmentId,
    name: form.name,
    slug: form.slug,
    shareId: form.shareId,
    description: form.description,
    status: form.status,
    theme: parsedTheme,
    settings: parsedSettings,
    questions,
    createdAt: form.createdAt.toISOString(),
    updatedAt: form.updatedAt.toISOString(),
  };
}

/**
 * GET /api/v1/projects/:projectId/forms
 * List all forms for a project & environment
 */
router.get('/projects/:projectId/forms', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const environmentId = req.query.environmentId as string | undefined;
  const status = req.query.status as string | undefined;

  const where: any = { projectId };
  if (environmentId) where.environmentId = environmentId as string;
  if (status) where.status = status as string;

  const forms = await prisma.form.findMany({
    where,
    include: {
      questions: { orderBy: { orderIndex: 'asc' } },
      environment: { select: { name: true, slug: true } },
      _count: { select: { responses: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const formatted = forms.map((f) => ({
    ...formatFormDto(f),
    environmentName: f.environment.name,
    environmentSlug: f.environment.slug,
    responseCount: f._count.responses,
  }));

  res.json({
    success: true,
    data: formatted,
  });
});

/**
 * GET /api/v1/forms/:shareId/public
 * Unauthenticated public share link retrieval
 */
router.get('/forms/:shareId/public', async (req: Request, res: Response) => {
  const shareId = req.params.shareId as string;

  const form = await prisma.form.findFirst({
    where: {
      OR: [{ shareId }, { id: shareId }],
    },
    include: {
      questions: { orderBy: { orderIndex: 'asc' } },
      project: { select: { name: true } },
    },
  });

  if (!form) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.FORM_NOT_FOUND, message: 'Form not found or link is invalid' },
    });
    return;
  }

  if (form.status !== 'active') {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.FORM_INACTIVE, message: 'This feedback form is currently inactive.' },
    });
    return;
  }

  res.json({
    success: true,
    data: formatFormDto(form),
  });
});

/**
 * GET /api/v1/forms/:formId
 * SDK retrieval with publishable key and origin check
 */
router.get('/forms/:formId', async (req: Request, res: Response) => {
  const formId = req.params.formId as string;
  const publishableKey = (req.query.key as string) || (req.headers['x-feedbacklab-key'] as string);
  const origin =
    (req.headers['x-feedbacklab-origin'] as string) ||
    (req.headers['origin'] as string) ||
    (req.headers['referer'] as string) ||
    'http://localhost';

  if (!publishableKey) {
    res.status(401).json({
      success: false,
      error: { code: ErrorCodes.INVALID_API_KEY, message: 'Publishable key is required' },
    });
    return;
  }

  const authResult = await validateSdkKeyAndOrigin(publishableKey, origin);
  if (!authResult.valid || !authResult.context) {
    res.status(authResult.error?.code === ErrorCodes.SDK_ORIGIN_NOT_ALLOWED ? 403 : 401).json({
      success: false,
      error: authResult.error,
    });
    return;
  }

  const { projectId, environmentId } = authResult.context;

  const form = await prisma.form.findFirst({
    where: {
      projectId,
      environmentId,
      OR: [{ id: formId }, { slug: formId }],
    },
    include: {
      questions: { orderBy: { orderIndex: 'asc' } },
    },
  });

  if (!form) {
    res.status(404).json({
      success: false,
      error: {
        code: ErrorCodes.FORM_NOT_FOUND,
        message: `Form "${formId}" not found for this project & environment.`,
      },
    });
    return;
  }

  if (form.status !== 'active') {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.FORM_INACTIVE, message: 'This form is currently inactive.' },
    });
    return;
  }

  res.json({
    success: true,
    data: formatFormDto(form),
  });
});

/**
 * POST /api/v1/forms
 * Create a new form
 */
router.post('/forms', async (req: Request, res: Response) => {
  const {
    projectId,
    environmentId,
    name,
    slug,
    description,
    status = 'active',
    theme,
    settings,
    questions = [],
  } = req.body;

  if (!projectId || !environmentId || !name) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'projectId, environmentId, and name are required.' },
    });
    return;
  }

  const finalSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const shareId = crypto.randomUUID();

  // Create form with nested questions
  const form = await prisma.form.create({
    data: {
      projectId,
      environmentId,
      name,
      slug: finalSlug,
      shareId,
      description: description || null,
      status,
      theme: typeof theme === 'object' ? JSON.stringify(theme) : '{"primaryColor":"#6366f1"}',
      settings: typeof settings === 'object' ? JSON.stringify(settings) : '{"allowMultipleResponses":true,"showBranding":true}',
      questions: {
        create: questions.map((q: any, idx: number) => ({
          type: q.type,
          title: q.title,
          description: q.description || null,
          isRequired: Boolean(q.isRequired),
          orderIndex: q.orderIndex !== undefined ? q.orderIndex : idx,
          options: typeof q.options === 'object' ? JSON.stringify(q.options) : '[]',
          settings: typeof q.settings === 'object' ? JSON.stringify(q.settings) : '{}',
        })),
      },
    },
    include: {
      questions: { orderBy: { orderIndex: 'asc' } },
    },
  });

  // Webhook event
  WebhookService.dispatch(projectId, environmentId, WebhookEvents.FORM_UPDATED, {
    action: 'created',
    formId: form.id,
    name: form.name,
    slug: form.slug,
  });

  res.status(201).json({
    success: true,
    data: formatFormDto(form),
  });
});

/**
 * PUT /api/v1/forms/:formId
 * Update form metadata and questions
 */
router.put('/forms/:formId', async (req: Request, res: Response) => {
  const formId = req.params.formId as string;
  const { name, slug, description, status, theme, settings, questions } = req.body;

  const existing = await prisma.form.findUnique({
    where: { id: formId },
  });

  if (!existing) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.FORM_NOT_FOUND, message: 'Form not found' },
    });
    return;
  }

  const updateData: any = {};
  if (name !== undefined) updateData.name = name;
  if (slug !== undefined) updateData.slug = slug;
  if (description !== undefined) updateData.description = description;
  if (status !== undefined) updateData.status = status;
  if (theme !== undefined) updateData.theme = typeof theme === 'object' ? JSON.stringify(theme) : theme;
  if (settings !== undefined) updateData.settings = typeof settings === 'object' ? JSON.stringify(settings) : settings;

  // If questions are provided, replace them
  if (Array.isArray(questions)) {
    await prisma.formQuestion.deleteMany({
      where: { formId },
    });

    await prisma.formQuestion.createMany({
      data: questions.map((q: any, idx: number) => ({
        formId,
        type: q.type,
        title: q.title,
        description: q.description || null,
        isRequired: Boolean(q.isRequired),
        orderIndex: q.orderIndex !== undefined ? q.orderIndex : idx,
        options: typeof q.options === 'object' ? JSON.stringify(q.options) : '[]',
        settings: typeof q.settings === 'object' ? JSON.stringify(q.settings) : '{}',
      })),
    });
  }

  const updated = await prisma.form.update({
    where: { id: formId },
    data: updateData,
    include: {
      questions: { orderBy: { orderIndex: 'asc' } },
    },
  });

  WebhookService.dispatch(updated.projectId, updated.environmentId, WebhookEvents.FORM_UPDATED, {
    action: 'updated',
    formId: updated.id,
    name: updated.name,
  });

  res.json({
    success: true,
    data: formatFormDto(updated),
  });
});

/**
 * DELETE /api/v1/forms/:formId
 */
router.delete('/forms/:formId', async (req: Request, res: Response) => {
  const formId = req.params.formId as string;

  const existing = await prisma.form.findUnique({
    where: { id: formId },
  });

  if (!existing) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.FORM_NOT_FOUND, message: 'Form not found' },
    });
    return;
  }

  await prisma.form.delete({
    where: { id: formId },
  });

  res.json({
    success: true,
    data: { id: formId, deleted: true },
  });
});

export default router;
