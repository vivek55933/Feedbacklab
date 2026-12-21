import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../apps/api/src/db';
import { SilentUsersService } from '../apps/api/src/services/silentUsersService';

describe('Silent Users Intelligence Service Tests', () => {
  let orgId: string;
  let projectAId: string;
  let envADevId: string;
  let envAProdId: string;
  let projectBId: string;
  let envBDevId: string;

  beforeAll(async () => {
    const ts = Date.now();
    const org = await prisma.organization.create({
      data: { name: 'Silent Users Test Org', slug: `sui-org-${ts}` },
    });
    orgId = org.id;

    const projA = await prisma.project.create({
      data: {
        organizationId: org.id,
        name: 'Storefront Test',
        slug: `sui-store-${ts}`,
        environments: {
          create: [
            { name: 'Development', slug: 'development' },
            { name: 'Production', slug: 'production' },
          ],
        },
      },
      include: { environments: true },
    });
    projectAId = projA.id;
    envADevId = projA.environments.find((e) => e.slug === 'development')!.id;
    envAProdId = projA.environments.find((e) => e.slug === 'production')!.id;

    const projB = await prisma.project.create({
      data: {
        organizationId: org.id,
        name: 'Isolated Other App',
        slug: `sui-other-${ts}`,
        environments: {
          create: [{ name: 'Development', slug: 'development' }],
        },
      },
      include: { environments: true },
    });
    projectBId = projB.id;
    envBDevId = projB.environments[0].id;

    const formA = await prisma.form.create({
      data: {
        projectId: projectAId,
        environmentId: envADevId,
        name: 'Checkout Feedback',
        slug: `checkout-fb-${ts}`,
      },
    });

    // User 1: Active Desktop Chrome respondent with 2 sessions (should NOT be double-counted!)
    const u1 = await prisma.user.create({
      data: {
        projectId: projectAId,
        environmentId: envADevId,
        anonymousId: `anon_u1_${ts}`,
        externalUserId: `ext_u1_${ts}`,
      },
    });
    const s1a = await prisma.session.create({
      data: {
        projectId: projectAId,
        environmentId: envADevId,
        userId: u1.id,
        anonymousId: u1.anonymousId,
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/122.0',
        startedAt: new Date(Date.now() - 120000),
        lastActivityAt: new Date(Date.now() - 60000),
      },
    });
    const s1b = await prisma.session.create({
      data: {
        projectId: projectAId,
        environmentId: envADevId,
        userId: u1.id,
        anonymousId: u1.anonymousId,
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/122.0',
        startedAt: new Date(Date.now() - 50000),
        lastActivityAt: new Date(),
      },
    });
    await prisma.event.createMany({
      data: [
        {
          projectId: projectAId,
          environmentId: envADevId,
          sessionId: s1a.id,
          userId: u1.id,
          eventName: 'feature_used',
          properties: '{}',
        },
        {
          projectId: projectAId,
          environmentId: envADevId,
          sessionId: s1b.id,
          userId: u1.id,
          eventName: 'form_opened',
          properties: '{}',
        },
      ],
    });
    await prisma.response.create({
      data: {
        formId: formA.id,
        projectId: projectAId,
        environmentId: envADevId,
        sessionId: s1b.id,
        userId: u1.id,
        source: 'sdk',
      },
    });

    // Users 2 & 3: Silent Mobile Safari guest visitors (view-only + checkout_abandoned)
    for (const idx of [2, 3]) {
      const u = await prisma.user.create({
        data: {
          projectId: projectAId,
          environmentId: envADevId,
          anonymousId: `anon_u${idx}_${ts}`,
        },
      });
      const sess = await prisma.session.create({
        data: {
          projectId: projectAId,
          environmentId: envADevId,
          userId: u.id,
          anonymousId: u.anonymousId,
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
          startedAt: new Date(Date.now() - 40000),
          lastActivityAt: new Date(),
        },
      });
      await prisma.event.createMany({
        data: [
          {
            projectId: projectAId,
            environmentId: envADevId,
            sessionId: sess.id,
            userId: u.id,
            eventName: 'page_viewed',
            properties: '{}',
          },
          {
            projectId: projectAId,
            environmentId: envADevId,
            sessionId: sess.id,
            userId: u.id,
            eventName: idx === 2 ? 'checkout_abandoned' : 'error_occurred',
            properties: '{}',
          },
        ],
      });
    }

    // Bot session (must be excluded!)
    await prisma.session.create({
      data: {
        projectId: projectAId,
        environmentId: envADevId,
        anonymousId: `bot_${ts}`,
        userAgent: 'Googlebot/2.1 (+http://www.google.com/bot.html)',
        startedAt: new Date(Date.now() - 30000),
        lastActivityAt: new Date(),
      },
    });

    // Isolated session in Project B (must NOT leak into Project A!)
    await prisma.session.create({
      data: {
        projectId: projectBId,
        environmentId: envBDevId,
        anonymousId: `projB_user_${ts}`,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0',
        startedAt: new Date(Date.now() - 30000),
        lastActivityAt: new Date(),
      },
    });
  });

  afterAll(async () => {
    if (orgId) {
      await prisma.organization.delete({ where: { id: orgId } }).catch(() => {});
    }
  });

  it('deduplicates sessions per user, excludes bots, and isolates environments', async () => {
    const intel = await SilentUsersService.getIntelligence(projectAId, envADevId, { days: 30 });

    expect(intel.kpis.eligibleUsers).toBe(3);
    expect(intel.kpis.respondents).toBe(1);
    expect(intel.kpis.silentUsers).toBe(2);
    expect(intel.dataQuality.excludedBotSessions).toBe(1);
    expect(intel.dataStatus).toBe('insufficient'); // < 10 visitors

    // Verify empty production environment does not leak dev telemetry
    const prodIntel = await SilentUsersService.getIntelligence(projectAId, envAProdId, { days: 30 });
    expect(prodIntel.kpis.eligibleUsers).toBe(0);
    expect(prodIntel.dataStatus).toBe('empty');
  });

  it('excludes single shallow page-view visitors into insufficient_observation segment', async () => {
    const ts = Date.now();
    const shallowUser = await prisma.user.create({
      data: {
        projectId: projectAId,
        environmentId: envADevId,
        anonymousId: `shallow_u_${ts}`,
      },
    });
    const shallowSess = await prisma.session.create({
      data: {
        projectId: projectAId,
        environmentId: envADevId,
        userId: shallowUser.id,
        anonymousId: shallowUser.anonymousId,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0',
        startedAt: new Date(Date.now() - 2000),
        lastActivityAt: new Date(),
      },
    });
    await prisma.event.create({
      data: {
        projectId: projectAId,
        environmentId: envADevId,
        sessionId: shallowSess.id,
        userId: shallowUser.id,
        eventName: 'page_viewed',
        properties: JSON.stringify({ path: '/' }),
      },
    });

    const intel = await SilentUsersService.getIntelligence(projectAId, envADevId, {
      days: 30,
      minSessionSeconds: 5,
      minPageViews: 2,
    });

    // Unique visit immediately updates Eligible Users; within 5s window stays observing before Silent Users
    expect(intel.kpis.eligibleUsers).toBe(4);
    expect(intel.kpis.silentUsers).toBe(2);
    expect(intel.kpis.insufficientObservationCount).toBe(1);
    expect(intel.kpis.nextObservationCheckMs).toBeGreaterThan(0);
    const insuffSeg = intel.segments11.find((s) => s.key === 'insufficient_observation');
    expect(insuffSeg?.eligibleCount).toBe(1);

    // Once observation window (5s) elapses without feedback, visitor becomes Silent User automatically
    await prisma.session.update({
      where: { id: shallowSess.id },
      data: { startedAt: new Date(Date.now() - 8000) },
    });
    const afterWindowIntel = await SilentUsersService.getIntelligence(projectAId, envADevId, {
      days: 30,
      minSessionSeconds: 5,
      minPageViews: 2,
    });
    expect(afterWindowIntel.kpis.eligibleUsers).toBe(4);
    expect(afterWindowIntel.kpis.silentUsers).toBe(3);
    expect(afterWindowIntel.kpis.insufficientObservationCount).toBe(0);
    expect(afterWindowIntel.kpis.responseRatePct).toBe(25); // 1/4

    // When that visitor submits feedback, Respondents updates (+1) and Silent Users decrements (-1)
    const form = await prisma.form.findFirst({ where: { projectId: projectAId, environmentId: envADevId } });
    await prisma.response.create({
      data: {
        formId: form!.id,
        projectId: projectAId,
        environmentId: envADevId,
        sessionId: shallowSess.id,
        userId: shallowUser.id,
        source: 'sdk',
      },
    });
    const afterRespIntel = await SilentUsersService.getIntelligence(projectAId, envADevId, {
      days: 30,
      minSessionSeconds: 5,
      minPageViews: 2,
    });
    expect(afterRespIntel.kpis.eligibleUsers).toBe(4);
    expect(afterRespIntel.kpis.respondents).toBe(2);
    expect(afterRespIntel.kpis.silentUsers).toBe(2);
    expect(afterRespIntel.kpis.responseRatePct).toBe(50); // 2/4
  });

  it('detects 11 segments, live activity, journey funnel, exit points, and deep segments', async () => {
    const intel = await SilentUsersService.getIntelligence(projectAId, envADevId, { days: 30 });

    const mobile = intel.deepSegments.deviceType.find((s) => s.key === 'dev_mobile');
    expect(mobile).toBeDefined();
    expect(mobile?.eligibleCount).toBe(2);
    expect(mobile?.respondentCount).toBe(0);
    expect(mobile?.disparityPp).toBeLessThan(0);

    expect(intel.segments11.length).toBe(11);
    expect(intel.visitorJourney.stages.length).toBeGreaterThanOrEqual(4);
    expect(intel.liveActivity.latestEvents.length).toBeGreaterThan(0);
    expect(intel.segmentOpportunities.length).toBeGreaterThan(0);
    expect(intel.statisticalObservations.length).toBeGreaterThan(0);
  });

  it('tracks targeted forms configured via Forms -> Website Integration & Targeting', async () => {
    const created = await SilentUsersService.createCampaignForm(projectAId, envADevId, {
      name: 'Mobile Safari Checkout Pulse',
      questionTitle: 'Did anything block checkout on mobile?',
      options: ['Payment Error', 'Slow Page', 'Just Browsing'],
      targetSegmentKey: 'checkout_abandoners',
      targetSegmentLabel: 'Checkout Abandoners',
      triggerEvent: 'checkout_abandoned',
      baselineSnapshot: { responseSharePct: 0, populationSharePct: 66.7, disparityPp: -66.7 },
    });

    expect(created.id).toBeTruthy();
    expect(created.questions.length).toBe(2);

    const updatedIntel = await SilentUsersService.getIntelligence(projectAId, envADevId, { days: 30 });
    expect(updatedIntel.campaigns.length).toBe(1);
    expect(updatedIntel.campaigns[0].id).toBe(created.id);
    expect(updatedIntel.campaigns[0].targetSegmentLabel).toBe('Checkout Abandoners');
  });
});
