import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { createApp } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/db';
import type { Server } from 'http';

describe('Unified AI Conversational Follow-Up Across Encatch Platform', () => {
  let server: Server;
  let baseUrl: string;
  let orgId: string;
  let projectId: string;
  let envId: string;
  let pubKey: string;
  let aiForm: any;
  let staticForm: any;
  let ratingQ: any;
  let npsQ: any;
  let csatQ: any;
  let textQ: any;
  let staticTextQ: any;

  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  function mockLlm(queue: Array<object | Error>) {
    process.env.AI_PROVIDER = 'openai';
    process.env.AI_API_KEY = 'test-unified-key-123456';
    process.env.AI_BASE_URL = 'https://mock-llm.internal/v1';
    process.env.AI_MODEL = 'mock-gpt-4o-mini';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith('https://mock-llm.internal/v1/chat/completions')) {
        const next = queue.shift();
        if (next instanceof Error) throw next;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(next || {}) } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(input, init);
    }) as typeof fetch;
  }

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
      data: { name: 'Unified AI Org', slug: `unified-ai-${Date.now()}` },
    });
    orgId = org.id;

    const project = await prisma.project.create({
      data: {
        organizationId: orgId,
        name: 'Unified AI Project',
        slug: `unified-proj-${Date.now()}`,
        environments: { create: [{ name: 'Development', slug: 'development' }] },
      },
      include: { environments: true },
    });
    projectId = project.id;
    envId = project.environments[0].id;
    pubKey = `pk_dev_unified_${Date.now()}`;

    await prisma.sDKKey.create({
      data: { projectId, environmentId: envId, keyType: 'publishable', key: pubKey, name: 'Unified PK' },
    });

    aiForm = await prisma.form.create({
      data: {
        projectId,
        environmentId: envId,
        name: 'Unified AI Campaign',
        slug: 'unified-ai-campaign',
        shareId: `share-unified-ai-${Date.now()}`,
        settings: JSON.stringify({
          aiFollowUpEnabled: true,
          aiMaxFollowUps: 1,
          aiFollowUpBehavior: 'smart',
          aiLanguage: 'English',
          aiObjective: 'Understand rating, NPS, CSAT, and text feedback drivers.',
        }),
        questions: {
          create: [
            { type: 'rating', title: 'How would you rate your experience?', orderIndex: 0 },
            { type: 'nps', title: 'How likely are you to recommend our product?', orderIndex: 1 },
            {
              type: 'single_choice',
              title: 'How satisfied are you with our support?',
              options: JSON.stringify(['Very satisfied', 'Neutral', 'Very dissatisfied']),
              orderIndex: 2,
            },
            { type: 'long_text', title: 'What problems did you experience?', orderIndex: 3 },
          ],
        },
      },
      include: { questions: true },
    });

    ratingQ = aiForm.questions.find((q: any) => q.type === 'rating');
    npsQ = aiForm.questions.find((q: any) => q.type === 'nps');
    csatQ = aiForm.questions.find((q: any) => q.type === 'single_choice');
    textQ = aiForm.questions.find((q: any) => q.type === 'long_text');

    staticForm = await prisma.form.create({
      data: {
        projectId,
        environmentId: envId,
        name: 'Classic Static Form',
        slug: 'classic-static-form',
        shareId: `share-static-${Date.now()}`,
        settings: JSON.stringify({ aiFollowUpEnabled: false }),
        questions: {
          create: [{ type: 'short_text', title: 'Quick note', orderIndex: 0 }],
        },
      },
      include: { questions: true },
    });
    staticTextQ = staticForm.questions[0];
  });

  afterAll(async () => {
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
    if (server) server.close();
    if (orgId) await prisma.organization.delete({ where: { id: orgId } });
  });

  beforeEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('1. Vague text feedback triggers contextual follow-up and enriches the existing Response record', async () => {
    mockLlm([
      {
        needsFollowUp: true,
        reason: 'Missing which section of the application is slow.',
        followUpQuestion: 'Which section of the application was running slowly?',
        category: 'Performance',
        sentiment: 'Negative',
        actionability: 'Low',
        confidence: 0.93,
      },
      {
        summary: 'User experienced slow performance specifically on the analytics dashboard.',
        category: 'Performance',
        sentiment: 'Negative',
        actionability: 'High',
        confidence: 0.95,
      },
    ]);

    const subRes = await originalFetch(`${baseUrl}/api/v1/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost:3000' },
      body: JSON.stringify({
        publishableKey: pubKey,
        formId: aiForm.id,
        source: 'sdk',
        answers: [{ questionId: textQ.id, value: 'The application is very slow.' }],
      }),
    });
    const subJson = await subRes.json();

    expect(subRes.status).toBe(201);
    expect(subJson.data.isComplete).toBe(false);
    expect(subJson.data.aiFollowUp.triggered).toBe(true);
    expect(subJson.data.aiFollowUp.followUpQuestion).toBe('Which section of the application was running slowly?');

    const ansRes = await originalFetch(`${baseUrl}/api/v1/responses/${subJson.data.responseId}/follow-up`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Key': pubKey },
      body: JSON.stringify({
        followUpToken: subJson.data.followUpToken,
        answer: 'The analytics dashboard takes 8 seconds to load.',
      }),
    });
    const ansJson = await ansRes.json();
    expect(ansRes.status).toBe(200);
    expect(ansJson.data.isComplete).toBe(true);
    expect(ansJson.data.aiFollowUp.status).toBe('completed');
    expect(ansJson.data.aiFollowUp.analysis.actionability).toBe('High');

    // Verify stored inside existing Response Inspector endpoint
    const inspectRes = await originalFetch(`${baseUrl}/api/v1/responses/${subJson.data.responseId}`);
    const inspectJson = await inspectRes.json();
    expect(inspectJson.data.aiFollowUp.enabled).toBe(true);
    expect(inspectJson.data.aiFollowUp.questions[0].answer).toBe('The analytics dashboard takes 8 seconds to load.');
  });

  it('2-4. Rating (2/5), NPS (4/10), and CSAT (Very dissatisfied) each trigger context-aware follow-up', async () => {
    const cases = [
      {
        answer: [{ questionId: ratingQ.id, value: 2 }],
        question: 'What was the main reason for giving this experience a low rating?',
        category: 'User Experience',
      },
      {
        answer: [{ questionId: npsQ.id, value: 4 }],
        question: 'What is the biggest improvement that would make you more likely to recommend us?',
        category: 'NPS Detractor',
      },
      {
        answer: [{ questionId: csatQ.id, value: 'Very dissatisfied' }],
        question: 'Was the issue related to the response time, the solution provided, or something else?',
        category: 'Customer Support',
      },
    ];

    for (const c of cases) {
      mockLlm([
        {
          needsFollowUp: true,
          reason: 'Low score without explanation.',
          followUpQuestion: c.question,
          category: c.category,
          sentiment: 'Negative',
          actionability: 'Low',
          confidence: 0.94,
        },
      ]);

      const res = await originalFetch(`${baseUrl}/api/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost:3000' },
        body: JSON.stringify({
          publishableKey: pubKey,
          formId: aiForm.slug,
          source: 'sdk',
          answers: c.answer,
        }),
      });
      const json = await res.json();
      expect(res.status).toBe(201);
      expect(json.data.aiFollowUp.triggered).toBe(true);
      expect(json.data.aiFollowUp.followUpQuestion).toBe(c.question);
    }
  });

  it('5-6. Specific actionable and positive feedback skip unnecessary follow-ups', async () => {
    mockLlm([
      {
        needsFollowUp: false,
        reason: 'Already actionable bug report.',
        followUpQuestion: null,
        category: 'Bug',
        sentiment: 'Negative',
        actionability: 'High',
        confidence: 0.96,
        summary: 'Login page crashes when clicking Sign In.',
      },
      {
        needsFollowUp: false,
        reason: 'General positive praise.',
        followUpQuestion: null,
        category: 'Positive Feedback',
        sentiment: 'Positive',
        actionability: 'Low',
        confidence: 0.97,
        summary: 'User finds the application excellent.',
      },
    ]);

    for (const text of [
      'The login page crashes whenever I click the Sign In button.',
      'The application is excellent.',
    ]) {
      const res = await originalFetch(`${baseUrl}/api/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost:3000' },
        body: JSON.stringify({
          publishableKey: pubKey,
          formId: aiForm.id,
          source: 'sdk',
          answers: [{ questionId: textQ.id, value: text }],
        }),
      });
      const json = await res.json();
      expect(res.status).toBe(201);
      expect(json.data.isComplete).toBe(true);
      expect(json.data.aiFollowUp.triggered).toBe(false);
      expect(json.data.aiFollowUp.followUpQuestion).toBeNull();
    }
  });

  it('7. Campaign with AI follow-up disabled retains original behavior without calling AI', async () => {
    const res = await originalFetch(`${baseUrl}/api/v1/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost:3000' },
      body: JSON.stringify({
        publishableKey: pubKey,
        formId: staticForm.id,
        source: 'sdk',
        answers: [{ questionId: staticTextQ.id, value: 'It is slow.' }],
      }),
    });
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.data.isComplete).toBe(true);
    expect(json.data.aiFollowUp.enabled).toBe(false);
    expect(json.data.aiFollowUp.triggered).toBe(false);
    expect(json.data.aiFollowUp.status).toBe('none');
  });

  it('8. Users can skip follow-up questions while preserving original feedback', async () => {
    mockLlm([
      {
        needsFollowUp: true,
        reason: 'Low rating needs context.',
        followUpQuestion: 'What caused the low rating?',
        category: 'Experience',
        sentiment: 'Negative',
        actionability: 'Low',
        confidence: 0.9,
      },
    ]);

    const subRes = await originalFetch(`${baseUrl}/api/v1/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost:3000' },
      body: JSON.stringify({
        shareId: aiForm.shareId,
        source: 'public_link',
        answers: [{ questionId: ratingQ.id, value: 1 }],
      }),
    });
    const subJson = await subRes.json();

    const skipRes = await originalFetch(`${baseUrl}/api/v1/responses/${subJson.data.responseId}/follow-up/skip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ followUpToken: subJson.data.followUpToken }),
    });
    const skipJson = await skipRes.json();
    expect(skipRes.status).toBe(200);
    expect(skipJson.data.isComplete).toBe(true);
    expect(skipJson.data.aiFollowUp.status).toBe('skipped');
  });

  it('9. AI provider failure does NOT block original feedback submission', async () => {
    mockLlm([new Error('AI outage')]);

    const res = await originalFetch(`${baseUrl}/api/v1/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost:3000' },
      body: JSON.stringify({
        publishableKey: pubKey,
        formId: aiForm.id,
        source: 'sdk',
        answers: [{ questionId: textQ.id, value: 'Checkout broke.' }],
      }),
    });
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.data.isComplete).toBe(true);
    expect(json.data.aiFollowUp.status).toBe('failed');
    expect(json.data.aiFollowUp.aiStatus).toBe('unavailable');
    expect(json.data.aiFollowUp.followUpQuestion).toBeNull();
  });

  it('10-12. Unified Overview & Form Analytics include real enriched AI follow-up metrics', async () => {
    const overviewRes = await originalFetch(
      `${baseUrl}/api/v1/projects/${projectId}/analytics/overview?environmentId=${envId}`
    );
    const overviewJson = await overviewRes.json();
    expect(overviewRes.status).toBe(200);
    expect(overviewJson.data.aiFollowUp.totalSubmissions).toBeGreaterThanOrEqual(8);
    expect(overviewJson.data.aiFollowUp.clarificationNeeded).toBeGreaterThanOrEqual(5);
    expect(overviewJson.data.aiFollowUp.completedFollowUps).toBeGreaterThanOrEqual(1);
    expect(overviewJson.data.aiFollowUp.skippedFollowUps).toBeGreaterThanOrEqual(1);

    const formAnalyticsRes = await originalFetch(
      `${baseUrl}/api/v1/projects/${projectId}/forms/${aiForm.id}/analytics`
    );
    const formAnalyticsJson = await formAnalyticsRes.json();
    expect(formAnalyticsRes.status).toBe(200);
    expect(formAnalyticsJson.data.aiFollowUp.followUpsGenerated).toBeGreaterThanOrEqual(5);
    expect(formAnalyticsJson.data.aiFollowUp.topClarificationTopics.length).toBeGreaterThanOrEqual(1);
  });

  it('13. CORS preflight allows X-FollowUp-Token header for cross-origin websites', async () => {
    const res = await originalFetch(`${baseUrl}/api/v1/responses/test-id/follow-up`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:3000',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,x-feedbacklab-key,x-feedbacklab-origin,x-followup-token',
      },
    });
    expect(res.status).toBe(204);
    const allowHeaders = (res.headers.get('access-control-allow-headers') || '').toLowerCase();
    expect(allowHeaders).toContain('x-followup-token');
    expect(allowHeaders).toContain('x-conversation-token');
  });
});
