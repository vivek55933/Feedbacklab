import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createApp } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/db';
import { AiFormService } from '../apps/api/src/services/aiFormService';
import { ErrorCodes, QuestionTypes } from '@feedbacklab/shared';
import type { Server } from 'http';

describe('AI Form Generator Tests', () => {
  let server: Server;
  let baseUrl: string;
  let testOrg: any;
  let testProject: any;
  let testEnv: any;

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

    // Setup isolated test organization, project, and environment
    testOrg = await prisma.organization.create({
      data: {
        name: 'AI Test Org',
        slug: `ai-test-org-${Date.now()}`,
      },
    });

    testProject = await prisma.project.create({
      data: {
        organizationId: testOrg.id,
        name: 'AI Generator Project',
        slug: `ai-gen-proj-${Date.now()}`,
      },
    });

    testEnv = await prisma.environment.create({
      data: {
        projectId: testProject.id,
        name: 'Production',
        slug: 'production',
      },
    });
  });

  afterAll(async () => {
    if (server) {
      server.close();
    }
    if (testOrg?.id) {
      await prisma.organization.delete({ where: { id: testOrg.id } });
    }
  });

  describe('1. Security & Validation Rules', () => {
    it('should reject request when topic is missing or empty', async () => {
      const res = await fetch(`${baseUrl}/api/v1/ai/generate-form`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: '   ',
          projectId: testProject.id,
          environmentId: testEnv.id,
        }),
      });

      const body = await res.json();
      expect(res.status).toBe(400);
      expect(body.success).toBe(false);
      expect(body.error.code).toBe(ErrorCodes.INVALID_REQUEST);
    });

    it('should reject request when project does not exist (project isolation)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/ai/generate-form`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: 'Customer satisfaction survey',
          projectId: '00000000-0000-0000-0000-000000000000',
        }),
      });

      const body = await res.json();
      expect(res.status).toBe(404);
      expect(body.success).toBe(false);
      expect(body.error.code).toBe(ErrorCodes.PROJECT_NOT_FOUND);
    });

    it('should reject request when environment does not belong to project', async () => {
      const res = await fetch(`${baseUrl}/api/v1/ai/generate-form`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: 'Customer satisfaction survey',
          projectId: testProject.id,
          environmentId: '00000000-0000-0000-0000-000000000000',
        }),
      });

      const body = await res.json();
      expect(res.status).toBe(404);
      expect(body.success).toBe(false);
      expect(body.error.code).toBe(ErrorCodes.ENVIRONMENT_NOT_FOUND);
    });
  });

  describe('2. Schema Validation Engine (AiFormService.validateAndNormalizeFormDraft)', () => {
    it('should throw when raw input is not an object or lacks questions', () => {
      expect(() => {
        AiFormService.validateAndNormalizeFormDraft(null, 5);
      }).toThrow('Generated output is not a valid object.');

      expect(() => {
        AiFormService.validateAndNormalizeFormDraft({ title: 'Test', questions: [] }, 5);
      }).toThrow('Generated form must contain at least 1 question.');
    });

    it('should validate and normalize question types, options, and settings', () => {
      const rawDraft = {
        title: 'Checkout Friction Survey',
        description: 'Understand checkout drop-off',
        questions: [
          {
            type: 'rating',
            title: 'How smooth was your checkout experience?',
            description: '1 to 5 scale',
            required: true,
          },
          {
            type: 'single_choice',
            title: 'What was your primary payment method?',
            required: true,
            options: [
              { label: 'Credit Card', value: 'card' },
              { label: 'PayPal', value: 'paypal' },
              { label: 'Apple Pay', value: 'apple_pay' },
            ],
          },
          {
            type: 'yes_no',
            title: 'Did you experience any unexpected fees?',
            required: true,
          },
          {
            type: 'long_text',
            title: 'What could we improve?',
            required: false,
          },
        ],
      };

      const normalized = AiFormService.validateAndNormalizeFormDraft(rawDraft, 4);

      expect(normalized.title).toBe('Checkout Friction Survey');
      expect(normalized.description).toBe('Understand checkout drop-off');
      expect(normalized.questions).toHaveLength(4);

      // Question 1: rating
      expect(normalized.questions[0].type).toBe(QuestionTypes.RATING);
      expect(normalized.questions[0].isRequired).toBe(true);
      expect(normalized.questions[0].settings).toEqual({ max: 5 });

      // Question 2: single_choice
      expect(normalized.questions[1].type).toBe(QuestionTypes.SINGLE_CHOICE);
      expect(normalized.questions[1].options).toEqual(['Credit Card', 'PayPal', 'Apple Pay']);

      // Question 3: yes_no
      expect(normalized.questions[2].type).toBe(QuestionTypes.YES_NO);

      // Question 4: long_text
      expect(normalized.questions[3].type).toBe(QuestionTypes.LONG_TEXT);
      expect(normalized.questions[3].isRequired).toBe(false);
    });

    it('should deduplicate questions with identical titles', () => {
      const rawDraft = {
        title: 'Duplicate Test',
        description: 'Testing title deduplication',
        questions: [
          { type: 'rating', title: 'Overall Rating', required: true },
          { type: 'rating', title: 'Overall Rating', required: true },
          { type: 'long_text', title: 'Comments', required: false },
        ],
      };

      const normalized = AiFormService.validateAndNormalizeFormDraft(rawDraft, 3);
      expect(normalized.questions).toHaveLength(2);
      expect(normalized.questions[0].title).toBe('Overall Rating');
      expect(normalized.questions[1].title).toBe('Comments');
    });
  });

  describe('3. AI Generation Endpoint & End-to-End Form Lifecycle', () => {
    it('POST /api/v1/ai/generate-form should respond with structured format or structured rate limit error', async () => {
      const res = await fetch(`${baseUrl}/api/v1/ai/generate-form`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: 'E-commerce Checkout Abandonment',
          audience: 'Shoppers who added items to cart but did not purchase',
          goal: 'Understand checkout friction, pricing clarity, and missing payment methods',
          questionCount: 5,
          style: 'balanced',
          projectId: testProject.id,
          environmentId: testEnv.id,
        }),
      });

      const body = await res.json();
      if (res.status === 200) {
        expect(body.success).toBe(true);
        expect(body.provider).toBe('gemini');
        expect(body.form).toBeDefined();
        expect(body.form.title).toBeTruthy();
        expect(body.form.description).toBeTruthy();
        expect(Array.isArray(body.form.questions)).toBe(true);
        expect(body.form.questions.length).toBeGreaterThanOrEqual(1);

        for (const q of body.form.questions) {
          expect(q.title).toBeTruthy();
          expect(typeof q.isRequired).toBe('boolean');
          expect(Object.values(QuestionTypes)).toContain(q.type);
        }
      } else {
        // Quota/rate limit handling
        expect([429, 503]).toContain(res.status);
        expect(body.success).toBe(false);
        expect([ErrorCodes.RATE_LIMITED, ErrorCodes.AI_NOT_CONFIGURED, 'AI_GENERATION_FAILED']).toContain(
          body.error.code
        );
      }
    });

    it('should save a normalized AI-generated draft through the standard Forms API and verify full lifecycle', async () => {
      // 1. Mock/Generated Draft conforming strictly to the AI Form Generator output schema
      const generatedDraft = AiFormService.validateAndNormalizeFormDraft(
        {
          title: 'Mobile App Onboarding Experience',
          description: 'Help us improve our initial setup flow.',
          questions: [
            {
              type: 'rating',
              title: 'How easy was it to complete onboarding?',
              description: 'Rate from 1 to 5',
              required: true,
            },
            {
              type: 'single_choice',
              title: 'What was your primary goal when signing up?',
              required: true,
              options: [
                { label: 'Customer feedback tracking', value: 'feedback' },
                { label: 'Form analytics', value: 'analytics' },
                { label: 'Response intelligence', value: 'intelligence' },
                { label: 'Other', value: 'other' },
              ],
            },
            {
              type: 'yes_no',
              title: 'Did you experience any setup issues?',
              required: true,
            },
            {
              type: 'long_text',
              title: 'What could we do to make onboarding smoother?',
              required: false,
            },
          ],
        },
        4
      );

      // 2. Format questions exactly as FormBuilder formats them before Save
      const formattedQuestions = generatedDraft.questions.map((q: any, idx: number) => ({
        type: q.type,
        title: q.title,
        description: q.description || null,
        isRequired: q.isRequired,
        orderIndex: idx,
        options: q.options || [],
        settings: q.settings || {},
      }));

      // 3. User clicks "Save Form" -> POST /api/v1/forms
      const saveRes = await fetch(`${baseUrl}/api/v1/forms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: testProject.id,
          environmentId: testEnv.id,
          name: generatedDraft.title,
          description: generatedDraft.description,
          status: 'active',
          theme: { primaryColor: '#6366f1' },
          settings: { allowMultipleResponses: true },
          questions: formattedQuestions,
        }),
      });

      const saveBody = await saveRes.json();
      expect(saveRes.status).toBe(201);
      expect(saveBody.success).toBe(true);
      const savedForm = saveBody.data;
      expect(savedForm.id).toBeDefined();
      expect(savedForm.questions.length).toBe(formattedQuestions.length);

      // 4. Retrieve form publicly
      const pubRes = await fetch(`${baseUrl}/api/v1/forms/${savedForm.shareId}/public`);
      const pubBody = await pubRes.json();
      expect(pubRes.status).toBe(200);
      expect(pubBody.data.name).toBe(generatedDraft.title);

      // 5. Submit real response to the saved AI-generated form
      const answersPayload = savedForm.questions.map((q: any) => ({
        questionId: q.id,
        value: q.type === QuestionTypes.RATING ? 5 : 'Everything went smoothly during onboarding.',
      }));

      const submitRes = await fetch(`${baseUrl}/api/v1/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shareId: savedForm.shareId,
          source: 'public_link',
          context: { page: '/onboarding', step: 'completed' },
          answers: answersPayload,
        }),
      });

      const submitBody = await submitRes.json();
      expect(submitRes.status).toBe(201);
      expect(submitBody.success).toBe(true);
      expect(submitBody.data.responseId).toBeDefined();

      // 6. Verify response details & intelligence
      const respId = submitBody.data.responseId;
      const respRes = await fetch(`${baseUrl}/api/v1/responses/${respId}`);
      const respBody = await respRes.json();
      expect(respRes.status).toBe(200);
      expect(respBody.data.id).toBe(respId);
      expect(respBody.data.form.id).toBe(savedForm.id);
    });
  });
});
