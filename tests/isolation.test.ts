import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../apps/api/src/db';
import { createApp } from '../apps/api/src/app';
import type { Server } from 'http';

describe('Multi-Project & Multi-Environment Isolation', () => {
  let server: Server;
  let baseUrl: string;
  let projectAId: string;
  let projectBId: string;
  let envAId: string;
  let envBId: string;
  let formAId: string;
  let formBId: string;

  beforeAll(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://localhost:${addr.port}`;
        }
        resolve();
      });
    });

    const org = await prisma.organization.create({
      data: { name: 'Isolation Test Org', slug: `iso-org-${Date.now()}` },
    });

    // Project A
    const projA = await prisma.project.create({
      data: {
        organizationId: org.id,
        name: 'Project Alpha',
        slug: `proj-alpha-${Date.now()}`,
        environments: { create: [{ name: 'Development', slug: 'development' }] },
      },
      include: { environments: true },
    });
    projectAId = projA.id;
    envAId = projA.environments[0].id;

    // Project B
    const projB = await prisma.project.create({
      data: {
        organizationId: org.id,
        name: 'Project Beta',
        slug: `proj-beta-${Date.now()}`,
        environments: { create: [{ name: 'Development', slug: 'development' }] },
      },
      include: { environments: true },
    });
    projectBId = projB.id;
    envBId = projB.environments[0].id;

    // Create Form in Project A
    const formA = await prisma.form.create({
      data: {
        projectId: projectAId,
        environmentId: envAId,
        name: 'Alpha Feedback Form',
        slug: 'alpha-feedback',
      },
    });
    formAId = formA.id;

    // Create Form in Project B
    const formB = await prisma.form.create({
      data: {
        projectId: projectBId,
        environmentId: envBId,
        name: 'Beta Feedback Form',
        slug: 'beta-feedback',
      },
    });
    formBId = formB.id;
  });

  afterAll(async () => {
    if (server) server.close();
  });

  it('Project A forms query must not return Project B forms', async () => {
    const res = await fetch(`${baseUrl}/api/v1/projects/${projectAId}/forms`);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    const formIds = json.data.map((f: any) => f.id);
    expect(formIds).toContain(formAId);
    expect(formIds).not.toContain(formBId);
  });

  it('Project B forms query must not return Project A forms', async () => {
    const res = await fetch(`${baseUrl}/api/v1/projects/${projectBId}/forms`);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    const formIds = json.data.map((f: any) => f.id);
    expect(formIds).toContain(formBId);
    expect(formIds).not.toContain(formAId);
  });
});
