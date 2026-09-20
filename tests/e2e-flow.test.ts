import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createApp } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/db';
import type { Server } from 'http';

describe('FeedbackLab End-to-End System Flow', () => {
  let server: Server;
  let baseUrl: string;
  let testProjectId: string;
  let testEnvId: string;
  let publishableKey: string;
  let formId: string;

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

    // Seed test project in DB
    const org = await prisma.organization.create({
      data: { name: 'E2E Test Org', slug: `test-org-${Date.now()}` },
    });

    const project = await prisma.project.create({
      data: {
        organizationId: org.id,
        name: 'E2E Test Project',
        slug: `e2e-test-${Date.now()}`,
        environments: {
          create: [{ name: 'Development', slug: 'development' }],
        },
      },
      include: { environments: true },
    });

    testProjectId = project.id;
    testEnvId = project.environments[0].id;
    publishableKey = `pk_dev_test_${Date.now()}`;

    await prisma.sDKKey.create({
      data: {
        projectId: testProjectId,
        environmentId: testEnvId,
        keyType: 'publishable',
        key: publishableKey,
        name: 'Test Key',
      },
    });

    await prisma.allowedDomain.create({
      data: {
        projectId: testProjectId,
        environmentId: testEnvId,
        domain: 'http://localhost:3000',
      },
    });

    // Create Form
    const form = await prisma.form.create({
      data: {
        projectId: testProjectId,
        environmentId: testEnvId,
        name: 'E2E User Feedback',
        slug: 'e2e-feedback',
        shareId: `share-${Date.now()}`,
        questions: {
          create: [
            {
              type: 'rating',
              title: 'Satisfaction Rating',
              isRequired: true,
              orderIndex: 0,
            },
            {
              type: 'long_text',
              title: 'Detailed Notes',
              isRequired: false,
              orderIndex: 1,
            },
          ],
        },
      },
      include: { questions: true },
    });

    formId = form.id;
  });

  afterAll(async () => {
    if (server) {
      server.close();
    }
  });

  it('Step 1: Should validate publishable key and allowed origin', async () => {
    const res = await fetch(`${baseUrl}/api/v1/sdk/validate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FeedbackLab-Origin': 'http://localhost:3000',
      },
      body: JSON.stringify({
        publishableKey,
        origin: 'http://localhost:3000',
      }),
    });

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.projectId).toBe(testProjectId);
  });

  it('Step 2: Should reject invalid origin with SDK_ORIGIN_NOT_ALLOWED', async () => {
    const res = await fetch(`${baseUrl}/api/v1/sdk/validate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FeedbackLab-Origin': 'https://malicious-website.com',
      },
      body: JSON.stringify({
        publishableKey,
        origin: 'https://malicious-website.com',
      }),
    });

    const json = await res.json();
    expect(res.status).toBe(403);
    expect(json.success).toBe(false);
    expect(json.error.code).toBe('SDK_ORIGIN_NOT_ALLOWED');
  });

  it('Step 3: Should establish user session', async () => {
    const res = await fetch(`${baseUrl}/api/v1/sdk/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FeedbackLab-Origin': 'http://localhost:3000',
      },
      body: JSON.stringify({
        publishableKey,
        anonymousId: 'anon_e2e_test_123',
        origin: 'http://localhost:3000',
      }),
    });

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.sessionId).toBeDefined();
  });

  it('Step 4: Should track custom event telemetry', async () => {
    const res = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FeedbackLab-Origin': 'http://localhost:3000',
      },
      body: JSON.stringify({
        publishableKey,
        anonymousId: 'anon_e2e_test_123',
        eventName: 'button_clicked',
        properties: { button: 'cta_pricing', timeOnPage: 45 },
        origin: 'http://localhost:3000',
      }),
    });

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.eventId).toBeDefined();
  });

  it('Step 5: Should submit feedback response and calculate real analytics', async () => {
    const form = await prisma.form.findUnique({
      where: { id: formId },
      include: { questions: true },
    });

    const ratingQ = form?.questions.find((q) => q.type === 'rating')!;
    const textQ = form?.questions.find((q) => q.type === 'long_text')!;

    const res = await fetch(`${baseUrl}/api/v1/responses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FeedbackLab-Origin': 'http://localhost:3000',
      },
      body: JSON.stringify({
        publishableKey,
        formId,
        anonymousId: 'anon_e2e_test_123',
        source: 'sdk',
        origin: 'http://localhost:3000',
        context: { page: '/pricing', plan: 'pro' },
        answers: [
          { questionId: ratingQ.id, value: 5 },
          { questionId: textQ.id, value: 'Outstanding developer experience!' },
        ],
      }),
    });

    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.success).toBe(true);
    expect(json.data.responseId).toBeDefined();

    // Verify Analytics overview reflects this real submission
    const analyticsRes = await fetch(
      `${baseUrl}/api/v1/projects/${testProjectId}/analytics/overview?environmentId=${testEnvId}`
    );
    const analyticsJson = await analyticsRes.json();
    expect(analyticsRes.status).toBe(200);
    expect(analyticsJson.data.totalResponses).toBeGreaterThanOrEqual(1);
    expect(analyticsJson.data.averageRating).toBe(5);
  });
});
