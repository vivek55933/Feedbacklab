import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createApp } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/db';
import type { Server } from 'http';

describe('Response Intelligence & Form Analytics Tests', () => {
  let server: Server;
  let baseUrl: string;
  let testProjectId: string;
  let testEnvId: string;
  let publishableKey: string;
  let testFormId: string;
  let testResponseId: string;
  let ratingQId: string;
  let npsQId: string;
  let textQId: string;
  let choiceQId: string;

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

    // Seed test org & project
    const org = await prisma.organization.create({
      data: { name: 'Intelligence Org', slug: `intel-org-${Date.now()}` },
    });

    const project = await prisma.project.create({
      data: {
        organizationId: org.id,
        name: 'Intelligence Project',
        slug: `intel-proj-${Date.now()}`,
        environments: {
          create: [{ name: 'Production', slug: 'production' }],
        },
      },
      include: { environments: true },
    });

    testProjectId = project.id;
    testEnvId = project.environments[0].id;
    publishableKey = `pk_live_test_${Date.now()}`;

    await prisma.sDKKey.create({
      data: {
        projectId: testProjectId,
        environmentId: testEnvId,
        keyType: 'publishable',
        key: publishableKey,
        name: 'Live Key',
      },
    });

    await prisma.allowedDomain.create({
      data: {
        projectId: testProjectId,
        environmentId: testEnvId,
        domain: 'http://localhost:3000',
      },
    });

    // Create a multi-question generic form
    const form = await prisma.form.create({
      data: {
        projectId: testProjectId,
        environmentId: testEnvId,
        name: 'Product Feedback v2',
        slug: 'product-feedback-v2',
        shareId: `share-intel-${Date.now()}`,
        questions: {
          create: [
            {
              type: 'rating',
              title: 'Overall Satisfaction',
              isRequired: true,
              orderIndex: 0,
            },
            {
              type: 'nps',
              title: 'Likelihood to Recommend',
              isRequired: true,
              orderIndex: 1,
            },
            {
              type: 'multiple_choice',
              title: 'Friction Areas',
              options: JSON.stringify(['Performance', 'Checkout', 'UI Design']),
              isRequired: false,
              orderIndex: 2,
            },
            {
              type: 'long_text',
              title: 'Detailed Feedback',
              isRequired: false,
              orderIndex: 3,
            },
          ],
        },
      },
      include: { questions: true },
    });

    testFormId = form.id;
    ratingQId = form.questions.find((q) => q.type === 'rating')!.id;
    npsQId = form.questions.find((q) => q.type === 'nps')!.id;
    choiceQId = form.questions.find((q) => q.type === 'multiple_choice')!.id;
    textQId = form.questions.find((q) => q.type === 'long_text')!.id;
  });

  afterAll(async () => {
    if (server) {
      server.close();
    }
  });

  it('1. Empty Form Analytics should return truthful 0 responses and empty states', async () => {
    const res = await fetch(`${baseUrl}/api/v1/projects/${testProjectId}/forms/${testFormId}/analytics`);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.kpis.totalResponses).toBe(0);
    expect(json.data.kpis.averageRating).toBe(0);
    expect(json.data.kpis.completionRate).toBe(0);
    expect(json.data.questionsAnalytics.length).toBe(4);
  });

  it('2. Submitting responses should create real database records and session telemetry', async () => {
    // Create session
    const sessRes = await fetch(`${baseUrl}/api/v1/sdk/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FeedbackLab-Origin': 'http://localhost:3000',
      },
      body: JSON.stringify({
        publishableKey,
        anonymousId: 'anon_user_alpha',
        origin: 'http://localhost:3000',
      }),
    });
    const sessJson = await sessRes.json();
    const sessionId = sessJson.data.sessionId;

    // Send preceding page_viewed event
    await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FeedbackLab-Origin': 'http://localhost:3000',
      },
      body: JSON.stringify({
        publishableKey,
        sessionId,
        anonymousId: 'anon_user_alpha',
        eventName: 'page_viewed',
        properties: { route: '/pricing', duration_ms: 1200 },
        origin: 'http://localhost:3000',
      }),
    });

    // Submit Response 1: Rating 5, NPS 10, Choice ['Performance', 'Checkout'], Text
    const submitRes = await fetch(`${baseUrl}/api/v1/responses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FeedbackLab-Origin': 'http://localhost:3000',
      },
      body: JSON.stringify({
        publishableKey,
        formId: testFormId,
        sessionId,
        anonymousId: 'anon_user_alpha',
        source: 'sdk',
        origin: 'http://localhost:3000',
        context: { page: '/pricing', plan: 'enterprise', user_role: 'admin' },
        answers: [
          { questionId: ratingQId, value: 5 },
          { questionId: npsQId, value: 10 },
          { questionId: choiceQId, value: ['Performance', 'Checkout'] },
          { questionId: textQId, value: 'Super smooth experience, but checkout redirect could be faster.' },
        ],
      }),
    });

    const submitJson = await submitRes.json();
    expect(submitRes.status).toBe(201);
    expect(submitJson.success).toBe(true);
    testResponseId = submitJson.data.responseId;

    // Submit Response 2: Rating 4, NPS 8
    await fetch(`${baseUrl}/api/v1/responses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FeedbackLab-Origin': 'http://localhost:3000',
      },
      body: JSON.stringify({
        publishableKey,
        formId: testFormId,
        anonymousId: 'anon_user_beta',
        source: 'sdk',
        origin: 'http://localhost:3000',
        context: { page: '/dashboard', plan: 'starter' },
        answers: [
          { questionId: ratingQId, value: 4 },
          { questionId: npsQId, value: 8 },
        ],
      }),
    });
  });

  it('3. GET /api/v1/responses/:responseId should return full Response Intelligence with real baseline comparisons', async () => {
    const res = await fetch(`${baseUrl}/api/v1/responses/${testResponseId}`);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    const d = json.data;

    expect(d.id).toBe(testResponseId);
    expect(d.form.name).toBe('Product Feedback v2');
    expect(d.context.plan).toBe('enterprise');
    expect(d.answers.length).toBe(4);

    // Verify benchmark calculations
    expect(d.benchmarks.totalFormResponses).toBe(2);
    // Rating average is (100% + 80%) / 2 = 90% or (5 + 4)/2 = 4.5
    expect(d.benchmarks.score.avgScore).toBeDefined();
    expect(d.sessionEvents.length).toBeGreaterThanOrEqual(1);
    expect(d.sessionEvents.some((e: any) => e.eventName === 'page_viewed')).toBe(true);
  });

  it('4. PATCH /api/v1/responses/:responseId/status should update review status', async () => {
    const res = await fetch(`${baseUrl}/api/v1/responses/${testResponseId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewStatus: 'triaged' }),
    });

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.data.reviewStatus).toBe('triaged');

    // Verify persisted in DB
    const check = await prisma.response.findUnique({ where: { id: testResponseId } });
    expect(check?.reviewStatus).toBe('triaged');
  });

  it('5. POST /api/v1/responses/:responseId/analyze should execute real AI synthesis', async () => {
    const res = await fetch(`${baseUrl}/api/v1/responses/${testResponseId}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.sentiment).toBeDefined();
    expect(json.data.summary).toBeDefined();
    expect(json.data.confidence).toBeGreaterThan(50);
  });

  it('6. Form Analytics should calculate 100% real distributions from DB', async () => {
    const res = await fetch(`${baseUrl}/api/v1/projects/${testProjectId}/forms/${testFormId}/analytics`);
    const json = await res.json();

    expect(res.status).toBe(200);
    const d = json.data;

    expect(d.kpis.totalResponses).toBe(2);
    expect(d.kpis.averageRating).toBe(4.5); // (5 + 4) / 2 = 4.5
    expect(d.kpis.npsScore).toBe(50); // 1 Promoter (10), 1 Passive (8) -> 50% - 0% = 50

    // Rating question distribution
    const ratingStats = d.questionsAnalytics.find((q: any) => q.type === 'rating');
    expect(ratingStats.summary.distribution[5]).toBe(1);
    expect(ratingStats.summary.distribution[4]).toBe(1);
    expect(ratingStats.summary.distribution[1]).toBe(0);

    // Multi-choice question distribution
    const choiceStats = d.questionsAnalytics.find((q: any) => q.type === 'multiple_choice');
    expect(choiceStats.summary.distribution['Performance']).toBe(1);
    expect(choiceStats.summary.distribution['Checkout']).toBe(1);

    // Funnel & Timeline
    expect(d.funnel.length).toBe(4);
    expect(d.timeline.length).toBe(30);
  });
});
