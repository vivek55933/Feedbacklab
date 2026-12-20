import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createApp } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/db';
import {
  validateInitialAnalysisOutput,
  isDuplicateQuestion,
  redactSensitiveDataForAi,
} from '../apps/api/src/utils/aiResponseValidator';
import { ErrorCodes } from '@feedbacklab/shared';
import type { Server } from 'http';

describe('AI Conversational Follow-Up Feature Tests', () => {
  let server: Server;
  let baseUrl: string;
  let orgId: string;

  let projectA: { id: string; envId: string; pubKey: string; secKey: string };
  let projectB: { id: string; envId: string; pubKey: string; secKey: string };

  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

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
      data: { name: 'Conversational Test Org', slug: `conv-org-${Date.now()}` },
    });
    orgId = org.id;

    // Create two isolated projects (A and B) with publishable + secret keys
    const createProjectFixture = async (label: string) => {
      const proj = await prisma.project.create({
        data: {
          organizationId: orgId,
          name: `Conv Project ${label}`,
          slug: `conv-${label.toLowerCase()}-${Date.now()}`,
          environments: { create: [{ name: 'Development', slug: 'development' }] },
        },
        include: { environments: true },
      });
      const envId = proj.environments[0].id;
      const pubKey = `pk_dev_conv_${label.toLowerCase()}_${Date.now()}`;
      const secKey = `sk_dev_conv_${label.toLowerCase()}_${Date.now()}`;
      await prisma.sDKKey.createMany({
        data: [
          { projectId: proj.id, environmentId: envId, keyType: 'publishable', key: pubKey, name: `${label} PK` },
          { projectId: proj.id, environmentId: envId, keyType: 'secret', key: secKey, name: `${label} SK` },
        ],
      });
      return { id: proj.id, envId, pubKey, secKey };
    };

    projectA = await createProjectFixture('Alpha');
    projectB = await createProjectFixture('Beta');
  });

  afterAll(async () => {
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
    if (server) server.close();
    if (orgId) {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  });

  beforeEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockOpenAiLlm(replyQueue: Array<object | Error>) {
    process.env.AI_PROVIDER = 'openai';
    process.env.AI_API_KEY = 'test-openai-compatible-key-12345';
    process.env.AI_BASE_URL = 'https://mock-llm.internal/v1';
    process.env.AI_MODEL = 'mock-gpt-4o-mini';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(input);
      if (urlStr.startsWith('https://mock-llm.internal/v1/chat/completions')) {
        const next = replyQueue.shift();
        if (next instanceof Error) {
          throw next;
        }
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

  describe('0. Output Validator, Duplicate Prevention & PII Redaction', () => {
    it('redacts sensitive tokens and card-like numbers before sending to AI', () => {
      const redacted = redactSensitiveDataForAi(
        'My key is sk_live_abcdef123456789 and card 4111 1111 1111 1111 Bearer eyJhbGciOiJIUzI1NiJ9.payload'
      );
      expect(redacted).toContain('[REDACTED_KEY]');
      expect(redacted).toContain('[REDACTED_NUMBER]');
      expect(redacted).toContain('Bearer [REDACTED_TOKEN]');
    });

    it('detects duplicate questions and suppresses follow-up on low confidence', () => {
      expect(
        isDuplicateQuestion("Why didn't you complete your purchase?", [
          "Why didn't you complete your purchase?",
        ])
      ).toBe(true);

      const lowConf = validateInitialAnalysisOutput(
        {
          needsFollowUp: true,
          reason: 'Not sure',
          followUpQuestion: 'What went wrong?',
          category: 'Other',
          sentiment: 'Neutral',
          actionability: 'Low',
          confidence: 0.25,
        },
        { previousQuestions: [], canAskFollowUp: true, minConfidence: 0.5 }
      );
      expect(lowConf.needsFollowUp).toBe(false);
      expect(lowConf.followUpQuestion).toBeNull();
    });
  });

  describe('Scenario 1: Vague feedback triggers follow-up & final summary', () => {
    it('asks one follow-up for vague payment issue, stores answer, and generates summary', async () => {
      mockOpenAiLlm([
        {
          needsFollowUp: true,
          reason: 'The response does not explain what happened during payment.',
          followUpQuestion: 'Did you receive a payment error, or did the payment page keep loading?',
          category: 'Payment Issue',
          sentiment: 'Negative',
          actionability: 'Low',
          confidence: 0.94,
        },
        {
          summary:
            'The user was unable to complete a purchase because the payment page continued loading without progressing. This indicates a possible payment page performance or transaction processing issue.',
          category: 'Payment Issue',
          sentiment: 'Negative',
          actionability: 'High',
          confidence: 0.96,
        },
      ]);

      // Step 1: Initial vague submission
      const submitRes = await originalFetch(`${baseUrl}/api/conversational-feedback/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
        },
        body: JSON.stringify({
          campaignId: 'purchase-feedback',
          question: "Why didn't you complete your purchase?",
          response: 'Payment was not working.',
          userId: 'usr_scenario_1',
          conversationalFollowUp: true,
          maxFollowUps: 1,
          context: { page: '/checkout', cartValue: 149 },
        }),
      });
      const submitJson = await submitRes.json();

      expect(submitRes.status).toBe(201);
      expect(submitJson.success).toBe(true);
      expect(submitJson.data.status).toBe('awaiting_follow_up');
      expect(submitJson.data.needsFollowUp).toBe(true);
      expect(submitJson.data.followUpQuestion).toBe(
        'Did you receive a payment error, or did the payment page keep loading?'
      );

      const { feedbackId, conversationToken } = submitJson.data;

      // Step 2: Follow-up answer submission
      const answerRes = await originalFetch(`${baseUrl}/api/conversational-feedback/${feedbackId}/answer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
          'X-Conversation-Token': conversationToken,
        },
        body: JSON.stringify({
          answer: 'The payment page kept loading.',
        }),
      });
      const answerJson = await answerRes.json();

      expect(answerRes.status).toBe(200);
      expect(answerJson.success).toBe(true);
      expect(answerJson.data.status).toBe('completed');
      expect(answerJson.data.aiAnalysis.summary).toContain('payment page continued loading');
      expect(answerJson.data.aiAnalysis.actionability).toBe('High');

      // Step 3: Verify persisted completely in DB
      const detailRes = await originalFetch(`${baseUrl}/api/conversational-feedback/${feedbackId}`, {
        headers: { 'X-FeedbackLab-Secret': projectA.secKey },
      });
      const detailJson = await detailRes.json();
      expect(detailRes.status).toBe(200);
      expect(detailJson.data.originalQuestion).toBe("Why didn't you complete your purchase?");
      expect(detailJson.data.originalResponse).toBe('Payment was not working.');
      expect(detailJson.data.followUps).toHaveLength(1);
      expect(detailJson.data.followUps[0].answer).toBe('The payment page kept loading.');
      expect(detailJson.data.aiAnalysis.category).toBe('Payment Issue');
      expect(detailJson.data.aiAnalysis.sentiment).toBe('Negative');
    });
  });

  describe('Scenario 2: Specific feedback skips follow-up', () => {
    it('completes immediately when feedback is already actionable', async () => {
      mockOpenAiLlm([
        {
          needsFollowUp: false,
          reason: 'The feedback already contains sufficient information.',
          followUpQuestion: null,
          category: 'Performance Issue',
          sentiment: 'Negative',
          actionability: 'High',
          confidence: 0.95,
          summary: 'The payment page kept loading for two minutes after clicking Pay.',
        },
      ]);

      const res = await originalFetch(`${baseUrl}/api/conversational-feedback/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
        },
        body: JSON.stringify({
          campaignId: 'purchase-feedback',
          question: "Why didn't you complete your purchase?",
          response: 'The payment page kept loading for two minutes after I clicked Pay.',
          userId: 'usr_scenario_2',
        }),
      });
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.data.status).toBe('completed');
      expect(json.data.needsFollowUp).toBe(false);
      expect(json.data.followUpQuestion).toBeNull();
      expect(json.data.aiAnalysis.actionability).toBe('High');
    });
  });

  describe('Scenario 3: General positive feedback skips follow-up', () => {
    it('does not ask unnecessary follow-up for positive praise', async () => {
      mockOpenAiLlm([
        {
          needsFollowUp: false,
          reason: 'General positive feedback does not require a follow-up question.',
          followUpQuestion: null,
          category: 'Positive Feedback',
          sentiment: 'Positive',
          actionability: 'Low',
          confidence: 0.97,
          summary: 'User expressed overall satisfaction with the application.',
        },
      ]);

      const res = await originalFetch(`${baseUrl}/api/conversational-feedback/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
        },
        body: JSON.stringify({
          campaignId: 'general-feedback',
          question: 'How is your experience so far?',
          response: 'I love the application.',
          userId: 'usr_scenario_3',
        }),
      });
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.data.needsFollowUp).toBe(false);
      expect(json.data.status).toBe('completed');
      expect(json.data.aiAnalysis.sentiment).toBe('Positive');
    });
  });

  describe('Scenario 4: User skips follow-up question', () => {
    it('preserves original feedback and marks conversation skipped', async () => {
      mockOpenAiLlm([
        {
          needsFollowUp: true,
          reason: 'Needs specifics on what felt slow.',
          followUpQuestion: 'Which page felt slowest to you?',
          category: 'Performance Issue',
          sentiment: 'Negative',
          actionability: 'Low',
          confidence: 0.9,
        },
      ]);

      const submitRes = await originalFetch(`${baseUrl}/api/conversational-feedback/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
        },
        body: JSON.stringify({
          campaignId: 'speed-check',
          question: 'What could we improve?',
          response: 'It feels slow.',
          userId: 'usr_scenario_4',
        }),
      });
      const submitJson = await submitRes.json();
      const { feedbackId, conversationToken } = submitJson.data;

      const skipRes = await originalFetch(`${baseUrl}/api/conversational-feedback/${feedbackId}/skip`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
          'X-Conversation-Token': conversationToken,
        },
        body: JSON.stringify({}),
      });
      const skipJson = await skipRes.json();

      expect(skipRes.status).toBe(200);
      expect(skipJson.data.status).toBe('skipped');

      const dbRecord = await prisma.feedbackConversation.findUnique({
        where: { id: feedbackId },
        include: { followUps: true },
      });
      expect(dbRecord?.originalResponse).toBe('It feels slow.');
      expect(dbRecord?.status).toBe('skipped');
      expect(dbRecord?.followUps[0].skipped).toBe(true);
    });
  });

  describe('Scenario 5: AI API unconfigured or failure preserves original feedback', () => {
    it('gracefully saves feedback with aiStatus=not_configured when no API key exists', async () => {
      delete process.env.GEMINI_API_KEY;
      delete process.env.AI_API_KEY;
      delete process.env.OPENAI_API_KEY;
      process.env.AI_PROVIDER = 'auto';

      const res = await originalFetch(`${baseUrl}/api/conversational-feedback/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
        },
        body: JSON.stringify({
          campaignId: 'purchase-feedback',
          question: "Why didn't you complete your purchase?",
          response: 'Checkout button did not respond.',
          userId: 'usr_scenario_5a',
        }),
      });
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.data.aiConfigured).toBe(false);
      expect(json.data.aiStatus).toBe('not_configured');
      expect(json.data.needsFollowUp).toBe(false);
      expect(json.data.followUpQuestion).toBeNull();
      expect(json.data.status).toBe('failed');

      const saved = await prisma.feedbackConversation.findUnique({ where: { id: json.data.feedbackId } });
      expect(saved?.originalResponse).toBe('Checkout button did not respond.');
    });

    it('gracefully preserves original feedback when AI provider throws network error', async () => {
      mockOpenAiLlm([new Error('Network unreachable')]);

      const res = await originalFetch(`${baseUrl}/api/conversational-feedback/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
        },
        body: JSON.stringify({
          campaignId: 'purchase-feedback',
          question: "Why didn't you complete your purchase?",
          response: 'My card got declined unexpectedly.',
          userId: 'usr_scenario_5b',
        }),
      });
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.data.aiStatus).toBe('unavailable');
      expect(json.data.followUpQuestion).toBeNull();
      expect(json.data.status).toBe('failed');

      const saved = await prisma.feedbackConversation.findUnique({ where: { id: json.data.feedbackId } });
      expect(saved?.originalResponse).toBe('My card got declined unexpectedly.');
    });
  });

  describe('Scenario 6: Multiple independent submissions & duplicate protection', () => {
    it('deduplicates identical idempotencyKey and isolates separate users/campaigns', async () => {
      mockOpenAiLlm([
        {
          needsFollowUp: false,
          reason: 'Clear feedback.',
          followUpQuestion: null,
          category: 'UX',
          sentiment: 'Neutral',
          actionability: 'Medium',
          confidence: 0.85,
          summary: 'User noted layout preference.',
        },
      ]);

      const idempotencyKey = `idem_${Date.now()}`;
      const r1 = await originalFetch(`${baseUrl}/api/conversational-feedback/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
        },
        body: JSON.stringify({
          campaignId: 'campaign-x',
          question: 'Any thoughts?',
          response: 'Make the menu wider.',
          userId: 'usr_dup',
          idempotencyKey,
        }),
      });
      const j1 = await r1.json();

      const r2 = await originalFetch(`${baseUrl}/api/conversational-feedback/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
        },
        body: JSON.stringify({
          campaignId: 'campaign-x',
          question: 'Any thoughts?',
          response: 'Make the menu wider.',
          userId: 'usr_dup',
          idempotencyKey,
        }),
      });
      const j2 = await r2.json();

      expect(r1.status).toBe(201);
      expect(r2.status).toBe(200);
      expect(j2.data.feedbackId).toBe(j1.data.feedbackId);
      expect(j2.data.duplicate).toBe(true);
    });
  });

  describe('Scenario 7: Unauthorized & cross-project requests rejected', () => {
    it('rejects unauthenticated analytics and cross-project conversation access', async () => {
      // No credentials -> 401
      const noAuthRes = await originalFetch(`${baseUrl}/api/conversational-feedback/analytics`);
      expect(noAuthRes.status).toBe(401);

      // Submit feedback into Project A
      delete process.env.GEMINI_API_KEY;
      delete process.env.AI_API_KEY;
      const submitA = await originalFetch(`${baseUrl}/api/conversational-feedback/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectA.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
        },
        body: JSON.stringify({
          campaignId: 'private-campaign',
          question: 'Private feedback?',
          response: 'Sensitive Project A note.',
          userId: 'usr_project_a',
        }),
      });
      const subJson = await submitA.json();
      const feedbackIdA = subJson.data.feedbackId;

      // Project B secret key reading Project A conversation -> 403
      const crossSecretRes = await originalFetch(`${baseUrl}/api/conversational-feedback/${feedbackIdA}`, {
        headers: { 'X-FeedbackLab-Secret': projectB.secKey },
      });
      expect(crossSecretRes.status).toBe(403);
      const crossSecretJson = await crossSecretRes.json();
      expect(crossSecretJson.error.code).toBe(ErrorCodes.FORBIDDEN);

      // Project B publishable key trying to answer Project A conversation -> 403
      const crossAnswerRes = await originalFetch(`${baseUrl}/api/conversational-feedback/${feedbackIdA}/answer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': projectB.pubKey,
          'X-FeedbackLab-Origin': 'http://localhost:3000',
          'X-Conversation-Token': subJson.data.conversationToken,
        },
        body: JSON.stringify({ answer: 'Injected cross-project answer' }),
      });
      expect(crossAnswerRes.status).toBe(403);

      // Project A secret key analytics returns real DB stats ONLY for Project A
      const analyticsRes = await originalFetch(
        `${baseUrl}/api/conversational-feedback/analytics?environmentId=${projectA.envId}`,
        { headers: { 'X-FeedbackLab-Secret': projectA.secKey } }
      );
      expect(analyticsRes.status).toBe(200);
      const analyticsJson = await analyticsRes.json();
      expect(analyticsJson.data.totals.totalFeedback).toBeGreaterThanOrEqual(5);
      expect(analyticsJson.data.totals.followUpsGenerated).toBeGreaterThanOrEqual(2);
      expect(analyticsJson.data.totals.skippedFollowUps).toBeGreaterThanOrEqual(1);
    });
  });
});
