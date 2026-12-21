import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { createApp } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/db';
import type { Server } from 'http';
import {
  isGenericChatbotQuestion,
  ensureSingleQuestion,
  isPureNoiseText,
  sanitizeSuggestedReplies,
  checkFollowUpQuality,
  validateInitialAnalysisOutput,
} from '../apps/api/src/utils/aiResponseValidator';
import { AnalyticsService } from '../apps/api/src/services/analyticsService';

describe('AI Follow-Up Accuracy & Multi-Turn Enhancements', () => {
  describe('Validator & Quality Guardrails (Unit)', () => {
    it('detects generic support chatbot greetings', () => {
      expect(isGenericChatbotQuestion('Hi there! How can we help you today?')).toBe(true);
      expect(isGenericChatbotQuestion('How can I help you?')).toBe(true);
      expect(isGenericChatbotQuestion('How may we assist you?')).toBe(true);
      expect(isGenericChatbotQuestion('What can I do for you today?')).toBe(true);
      expect(
        isGenericChatbotQuestion('Did the payment page show an error or keep loading?')
      ).toBe(false);
    });

    it('enforces a single question when model concatenates multiple questions', () => {
      const multi =
        'Which checkout step failed? Also, what browser are you using? And did you try again?';
      expect(ensureSingleQuestion(multi)).toBe('Which checkout step failed?');
    });

    it('identifies pure noise and test gibberish accurately', () => {
      expect(isPureNoiseText('')).toBe(true);
      expect(isPureNoiseText('   ')).toBe(true);
      expect(isPureNoiseText('???')).toBe(true);
      expect(isPureNoiseText('asdf')).toBe(true);
      expect(isPureNoiseText('asdfgh')).toBe(true);
      expect(isPureNoiseText('test')).toBe(true);
      expect(isPureNoiseText('12345')).toBe(true);
      expect(isPureNoiseText('aaaaaaa')).toBe(true);
      expect(isPureNoiseText('Payment failed')).toBe(false);
      expect(isPureNoiseText('do better')).toBe(false);
    });

    it('sanitizes, deduplicates, caps length, and limits suggestedReplies to 4', () => {
      const replies = sanitizeSuggestedReplies([
        '  Page kept loading ',
        'page kept loading',
        'Error message shown',
        'a', // too short
        'Card declined',
        'Button unresponsive',
        'Fifth chip should be dropped',
      ]);
      expect(replies).toEqual([
        'Page kept loading',
        'Error message shown',
        'Card declined',
        'Button unresponsive',
      ]);
    });

    it('flags duplicate and generic questions via checkFollowUpQuality', () => {
      expect(
        checkFollowUpQuality('How can we help you today?', [])?.code
      ).toBe('GENERIC_GREETING');
      expect(
        checkFollowUpQuality(
          'What was the main reason for your low rating?',
          ['What was the main reason for your low rating?']
        )?.code
      ).toBe('DUPLICATE_QUESTION');
      expect(
        checkFollowUpQuality('Did the page freeze or show an error code?', [
          'Why did checkout fail?',
        ])
      ).toBeNull();
    });

    it('suppresses follow-up and suggestedReplies when confidence is below threshold or quality fails', () => {
      const lowConf = validateInitialAnalysisOutput(
        {
          needsFollowUp: true,
          reason: 'Guessing',
          followUpQuestion: 'Which step failed?',
          suggestedReplies: ['Step 1', 'Step 2'],
          category: 'Checkout',
          sentiment: 'Negative',
          actionability: 'Low',
          confidence: 0.4,
        },
        { previousQuestions: [], canAskFollowUp: true, minConfidence: 0.55 }
      );
      expect(lowConf.needsFollowUp).toBe(false);
      expect(lowConf.followUpQuestion).toBeNull();
      expect(lowConf.suggestedReplies).toEqual([]);

      const generic = validateInitialAnalysisOutput(
        {
          needsFollowUp: true,
          reason: 'Generic reply',
          followUpQuestion: 'Hi there! How can we help you today?',
          suggestedReplies: ['Help'],
          category: 'General',
          sentiment: 'Neutral',
          actionability: 'Low',
          confidence: 0.9,
        },
        { previousQuestions: [], canAskFollowUp: true, minConfidence: 0.55 }
      );
      expect(generic.needsFollowUp).toBe(false);
      expect(generic.followUpQuestion).toBeNull();
      expect(generic.suggestedReplies).toEqual([]);
    });
  });

  describe('Pre-Gate, Corrective Retry, Multi-Turn & Analytics (Integration)', () => {
    let server: Server;
    let baseUrl: string;
    let orgId: string;
    let projectId: string;
    let envId: string;
    let pubKey: string;
    let singleTurnForm: any;
    let multiTurnForm: any;
    let llmCalls = 0;

    const originalEnv = { ...process.env };
    const originalFetch = globalThis.fetch;

    function mockLlmRaw(queue: Array<string | object | Error>) {
      llmCalls = 0;
      process.env.AI_PROVIDER = 'openai';
      process.env.AI_API_KEY = 'test-accuracy-key-123456';
      process.env.AI_BASE_URL = 'https://mock-llm-acc.internal/v1';
      process.env.AI_MODEL = 'mock-gpt-4o-mini';

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).startsWith('https://mock-llm-acc.internal/v1/chat/completions')) {
          llmCalls++;
          const next = queue.shift();
          if (next instanceof Error) throw next;
          const content = typeof next === 'string' ? next : JSON.stringify(next || {});
          return new Response(
            JSON.stringify({
              choices: [{ message: { content } }],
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
        data: { name: 'Accuracy AI Org', slug: `acc-ai-${Date.now()}` },
      });
      orgId = org.id;

      const project = await prisma.project.create({
        data: {
          organizationId: orgId,
          name: 'Accuracy AI Project',
          slug: `acc-proj-${Date.now()}`,
          environments: { create: [{ name: 'Development', slug: 'development' }] },
        },
        include: { environments: true },
      });
      projectId = project.id;
      envId = project.environments[0].id;
      pubKey = `pk_dev_acc_${Date.now()}`;

      await prisma.sDKKey.create({
        data: { projectId, environmentId: envId, keyType: 'publishable', key: pubKey, name: 'Acc PK' },
      });

      singleTurnForm = await prisma.form.create({
        data: {
          projectId,
          environmentId: envId,
          name: 'Accuracy Single Turn',
          slug: 'accuracy-single-turn',
          shareId: `share-acc-1-${Date.now()}`,
          settings: JSON.stringify({
            aiFollowUpEnabled: true,
            aiMaxFollowUps: 1,
            aiFollowUpBehavior: 'smart',
            aiLanguage: 'English',
          }),
          questions: {
            create: [
              { type: 'rating', title: 'Rate your experience', orderIndex: 0 },
              { type: 'nps', title: 'How likely are you to recommend?', orderIndex: 1 },
              { type: 'long_text', title: 'Any details?', orderIndex: 2 },
            ],
          },
        },
        include: { questions: true },
      });

      multiTurnForm = await prisma.form.create({
        data: {
          projectId,
          environmentId: envId,
          name: 'Accuracy Multi Turn',
          slug: 'accuracy-multi-turn',
          shareId: `share-acc-2-${Date.now()}`,
          settings: JSON.stringify({
            aiFollowUpEnabled: true,
            aiMaxFollowUps: 2,
            aiFollowUpBehavior: 'smart',
            aiLanguage: 'English',
            aiObjective: 'Diagnose checkout blockers with exact payment method and symptom.',
          }),
          questions: {
            create: [
              { type: 'long_text', title: "Why didn't you complete your purchase?", orderIndex: 0 },
            ],
          },
        },
        include: { questions: true },
      });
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
      llmCalls = 0;
    });

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it('deterministically skips empty submissions without calling the LLM', async () => {
      mockLlmRaw([]);
      const res = await fetch(`${baseUrl}/api/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost' },
        body: JSON.stringify({
          publishableKey: pubKey,
          formId: singleTurnForm.id,
          source: 'sdk',
          answers: [],
        }),
      });
      const json = await res.json();
      expect(res.status).toBe(201);
      expect(json.data.isComplete).toBe(true);
      expect(json.data.aiFollowUp.triggered).toBe(false);
      expect(json.data.aiFollowUp.analysis.category).toBe('Empty Submission');
      expect(llmCalls).toBe(0);
    });

    it('deterministically skips pure noise text without calling the LLM', async () => {
      mockLlmRaw([]);
      const textQ = singleTurnForm.questions.find((q: any) => q.type === 'long_text');
      const res = await fetch(`${baseUrl}/api/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost' },
        body: JSON.stringify({
          publishableKey: pubKey,
          formId: singleTurnForm.id,
          source: 'sdk',
          answers: [{ questionId: textQ.id, value: 'asdf' }],
        }),
      });
      const json = await res.json();
      expect(res.status).toBe(201);
      expect(json.data.isComplete).toBe(true);
      expect(json.data.aiFollowUp.triggered).toBe(false);
      expect(json.data.aiFollowUp.analysis.category).toBe('Unactionable Noise');
      expect(llmCalls).toBe(0);
    });

    it('deterministically skips high rating (5/5) & high NPS (10/10) under smart mode', async () => {
      mockLlmRaw([]);
      const ratingQ = singleTurnForm.questions.find((q: any) => q.type === 'rating');
      const npsQ = singleTurnForm.questions.find((q: any) => q.type === 'nps');
      const res = await fetch(`${baseUrl}/api/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost' },
        body: JSON.stringify({
          publishableKey: pubKey,
          formId: singleTurnForm.id,
          source: 'sdk',
          answers: [
            { questionId: ratingQ.id, value: 5 },
            { questionId: npsQ.id, value: 10 },
          ],
        }),
      });
      const json = await res.json();
      expect(res.status).toBe(201);
      expect(json.data.isComplete).toBe(true);
      expect(json.data.aiFollowUp.triggered).toBe(false);
      expect(json.data.aiFollowUp.analysis.sentiment).toBe('Positive');
      expect(llmCalls).toBe(0);
    });

    it('retries once automatically when LLM returns a generic chatbot greeting', async () => {
      mockLlmRaw([
        {
          needsFollowUp: true,
          reason: 'Vague answer.',
          followUpQuestion: 'Hi there! How can we help you today?',
          suggestedReplies: ['Need help'],
          category: 'General',
          sentiment: 'Negative',
          actionability: 'Low',
          confidence: 0.9,
        },
        {
          needsFollowUp: true,
          reason: 'Missing which feature needs improvement.',
          followUpQuestion: 'Which specific part of the product felt frustrating or broken?',
          suggestedReplies: ['Checkout', 'Search', 'Speed', 'Mobile UI'],
          category: 'Product Experience',
          sentiment: 'Negative',
          actionability: 'Low',
          severity: 'medium',
          missingContext: 'Affected product area is unspecified.',
          confidence: 0.91,
        },
      ]);

      const textQ = singleTurnForm.questions.find((q: any) => q.type === 'long_text');
      const res = await fetch(`${baseUrl}/api/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost' },
        body: JSON.stringify({
          publishableKey: pubKey,
          formId: singleTurnForm.id,
          source: 'sdk',
          answers: [{ questionId: textQ.id, value: 'do better' }],
        }),
      });
      const json = await res.json();
      expect(res.status).toBe(201);
      expect(llmCalls).toBe(2);
      expect(json.data.isComplete).toBe(false);
      expect(json.data.aiFollowUp.followUpQuestion).toBe(
        'Which specific part of the product felt frustrating or broken?'
      );
      expect(json.data.aiFollowUp.suggestedReplies).toEqual([
        'Checkout',
        'Search',
        'Speed',
        'Mobile UI',
      ]);
      expect(json.data.aiFollowUp.analysis.missingContext).toBe(
        'Affected product area is unspecified.'
      );
    });

    it('retries once automatically when LLM returns malformed JSON', async () => {
      mockLlmRaw([
        'NOT VALID JSON AT ALL',
        {
          needsFollowUp: true,
          reason: 'Unclear checkout failure.',
          followUpQuestion: 'Did you see an error message or did the page freeze?',
          suggestedReplies: ['Error message', 'Page froze'],
          category: 'Payment Issue',
          sentiment: 'Negative',
          actionability: 'Low',
          severity: 'high',
          confidence: 0.94,
        },
      ]);

      const textQ = singleTurnForm.questions.find((q: any) => q.type === 'long_text');
      const res = await fetch(`${baseUrl}/api/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost' },
        body: JSON.stringify({
          publishableKey: pubKey,
          formId: singleTurnForm.id,
          source: 'sdk',
          answers: [{ questionId: textQ.id, value: 'checkout broke' }],
        }),
      });
      const json = await res.json();
      expect(res.status).toBe(201);
      expect(llmCalls).toBe(2);
      expect(json.data.isComplete).toBe(false);
      expect(json.data.aiFollowUp.followUpQuestion).toBe(
        'Did you see an error message or did the page freeze?'
      );
    });

    it('supports true multi-turn follow-up (maxFollowUps=2), actionability uplift, severity, and analytics', async () => {
      mockLlmRaw([
        // Turn 1 evaluation
        {
          needsFollowUp: true,
          reason: 'Missing payment failure symptom.',
          followUpQuestion: 'Did you receive a payment error or did the page keep loading?',
          suggestedReplies: ['Payment error', 'Page kept loading', 'Card declined'],
          category: 'Payment Issue',
          sentiment: 'Negative',
          actionability: 'Low',
          severity: 'high',
          missingContext: 'Exact failure symptom during payment.',
          confidence: 0.95,
        },
        // Turn 2 evaluation after user answers Turn 1
        {
          needsFollowUp: true,
          reason: 'Symptom is known, still missing payment method.',
          followUpQuestion: 'Which payment method were you using when it kept loading?',
          suggestedReplies: ['Credit card', 'UPI', 'PayPal', 'Apple Pay'],
          category: 'Payment Issue',
          sentiment: 'Negative',
          actionability: 'Medium',
          severity: 'critical',
          missingContext: 'Payment provider / method.',
          confidence: 0.92,
        },
        // Final synthesis after Turn 2 answer
        {
          summary:
            'Checkout hung on the payment page when paying with UPI, blocking purchase completion.',
          category: 'Payment Issue',
          sentiment: 'Negative',
          actionability: 'High',
          severity: 'critical',
          suggestedAction: 'Inspect UPI payment gateway redirect timeout and loading spinner state.',
          confidence: 0.97,
          reason: 'Root cause symptom and payment method are both identified.',
        },
      ]);

      const textQ = multiTurnForm.questions[0];

      // Submit initial feedback
      const submitRes = await fetch(`${baseUrl}/api/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FeedbackLab-Origin': 'http://localhost' },
        body: JSON.stringify({
          publishableKey: pubKey,
          formId: multiTurnForm.id,
          source: 'sdk',
          answers: [{ questionId: textQ.id, value: 'Payment was not working.' }],
        }),
      });
      const submitJson = await submitRes.json();
      expect(submitRes.status).toBe(201);
      expect(submitJson.data.isComplete).toBe(false);
      expect(submitJson.data.aiFollowUp.turnNumber).toBe(1);
      expect(submitJson.data.aiFollowUp.maxFollowUps).toBe(2);
      expect(submitJson.data.aiFollowUp.suggestedReplies).toContain('Page kept loading');
      expect(submitJson.data.aiFollowUp.analysis.initialActionability).toBe('Low');

      const { responseId, followUpToken } = submitJson.data;

      // Submit Turn 1 answer -> triggers Turn 2
      const turn1Res = await fetch(`${baseUrl}/api/v1/responses/${responseId}/follow-up`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': pubKey,
          'X-FeedbackLab-Origin': 'http://localhost',
          'X-FollowUp-Token': followUpToken,
        },
        body: JSON.stringify({ answer: 'Page kept loading' }),
      });
      const turn1Json = await turn1Res.json();
      expect(turn1Res.status).toBe(200);
      expect(turn1Json.data.isComplete).toBe(false);
      expect(turn1Json.data.aiFollowUp.turnNumber).toBe(2);
      expect(turn1Json.data.aiFollowUp.followUpQuestion).toContain('payment method');
      expect(turn1Json.data.aiFollowUp.suggestedReplies).toContain('UPI');

      // Submit Turn 2 answer -> completes with final summary & uplift
      const turn2Res = await fetch(`${baseUrl}/api/v1/responses/${responseId}/follow-up`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FeedbackLab-Key': pubKey,
          'X-FeedbackLab-Origin': 'http://localhost',
          'X-FollowUp-Token': followUpToken,
        },
        body: JSON.stringify({ answer: 'UPI' }),
      });
      const turn2Json = await turn2Res.json();
      expect(turn2Res.status).toBe(200);
      expect(turn2Json.data.isComplete).toBe(true);
      expect(turn2Json.data.aiFollowUp.status).toBe('completed');
      expect(turn2Json.data.aiFollowUp.questions.length).toBe(2);
      expect(turn2Json.data.aiFollowUp.analysis.initialActionability).toBe('Low');
      expect(turn2Json.data.aiFollowUp.analysis.actionability).toBe('High');
      expect(turn2Json.data.aiFollowUp.analysis.severity).toBe('critical');
      expect(turn2Json.data.aiFollowUp.analysis.suggestedAction).toContain('UPI');

      // Verify analytics includes avgConfidence, actionabilityUpliftCount, and severityBreakdown
      const overview = await AnalyticsService.getOverview(projectId, envId, 30);
      expect(overview.aiFollowUp.avgConfidence).toBeGreaterThan(0);
      expect(overview.aiFollowUp.actionabilityUpliftCount).toBeGreaterThanOrEqual(1);
      expect(overview.aiFollowUp.severityBreakdown?.critical).toBeGreaterThanOrEqual(1);
    });
  });
});
