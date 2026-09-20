import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { ErrorCodes } from '@feedbacklab/shared';

const router = Router();

/**
 * GET /api/v1/projects/:projectId/domains
 */
router.get('/projects/:projectId/domains', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const environmentId = req.query.environmentId as string | undefined;

  const where: any = { projectId };
  if (environmentId) where.environmentId = environmentId;

  const domains = await prisma.allowedDomain.findMany({
    where,
    include: {
      environment: { select: { name: true, slug: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    success: true,
    data: domains.map((d) => ({
      id: d.id,
      projectId: d.projectId,
      environmentId: d.environmentId,
      environmentName: d.environment.name,
      environmentSlug: d.environment.slug,
      domain: d.domain,
      isActive: d.isActive,
      createdAt: d.createdAt,
    })),
  });
});

/**
 * POST /api/v1/projects/:projectId/domains
 */
router.post('/projects/:projectId/domains', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const { environmentId, domain } = req.body;

  if (!environmentId || !domain) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'environmentId and domain are required.' },
    });
    return;
  }

  const cleanDomain = domain.trim();

  try {
    const created: any = await prisma.allowedDomain.create({
      data: {
        projectId,
        environmentId,
        domain: cleanDomain,
        isActive: true,
      },
      include: {
        environment: { select: { name: true, slug: true } },
      },
    });

    res.status(201).json({
      success: true,
      data: {
        id: created.id,
        projectId: created.projectId,
        environmentId: created.environmentId,
        environmentName: created.environment.name,
        domain: created.domain,
        isActive: created.isActive,
        createdAt: created.createdAt,
      },
    });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'Domain already exists for this environment' },
    });
  }
});

/**
 * DELETE /api/v1/domains/:domainId
 */
router.delete('/domains/:domainId', async (req: Request, res: Response) => {
  const domainId = req.params.domainId as string;

  try {
    await prisma.allowedDomain.delete({
      where: { id: domainId },
    });

    res.json({
      success: true,
      data: { id: domainId, deleted: true },
    });
  } catch {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'Domain record not found' },
    });
  }
});

export default router;
