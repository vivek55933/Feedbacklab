import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import { createApp } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/db';

describe('Acceptance Journeys A-F & Real-Time SDK Tracking Verification', () => {
  let server: http.Server;
  let baseUrl: string;

  let orgId: string;
  let projectId: string;
  let devEnvId: string;
  let sdkKey: string;
  let formId: string;
  let formSlug: string;

  const origin = 'http://localhost:3000';
  const ts = Date.now();

  beforeAll(async () => {
    const app = createApp();
    server = app.listen(0);
    const addr = server.address() as any;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const org = await prisma.organization.create({
      data: { name: `Acceptance Test Org ${ts}`, slug: `acc-org-${ts}` },
    });
    orgId = org.id;

    sdkKey = `pk_dev_acc_${ts}`;
    const project = await prisma.project.create({
      data: {
        organizationId: org.id,
        name: `Acme Store Acceptance ${ts}`,
        slug: `acme-acc-${ts}`,
        environments: {
          create: [{ name: 'Development', slug: 'development' }],
        },
      },
      include: { environments: true },
    });
    projectId = project.id;
    devEnvId = project.environments[0].id;

    await prisma.allowedDomain.create({
      data: {
        projectId,
        environmentId: devEnvId,
        domain: origin,
      },
    });

    await prisma.sDKKey.create({
      data: {
        projectId,
        environmentId: devEnvId,
        key: sdkKey,
        keyType: 'publishable',
        name: 'Acceptance Storefront Key',
      },
    });

    const form = await prisma.form.create({
      data: {
        projectId,
        environmentId: devEnvId,
        name: 'Store Checkout Pulse',
        slug: `store-pulse-${ts}`,
        shareId: `share-${ts}`,
        status: 'active',
        questions: {
          create: [
            {
              type: 'rating',
              title: 'How was your shopping experience?',
              isRequired: true,
              orderIndex: 0,
            },
          ],
        },
      },
    });
    formId = form.id;
    formSlug = form.slug;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    if (orgId) {
      await prisma.organization.delete({ where: { id: orgId } }).catch(() => {});
    }
  });

  it('fixes StrictMode duplicate sessions and enforces eventId idempotency with anonymous user linking', async () => {
    const anonStrict = `anon_strict_${ts}`;

    // Rapid double /sdk/session calls (simulating React StrictMode / init + startSession)
    const sRes1 = await fetch(`${baseUrl}/api/v1/sdk/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ publishableKey: sdkKey, anonymousId: anonStrict, origin }),
    });
    const sJson1 = await sRes1.json();
    expect(sRes1.status).toBe(200);
    const firstSessionId = sJson1.data.sessionId;

    const sRes2 = await fetch(`${baseUrl}/api/v1/sdk/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ publishableKey: sdkKey, anonymousId: anonStrict, origin }),
    });
    const sJson2 = await sRes2.json();
    expect(sJson2.data.sessionId).toBe(firstSessionId);

    const dbSessions = await prisma.session.count({
      where: { projectId, environmentId: devEnvId, anonymousId: anonStrict },
    });
    expect(dbSessions).toBe(1);

    // Duplicate eventId retry must deduplicate
    const eventId = `evt_dedupe_${ts}`;
    const ev1 = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        publishableKey: sdkKey,
        sessionId: firstSessionId,
        anonymousId: anonStrict,
        eventName: 'page_viewed',
        eventId,
        properties: { path: '/' },
        origin,
      }),
    });
    const evJson1 = await ev1.json();
    expect(ev1.status).toBe(200);
    expect(evJson1.data.deduplicated).toBeFalsy();

    const ev2 = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        publishableKey: sdkKey,
        sessionId: firstSessionId,
        anonymousId: anonStrict,
        eventName: 'page_viewed',
        eventId,
        properties: { path: '/' },
        origin,
      }),
    });
    const evJson2 = await ev2.json();
    expect(ev2.status).toBe(200);
    expect(evJson2.data.deduplicated).toBe(true);

    // Verify userId was linked automatically via anonymousId without external userId
    const createdEvent = await prisma.event.findUnique({ where: { id: evJson1.data.eventId } });
    expect(createdEvent?.userId).toBeTruthy();

    // Shallow visitor (only 1 page_viewed) stays in insufficient_observation until further activity
    const intel = await fetch(
      `${baseUrl}/api/v1/projects/${projectId}/analytics/silent-users?environmentId=${devEnvId}`
    ).then((r) => r.json());
    expect(intel.data.kpis.insufficientObservationCount).toBe(1);
    expect(intel.data.dataQuality.duplicateEventsDetected).toBeGreaterThanOrEqual(1);
  });

  it('verifies Journey A (Silent visitor) and Journey B (Respondent)', async () => {
    // Journey A: silent multi-page + product browser
    const silentAnon = `anon_silent_a_${ts}`;
    const sA = await fetch(`${baseUrl}/api/v1/sdk/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        publishableKey: sdkKey,
        anonymousId: silentAnon,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1',
        origin,
      }),
    }).then((r) => r.json());

    for (const [idx, step] of [
      { eventName: 'page_viewed', props: { path: '/' } },
      { eventName: 'category_viewed', props: { category: 'Audio', path: '/category/audio' } },
      { eventName: 'product_viewed', props: { productName: 'Studio ANC Headphones', path: '/products/prod_anc' } },
    ].entries()) {
      await fetch(`${baseUrl}/api/v1/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify({
          publishableKey: sdkKey,
          sessionId: sA.data.sessionId,
          anonymousId: silentAnon,
          eventName: step.eventName,
          eventId: `ja_${idx}_${ts}`,
          properties: step.props,
          origin,
        }),
      });
    }

    // Journey B: form viewer & respondent
    const respAnon = `anon_resp_b_${ts}`;
    const sB = await fetch(`${baseUrl}/api/v1/sdk/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ publishableKey: sdkKey, anonymousId: respAnon, origin }),
    }).then((r) => r.json());

    await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        publishableKey: sdkKey,
        sessionId: sB.data.sessionId,
        anonymousId: respAnon,
        eventName: 'feedback_form_viewed',
        eventId: `jb_view_${ts}`,
        properties: { path: '/', formId },
        origin,
      }),
    });

    const respSubmit = await fetch(`${baseUrl}/api/v1/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        publishableKey: sdkKey,
        formId,
        sessionId: sB.data.sessionId,
        anonymousId: respAnon,
        source: 'sdk',
        answers: [{ questionId: (await prisma.formQuestion.findFirst({ where: { formId } }))!.id, ratingValue: 5 }],
      }),
    });
    expect(respSubmit.status).toBe(201);

    const intel = await fetch(
      `${baseUrl}/api/v1/projects/${projectId}/analytics/silent-users?environmentId=${devEnvId}`
    ).then((r) => r.json());

    expect(intel.data.kpis.respondents).toBe(1);
    expect(intel.data.kpis.silentUsers).toBeGreaterThanOrEqual(1);
    const prodBrowsers = intel.data.segments11.find((s: any) => s.key === 'product_browsers');
    expect(prodBrowsers.eligibleCount).toBeGreaterThanOrEqual(1);
  });

  it('verifies Journey C (Cart abandonment) and Journey D (Returning visitor across sessions)', async () => {
    const returnAnon = `anon_ret_${ts}`;
    const extId = `cust_ret_${ts}`;

    // Session 1: product viewed + added to cart + checkout started + abandoned + exited
    const s1 = await fetch(`${baseUrl}/api/v1/sdk/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ publishableKey: sdkKey, anonymousId: returnAnon, origin }),
    }).then((r) => r.json());

    await fetch(`${baseUrl}/api/v1/identify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        publishableKey: sdkKey,
        sessionId: s1.data.sessionId,
        anonymousId: returnAnon,
        userId: extId,
        traits: { tier: 'vip' },
        origin,
      }),
    });

    for (const [idx, ev] of [
      { eventName: 'product_viewed', props: { productName: 'PulseFit Watch', path: '/products/watch' } },
      { eventName: 'product_added_to_cart', props: { productName: 'PulseFit Watch', path: '/products/watch' } },
      { eventName: 'checkout_started', props: { path: '/checkout' } },
      { eventName: 'checkout_abandoned', props: { path: '/checkout', exitReason: 'High shipping fee' } },
      { eventName: 'page_exited', props: { path: '/checkout', durationSeconds: 25 } },
    ].entries()) {
      await fetch(`${baseUrl}/api/v1/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify({
          publishableKey: sdkKey,
          sessionId: s1.data.sessionId,
          anonymousId: returnAnon,
          userId: extId,
          eventName: ev.eventName,
          eventId: `jc_${idx}_${ts}`,
          properties: ev.props,
          origin,
        }),
      });
    }

    // Backdate s1 to simulate returning visit on a later session
    await prisma.session.update({
      where: { id: s1.data.sessionId },
      data: { startedAt: new Date(Date.now() - 3600000), lastActivityAt: new Date(Date.now() - 3500000) },
    });

    // Session 2 (Returning visitor revisit with same user identity)
    const s2 = await fetch(`${baseUrl}/api/v1/sdk/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        publishableKey: sdkKey,
        anonymousId: returnAnon,
        userId: extId,
        forceNew: true,
        origin,
      }),
    }).then((r) => r.json());
    expect(s2.data.sessionId).toBeTruthy();
    expect(s2.data.sessionId).not.toBe(s1.data.sessionId);

    const intel = await fetch(
      `${baseUrl}/api/v1/projects/${projectId}/analytics/silent-users?environmentId=${devEnvId}`
    ).then((r) => r.json());

    const checkoutAbandon = intel.data.segments11.find((s: any) => s.key === 'checkout_abandoners');
    expect(checkoutAbandon.eligibleCount).toBeGreaterThanOrEqual(1);
    const returningSeg = intel.data.segments11.find((s: any) => s.key === 'returning_visitors');
    expect(returningSeg.eligibleCount).toBeGreaterThanOrEqual(1);

    const checkoutExit = intel.data.exitPointAnalysis.find((e: any) => e.exitPage === '/checkout');
    expect(checkoutExit).toBeDefined();
    expect(checkoutExit.explanationIsCollected).toBe(true);
    expect(checkoutExit.possibleExplanation).toContain('High shipping fee');
  });

  it('verifies Journey E (SSE Live Telemetry Stream) and Journey F (Campaign workflow in Forms)', async () => {
    // Journey F: Configure Website Integration & Targeting on existing Form
    const updateRes = await fetch(`${baseUrl}/api/v1/forms/${formId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Store Checkout Pulse',
        status: 'active',
        settings: {
          thankYouTitle: 'Thanks!',
          thankYouMessage: 'Received.',
          targeting: {
            enabled: true,
            websiteDomain: origin,
            targetSegments: ['checkout_abandoners'],
            triggerEvent: 'checkout_abandoned',
            pagePattern: '/checkout*',
            deviceTarget: 'all',
            frequencyDays: 7,
            campaignStatus: 'active',
            baselineSnapshot: { responseSharePct: 0 },
          },
        },
      }),
    });
    expect(updateRes.status).toBe(200);

    // Verify /api/v1/sdk/forms exposes targeted form for Acme Store
    const sdkFormsRes = await fetch(
      `${baseUrl}/api/v1/sdk/forms?key=${encodeURIComponent(sdkKey)}`,
      { headers: { Origin: origin } }
    );
    const sdkFormsJson = await sdkFormsRes.json();
    expect(sdkFormsRes.status).toBe(200);
    const targetedForm = sdkFormsJson.data.find((f: any) => f.slug === formSlug);
    expect(targetedForm?.targeting?.enabled).toBe(true);
    expect(targetedForm?.targeting?.triggerEvent).toBe('checkout_abandoned');

    // Verify Before & After tracking sees it in SilentUsersService
    const intel = await fetch(
      `${baseUrl}/api/v1/projects/${projectId}/analytics/silent-users?environmentId=${devEnvId}`
    ).then((r) => r.json());
    expect(intel.data.campaigns.some((c: any) => c.id === formId)).toBe(true);

    // Journey E: Open SSE stream and confirm incoming event triggers notification
    const controller = new AbortController();
    const ssePromise = (async () => {
      const res = await fetch(
        `${baseUrl}/api/v1/projects/${projectId}/events/stream?environmentId=${devEnvId}`,
        { signal: controller.signal }
      );
      const reader = res.body!.getReader();
      let receivedText = '';
      for (let i = 0; i < 4; i++) {
        const { value, done } = await reader.read();
        if (done) break;
        receivedText += new TextDecoder().decode(value);
        if (receivedText.includes('search_performed')) break;
      }
      return receivedText;
    })();

    // Give SSE listener a brief moment to register
    await new Promise((r) => setTimeout(r, 80));

    await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        publishableKey: sdkKey,
        anonymousId: `anon_sse_${ts}`,
        eventName: 'search_performed',
        eventId: `je_sse_${ts}`,
        properties: { query: 'headphones', path: '/search' },
        origin,
      }),
    });

    const ssePayload = await ssePromise;
    controller.abort();
    expect(ssePayload).toContain('connected');
    expect(ssePayload).toContain('search_performed');
  });
});
