import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting FeedbackLab database seed...');

  // Clean existing data for clean seed
  await prisma.webhookDelivery.deleteMany();
  await prisma.webhook.deleteMany();
  await prisma.responseAnswer.deleteMany();
  await prisma.response.deleteMany();
  await prisma.event.deleteMany();
  await prisma.session.deleteMany();
  await prisma.userTrait.deleteMany();
  await prisma.user.deleteMany();
  await prisma.formQuestion.deleteMany();
  await prisma.form.deleteMany();
  await prisma.allowedDomain.deleteMany();
  await prisma.sDKKey.deleteMany();
  await prisma.environment.deleteMany();
  await prisma.project.deleteMany();
  await prisma.organization.deleteMany();

  // 1. Organization
  const org = await prisma.organization.create({
    data: {
      name: 'Acme Technologies',
      slug: 'acme-corp',
    },
  });

  // 2. Project 1: Acme SaaS
  const saasProject = await prisma.project.create({
    data: {
      organizationId: org.id,
      name: 'Acme SaaS Platform',
      slug: 'acme-saas',
      description: 'Main cloud SaaS dashboard and application',
    },
  });

  // Project 2: Acme E-Commerce
  const ecomProject = await prisma.project.create({
    data: {
      organizationId: org.id,
      name: 'Acme E-Commerce Store',
      slug: 'acme-ecommerce',
      description: 'Online storefront and checkout flow',
    },
  });

  // 3. Environments for Acme SaaS
  const saasDev = await prisma.environment.create({
    data: { projectId: saasProject.id, name: 'Development', slug: 'development' },
  });
  const saasTest = await prisma.environment.create({
    data: { projectId: saasProject.id, name: 'Testing', slug: 'testing' },
  });
  const saasProd = await prisma.environment.create({
    data: { projectId: saasProject.id, name: 'Production', slug: 'production' },
  });

  // Environments for Acme Ecom
  const ecomDev = await prisma.environment.create({
    data: { projectId: ecomProject.id, name: 'Development', slug: 'development' },
  });
  const ecomTest = await prisma.environment.create({
    data: { projectId: ecomProject.id, name: 'Testing', slug: 'testing' },
  });
  const ecomProd = await prisma.environment.create({
    data: { projectId: ecomProject.id, name: 'Production', slug: 'production' },
  });

  // 4. SDK Keys for Acme SaaS
  await prisma.sDKKey.createMany({
    data: [
      {
        projectId: saasProject.id,
        environmentId: saasDev.id,
        keyType: 'publishable',
        key: 'pk_dev_saas_983742918472',
        name: 'Development Browser Key',
      },
      {
        projectId: saasProject.id,
        environmentId: saasDev.id,
        keyType: 'secret',
        key: 'sk_dev_saas_84920482019482',
        name: 'Development Secret Key',
      },
      {
        projectId: saasProject.id,
        environmentId: saasTest.id,
        keyType: 'publishable',
        key: 'pk_test_saas_183928401928',
        name: 'Testing Browser Key',
      },
      {
        projectId: saasProject.id,
        environmentId: saasTest.id,
        keyType: 'secret',
        key: 'sk_test_saas_63920184729104',
        name: 'Testing Secret Key',
      },
      {
        projectId: saasProject.id,
        environmentId: saasProd.id,
        keyType: 'publishable',
        key: 'pk_live_saas_748291039482',
        name: 'Production Browser Key',
      },
      {
        projectId: saasProject.id,
        environmentId: saasProd.id,
        keyType: 'secret',
        key: 'sk_live_saas_51920483920185',
        name: 'Production Secret Key',
      },
      {
        projectId: ecomProject.id,
        environmentId: ecomDev.id,
        keyType: 'publishable',
        key: 'pk_dev_ecom_573920184729',
        name: 'Ecom Dev Key',
      },
      {
        projectId: ecomProject.id,
        environmentId: ecomDev.id,
        keyType: 'secret',
        key: 'sk_dev_ecom_48291038472910',
        name: 'Ecom Dev Secret Key',
      },
    ],
  });

  // 5. Allowed Domains
  await prisma.allowedDomain.createMany({
    data: [
      { projectId: saasProject.id, environmentId: saasDev.id, domain: 'http://localhost:3000' },
      { projectId: saasProject.id, environmentId: saasDev.id, domain: 'http://localhost:5173' },
      { projectId: saasProject.id, environmentId: saasDev.id, domain: 'http://127.0.0.1:3000' },
      { projectId: saasProject.id, environmentId: saasDev.id, domain: 'http://127.0.0.1:5173' },
      { projectId: saasProject.id, environmentId: saasTest.id, domain: 'https://test.acme.com' },
      { projectId: saasProject.id, environmentId: saasProd.id, domain: 'https://app.acme.com' },
      { projectId: ecomProject.id, environmentId: ecomDev.id, domain: 'http://localhost:3000' },
    ],
  });

  // 6. Forms for Acme SaaS (Development & Production)
  const websiteFeedbackForm = await prisma.form.create({
    data: {
      projectId: saasProject.id,
      environmentId: saasDev.id,
      name: 'Product & Website Feedback',
      slug: 'website-feedback',
      shareId: 'b169d3b8-2152-47b4-bae7-bb15259ffdea',
      description: 'Help us improve by sharing your thoughts on your recent experience.',
      status: 'active',
      theme: JSON.stringify({ primaryColor: '#6366f1', position: 'bottom-right' }),
      settings: JSON.stringify({
        allowMultipleResponses: true,
        showBranding: true,
        thankYouTitle: 'Thank You for Your Feedback!',
        thankYouMessage: 'Your insights directly shape our roadmap and improvements.',
        aiFollowUpEnabled: true,
        aiMaxFollowUps: 1,
        aiFollowUpBehavior: 'smart',
        aiLanguage: 'English',
        aiObjective: 'Understand user satisfaction, NPS drivers, and actionable product issues.',
      }),
      questions: {
        create: [
          {
            type: 'rating',
            title: 'Overall, how satisfied are you with our platform?',
            isRequired: true,
            orderIndex: 0,
            settings: JSON.stringify({ max: 5 }),
          },
          {
            type: 'nps',
            title: 'How likely are you to recommend FeedbackLab to a peer?',
            isRequired: true,
            orderIndex: 1,
            settings: JSON.stringify({
              minLabel: '0 - Not likely',
              maxLabel: '10 - Extremely likely',
            }),
          },
          {
            type: 'single_choice',
            title: 'What is your primary use case?',
            isRequired: false,
            orderIndex: 2,
            options: JSON.stringify(['Product Analytics', 'User Feedback & NPS', 'Bug Reporting', 'Feature Requests']),
          },
          {
            type: 'long_text',
            title: 'What feature or improvement would make your experience even better?',
            description: 'Feel free to share any ideas or feedback.',
            isRequired: false,
            orderIndex: 3,
            settings: JSON.stringify({ placeholder: 'Tell us what you think...' }),
          },
        ],
      },
    },
    include: { questions: true },
  });

  const bugReportForm = await prisma.form.create({
    data: {
      projectId: saasProject.id,
      environmentId: saasDev.id,
      name: 'Bug Report & Issue Submission',
      slug: 'bug-report',
      shareId: '9fa7b221-c42e-40e9-a311-6b4df3d017b2',
      description: 'Encountered a problem? Let our engineering team know.',
      status: 'active',
      theme: JSON.stringify({ primaryColor: '#ef4444', position: 'bottom-right' }),
      settings: JSON.stringify({
        allowMultipleResponses: true,
        showBranding: true,
        thankYouTitle: 'Issue Report Received',
        thankYouMessage: 'Our engineering team is on it. Thank you for reporting!',
        aiFollowUpEnabled: true,
        aiMaxFollowUps: 1,
        aiFollowUpBehavior: 'smart',
        aiLanguage: 'English',
        aiObjective: 'Collect specific reproduction details for vague bug reports.',
      }),
      questions: {
        create: [
          {
            type: 'dropdown',
            title: 'Issue Severity',
            isRequired: true,
            orderIndex: 0,
            options: JSON.stringify(['Low (Cosmetic/Minor)', 'Medium (Annoying but workaround available)', 'High (Feature broken)', 'Critical (System blocker)']),
          },
          {
            type: 'short_text',
            title: 'Summary / Title',
            isRequired: true,
            orderIndex: 1,
            settings: JSON.stringify({ placeholder: 'Short description of the bug' }),
          },
          {
            type: 'long_text',
            title: 'Steps to Reproduce',
            isRequired: true,
            orderIndex: 2,
            settings: JSON.stringify({ placeholder: '1. Go to...\n2. Click on...\n3. Observe error...' }),
          },
        ],
      },
    },
    include: { questions: true },
  });

  // 7. Seed Sample Users, Sessions, Events & Responses for real initial analytics
  const user1 = await prisma.user.create({
    data: {
      projectId: saasProject.id,
      environmentId: saasDev.id,
      externalUserId: 'usr_pro_alex',
      anonymousId: 'anon_f78239a01c9b',
      firstSeenAt: new Date(Date.now() - 3 * 86400000),
      lastSeenAt: new Date(),
    },
  });

  await prisma.userTrait.createMany({
    data: [
      { userId: user1.id, key: 'plan', value: 'Enterprise' },
      { userId: user1.id, key: 'role', value: 'Product Lead' },
      { userId: user1.id, key: 'company', value: 'Apex Innovations' },
    ],
  });

  const session1 = await prisma.session.create({
    data: {
      projectId: saasProject.id,
      environmentId: saasDev.id,
      userId: user1.id,
      anonymousId: user1.anonymousId,
      origin: 'http://localhost:3000',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0',
      sdkVersion: '1.0.0',
      startedAt: new Date(Date.now() - 2 * 3600000),
      lastActivityAt: new Date(),
    },
  });

  // Events
  await prisma.event.createMany({
    data: [
      {
        projectId: saasProject.id,
        environmentId: saasDev.id,
        sessionId: session1.id,
        userId: user1.id,
        eventName: 'session_started',
        properties: JSON.stringify({ origin: 'http://localhost:3000' }),
        origin: 'http://localhost:3000',
        timestamp: new Date(Date.now() - 2 * 3600000),
      },
      {
        projectId: saasProject.id,
        environmentId: saasDev.id,
        sessionId: session1.id,
        userId: user1.id,
        eventName: 'page_viewed',
        properties: JSON.stringify({ path: '/dashboard/analytics', title: 'Analytics Overview' }),
        origin: 'http://localhost:3000',
        timestamp: new Date(Date.now() - 7000000),
      },
      {
        projectId: saasProject.id,
        environmentId: saasDev.id,
        sessionId: session1.id,
        userId: user1.id,
        eventName: 'feature_used',
        properties: JSON.stringify({ feature: 'export_csv', records: 450 }),
        origin: 'http://localhost:3000',
        timestamp: new Date(Date.now() - 5000000),
      },
      {
        projectId: saasProject.id,
        environmentId: saasDev.id,
        sessionId: session1.id,
        userId: user1.id,
        eventName: 'feedback_opened',
        properties: JSON.stringify({ formId: websiteFeedbackForm.id, formName: websiteFeedbackForm.name }),
        origin: 'http://localhost:3000',
        timestamp: new Date(Date.now() - 3600000),
      },
    ],
  });

  // Sample Responses
  const response1 = await prisma.response.create({
    data: {
      formId: websiteFeedbackForm.id,
      projectId: saasProject.id,
      environmentId: saasDev.id,
      sessionId: session1.id,
      userId: user1.id,
      source: 'sdk',
      origin: 'http://localhost:3000',
      context: JSON.stringify({ page: '/dashboard/analytics', plan: 'Enterprise', browser: 'Chrome' }),
      sentiment: 'positive',
      score: 100,
      isComplete: true,
      submittedAt: new Date(Date.now() - 3500000),
    },
  });

  const ratingQ = websiteFeedbackForm.questions.find((q) => q.type === 'rating')!;
  const npsQ = websiteFeedbackForm.questions.find((q) => q.type === 'nps')!;
  const useCaseQ = websiteFeedbackForm.questions.find((q) => q.type === 'single_choice')!;
  const feedbackQ = websiteFeedbackForm.questions.find((q) => q.type === 'long_text')!;

  await prisma.responseAnswer.createMany({
    data: [
      {
        responseId: response1.id,
        questionId: ratingQ.id,
        value: '5',
        textValue: '5',
        numericValue: 5,
      },
      {
        responseId: response1.id,
        questionId: npsQ.id,
        value: '10',
        textValue: '10',
        numericValue: 10,
      },
      {
        responseId: response1.id,
        questionId: useCaseQ.id,
        value: 'Product Analytics',
        textValue: 'Product Analytics',
      },
      {
        responseId: response1.id,
        questionId: feedbackQ.id,
        value: 'The instant feedback widget integrates effortlessly. Real-time updates look incredible!',
        textValue: 'The instant feedback widget integrates effortlessly. Real-time updates look incredible!',
      },
    ],
  });

  // Webhook setup
  await prisma.webhook.create({
    data: {
      projectId: saasProject.id,
      environmentId: saasDev.id,
      name: 'Slack / Discord Alert Webhook',
      url: 'https://httpbin.org/post',
      secret: 'whsec_sample_secret_key_8492048201',
      events: JSON.stringify(['feedback.submitted', 'session.started']),
      isActive: true,
    },
  });

  console.log('✅ Seed completed successfully!');
  console.log(`- Organization: ${org.name}`);
  console.log(`- Projects: "${saasProject.name}", "${ecomProject.name}"`);
  console.log(`- Dev Publishable Key: pk_dev_saas_983742918472`);
  console.log(`- Dev Form Share Link: http://localhost:5173/s/${websiteFeedbackForm.shareId}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
