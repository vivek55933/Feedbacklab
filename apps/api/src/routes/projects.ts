import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { ErrorCodes } from '@feedbacklab/shared';
import crypto from 'crypto';

const router = Router();

/**
 * GET /api/v1/organizations
 */
router.get('/organizations', async (req: Request, res: Response) => {
  const orgs = await prisma.organization.findMany({
    include: {
      projects: {
        include: {
          environments: true,
          _count: {
            select: { forms: true, responses: true, events: true },
          },
        },
      },
    },
  });

  res.json({
    success: true,
    data: orgs,
  });
});

/**
 * GET /api/v1/projects
 */
router.get('/projects', async (req: Request, res: Response) => {
  const projects = await prisma.project.findMany({
    include: {
      organization: true,
      environments: {
        include: {
          sdkKeys: true,
          _count: {
            select: { forms: true, responses: true, events: true },
          },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  res.json({
    success: true,
    data: projects,
  });
});

/**
 * POST /api/v1/projects
 * Create a new Project with default Development, Testing, Production environments and SDK Keys
 */
router.post('/projects', async (req: Request, res: Response) => {
  const { organizationId, name, description } = req.body;

  if (!name) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'Project name is required' },
    });
    return;
  }

  // Find or use first organization
  let orgId = organizationId;
  if (!orgId) {
    let defaultOrg = await prisma.organization.findFirst();
    if (!defaultOrg) {
      defaultOrg = await prisma.organization.create({
        data: { name: 'Acme Technologies', slug: 'acme' },
      });
    }
    orgId = defaultOrg.id;
  }

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

  const project = await prisma.project.create({
    data: {
      organizationId: orgId,
      name,
      slug,
      description: description || null,
      environments: {
        create: [
          { name: 'Development', slug: 'development' },
          { name: 'Testing', slug: 'testing' },
          { name: 'Production', slug: 'production' },
        ],
      },
    },
    include: { environments: true },
  });

  // Generate publishable & secret keys for each environment
  for (const env of project.environments) {
    const envPrefix = env.slug === 'production' ? 'live' : env.slug === 'testing' ? 'test' : 'dev';
    const pubKey = `pk_${envPrefix}_${crypto.randomBytes(12).toString('hex')}`;
    const secKey = `sk_${envPrefix}_${crypto.randomBytes(16).toString('hex')}`;

    await prisma.sDKKey.createMany({
      data: [
        {
          projectId: project.id,
          environmentId: env.id,
          keyType: 'publishable',
          key: pubKey,
          name: `${env.name} Publishable Key`,
        },
        {
          projectId: project.id,
          environmentId: env.id,
          keyType: 'secret',
          key: secKey,
          name: `${env.name} Secret Key`,
        },
      ],
    });

    // Default localhost allowed domain in dev and test
    if (env.slug === 'development' || env.slug === 'testing') {
      await prisma.allowedDomain.createMany({
        data: [
          { projectId: project.id, environmentId: env.id, domain: 'http://localhost:3000' },
          { projectId: project.id, environmentId: env.id, domain: 'http://localhost:5173' },
          { projectId: project.id, environmentId: env.id, domain: 'http://127.0.0.1:3000' },
        ],
      });
    }
  }

  const result = await prisma.project.findUnique({
    where: { id: project.id },
    include: {
      environments: {
        include: { sdkKeys: true, allowedDomains: true },
      },
    },
  });

  res.status(201).json({
    success: true,
    data: result,
  });
});

/**
 * GET /api/v1/projects/:projectId/keys
 */
router.get('/projects/:projectId/keys', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const environmentId = req.query.environmentId as string | undefined;

  const where: any = { projectId };
  if (environmentId) where.environmentId = environmentId;

  const keys = await prisma.sDKKey.findMany({
    where,
    include: {
      environment: { select: { name: true, slug: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    success: true,
    data: keys.map((k) => ({
      id: k.id,
      projectId: k.projectId,
      environmentId: k.environmentId,
      environmentName: k.environment.name,
      environmentSlug: k.environment.slug,
      keyType: k.keyType,
      key: k.key,
      name: k.name,
      lastUsedAt: k.lastUsedAt,
      createdAt: k.createdAt,
    })),
  });
});

/**
 * POST /api/v1/projects/:projectId/keys
 */
router.post('/projects/:projectId/keys', async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const { environmentId, keyType = 'publishable', name } = req.body;

  if (!environmentId) {
    res.status(400).json({
      success: false,
      error: { code: ErrorCodes.INVALID_REQUEST, message: 'environmentId is required' },
    });
    return;
  }

  const env = await prisma.environment.findUnique({ where: { id: environmentId } });
  if (!env) {
    res.status(404).json({
      success: false,
      error: { code: ErrorCodes.ENVIRONMENT_NOT_FOUND, message: 'Environment not found' },
    });
    return;
  }

  const prefix = keyType === 'secret' ? 'sk' : 'pk';
  const envPrefix = env.slug === 'production' ? 'live' : env.slug === 'testing' ? 'test' : 'dev';
  const generatedKey = `${prefix}_${envPrefix}_${crypto.randomBytes(12).toString('hex')}`;

  const created = await prisma.sDKKey.create({
    data: {
      projectId,
      environmentId,
      keyType,
      key: generatedKey,
      name: name || `${env.name} Key`,
    },
    include: { environment: true },
  });

  res.status(201).json({
    success: true,
    data: created,
  });
});

export default router;
