import { prisma } from '../db';
import crypto from 'crypto';
import { WebhookService } from './webhookService';
import { ingestionDiagnostics } from './ingestionDiagnostics';
import { WebhookEvents } from '@feedbacklab/shared';

export interface SilentUsersConfig {
  days?: number;
  website?: string;
  segmentFilter?: string;
  activeTimeoutMinutes?: number;
  minSessionSeconds?: number;
  minPageViews?: number;
  frequencyCapDays?: number;
  activeEvents?: string[];
  inviteEvents?: string[];
  errorEvents?: string[];
}

export interface SegmentSummary {
  key: string;
  label: string;
  dimension: string;
  description: string;
  criteriaTooltip: string;
  eligibleCount: number;
  respondentCount: number;
  silentCount: number;
  trafficSharePct: number;
  responseSharePct: number;
  responseRatePct: number;
  disparityPp: number;
  sampleSufficient: boolean;
  confidence: 'High' | 'Moderate' | 'Low Sample';
  status: 'Underrepresented' | 'Balanced' | 'Overrepresented';
  sampleVisitors: Array<{
    visitorLabel: string;
    device: string;
    sessions: number;
    events: number;
    responded: boolean;
    lastPage: string;
  }>;
}

export interface ExplainableInsight {
  id: string;
  kind: 'statistical' | 'ai_hypothesis';
  title: string;
  observation: string;
  supportingData: string;
  segment: string;
  sampleSize: number;
  timePeriod: string;
  confidence: 'High' | 'Moderate' | 'Directional (Low Sample)';
  suggestedImprovement: string;
}

const DEFAULT_ACTIVE_EVENTS = [
  'feature_used',
  'search_performed',
  'category_viewed',
  'product_viewed',
  'product_added_to_cart',
  'product_removed_from_cart',
  'product_quantity_updated',
  'wishlist_added',
  'checkout_started',
  'checkout_completed',
  'purchase_completed',
  'movie_watched',
  'cart_added',
  'form_submitted',
  'feedback_submitted',
  'user_identified',
];

const DEFAULT_INVITE_EVENTS = [
  'feedback_form_viewed',
  'feedback_button_clicked',
  'feedback_opened',
  'form_opened',
  'prompt_shown',
  'survey_invited',
  'survey_dismissed',
];

const DEFAULT_FRICTION_EVENTS = [
  'checkout_abandoned',
  'error_occurred',
  'payment_failed',
  'api_error',
  'rage_click',
  'search_no_results',
  'movie_skipped',
];

const BOT_REGEX = /bot|crawler|spider|headless|slurp|bingpreview|curl|wget/i;

function safeJsonParse(raw: string | null | undefined): Record<string, any> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function parseUserAgentDetails(userAgent: string | null): {
  deviceCategory: 'Mobile' | 'Tablet' | 'Desktop' | 'Other';
  browser: string;
  os: string;
  label: string;
} {
  const ua = (userAgent || '').toLowerCase();
  if (!ua) {
    return { deviceCategory: 'Other', browser: 'Unknown', os: 'Unknown', label: 'Unknown Client' };
  }

  let deviceCategory: 'Mobile' | 'Tablet' | 'Desktop' | 'Other' = 'Desktop';
  if (/ipad|tablet/.test(ua)) deviceCategory = 'Tablet';
  else if (/iphone|ipod|android.*mobile|mobile/.test(ua)) deviceCategory = 'Mobile';
  else if (!/windows|macintosh|mac os|linux|x11/.test(ua)) deviceCategory = 'Other';

  let os = 'Other OS';
  if (/iphone|ipad|ipod/.test(ua)) os = 'iOS';
  else if (/android/.test(ua)) os = 'Android';
  else if (/macintosh|mac os x/.test(ua)) os = 'macOS';
  else if (/windows/.test(ua)) os = 'Windows';
  else if (/linux|x11/.test(ua)) os = 'Linux';

  let browser = 'Other Browser';
  if (/edg\//.test(ua) || /edgios/.test(ua)) browser = 'Edge';
  else if (/chrome|crios/.test(ua) && !/edg/.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/.test(ua)) browser = 'Firefox';
  else if (/safari/.test(ua) && !/chrome|crios/.test(ua)) browser = 'Safari';

  return {
    deviceCategory,
    browser,
    os,
    label: `${deviceCategory} ${browser} (${os})`,
  };
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

function extractPath(props: Record<string, any>): string | null {
  if (typeof props.path === 'string' && props.path.trim()) return props.path.trim();
  if (typeof props.page === 'string' && props.page.trim()) return props.page.trim();
  if (typeof props.url === 'string' && props.url.trim()) {
    try {
      return new URL(props.url).pathname || '/';
    } catch {
      return props.url.trim();
    }
  }
  return null;
}

function extractProduct(props: Record<string, any>): string | null {
  const candidates = [props.productName, props.product_name, props.itemName, props.name, props.movieTitle, props.title, props.productId];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  return null;
}

function anonymizeVisitorLabel(externalUserId: string | null, anonymousId: string): string {
  if (externalUserId) {
    return `User ${externalUserId.slice(0, 14)}`;
  }
  const suffix = anonymousId.replace(/^anon_/, '').slice(0, 6);
  return `Visitor #${suffix}`;
}

export class SilentUsersService {
  public static async getIntelligence(
    projectId: string,
    environmentId: string,
    config: SilentUsersConfig = {}
  ) {
    const days = Math.min(Math.max(Number(config.days) || 30, 1), 365);
    const activeTimeoutMinutes = Math.min(Math.max(Number(config.activeTimeoutMinutes) || 15, 1), 120);
    const minSessionSeconds = config.minSessionSeconds !== undefined ? Math.max(0, Number(config.minSessionSeconds)) : 15;
    const minPageViews = config.minPageViews !== undefined ? Math.max(1, Number(config.minPageViews)) : 2;
    const frequencyCapDays = config.frequencyCapDays !== undefined ? Math.max(1, Number(config.frequencyCapDays)) : 7;
    const websiteFilter = config.website && config.website !== 'all' ? config.website.toLowerCase() : null;

    const activeEventSet = new Set(
      (config.activeEvents?.length ? config.activeEvents : DEFAULT_ACTIVE_EVENTS).map((e) => e.toLowerCase())
    );
    const inviteEventSet = new Set(
      (config.inviteEvents?.length ? config.inviteEvents : DEFAULT_INVITE_EVENTS).map((e) => e.toLowerCase())
    );
    const frictionEventSet = new Set(
      (config.errorEvents?.length ? config.errorEvents : DEFAULT_FRICTION_EVENTS).map((e) => e.toLowerCase())
    );

    const now = Date.now();
    const sinceDate = new Date(now - days * 86400000);
    const priorSinceDate = new Date(now - days * 2 * 86400000);

    const [allSessionsWindow, allEventsWindow, allResponsesWindow, priorEvents, priorSessions, priorResponses, users, forms, sdkKeys] =
      await Promise.all([
        prisma.session.findMany({
          where: { projectId, environmentId, startedAt: { gte: sinceDate } },
          include: { user: { include: { traits: true } } },
          orderBy: { startedAt: 'asc' },
        }),
        prisma.event.findMany({
          where: { projectId, environmentId, timestamp: { gte: sinceDate } },
          orderBy: { timestamp: 'asc' },
        }),
        prisma.response.findMany({
          where: { projectId, environmentId, submittedAt: { gte: sinceDate } },
          include: { user: { include: { traits: true } }, session: true },
          orderBy: { submittedAt: 'desc' },
        }),
        prisma.event.findMany({
          where: { projectId, environmentId, timestamp: { gte: priorSinceDate, lt: sinceDate } },
          select: { userId: true, sessionId: true, eventName: true, origin: true },
        }),
        prisma.session.findMany({
          where: { projectId, environmentId, startedAt: { gte: priorSinceDate, lt: sinceDate } },
          select: { id: true, userId: true, anonymousId: true, origin: true, userAgent: true },
        }),
        prisma.response.findMany({
          where: { projectId, environmentId, submittedAt: { gte: priorSinceDate, lt: sinceDate } },
          select: { id: true, userId: true, sessionId: true, origin: true },
        }),
        prisma.user.findMany({
          where: { projectId, environmentId },
          include: { traits: true },
        }),
        prisma.form.findMany({
          where: { projectId, environmentId },
          include: { _count: { select: { responses: true } } },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.sDKKey.findMany({
          where: { projectId, environmentId },
          select: { keyType: true, lastUsedAt: true },
        }),
      ]);

    // Collect distinct websites (origins) before applying website filter
    const websiteSet = new Set<string>();
    for (const s of allSessionsWindow) if (s.origin) websiteSet.add(s.origin);
    for (const e of allEventsWindow) if (e.origin) websiteSet.add(e.origin);
    const availableWebsites = Array.from(websiteSet).sort();

    const matchesWebsite = (origin: string | null | undefined) =>
      !websiteFilter || (origin || '').toLowerCase() === websiteFilter;

    const sessions = allSessionsWindow.filter((s) => matchesWebsite(s.origin));
    const events = allEventsWindow.filter((e) => matchesWebsite(e.origin));
    const responses = allResponsesWindow.filter((r) => matchesWebsite(r.origin));

    const userLookup = new Map(users.map((u) => [u.id, u]));

    interface VisitorRecord {
      key: string;
      visitorLabel: string;
      userId: string | null;
      anonymousId: string;
      externalUserId: string | null;
      firstSeenAt: Date | null;
      traits: Record<string, string>;
      sessions: typeof sessions;
      events: typeof events;
      responses: typeof responses;
      sessionDurationSeconds: number;
      userAgent: string | null;
      uaDetails: ReturnType<typeof parseUserAgentDetails>;
      origin: string | null;
      pageViews: number;
      uniquePages: Set<string>;
      entryPage: string | null;
      exitPage: string | null;
      previousBeforeExit: string | null;
      productViews: number;
      viewedProducts: Set<string>;
      viewedCategories: Set<string>;
      searches: number;
      cartAdds: number;
      cartRemovals: number;
      checkoutStarted: boolean;
      checkoutCompleted: boolean;
      checkoutAbandoned: boolean;
      promptViewed: boolean;
      frictionCount: number;
      activeActionsCount: number;
      monetaryValue: number | null;
      lastActivityAt: Date | null;
      isEligible: boolean;
    }

    const visitors = new Map<string, VisitorRecord>();
    const sessionToVisitorKey = new Map<string, string>();
    let excludedBotSessions = 0;

    const getOrCreateVisitor = (
      userId: string | null,
      anonymousId: string | null,
      fallbackKey: string
    ): VisitorRecord => {
      const userObj = userId ? userLookup.get(userId) : undefined;
      const key = userId ? `u:${userId}` : anonymousId ? `a:${anonymousId}` : fallbackKey;

      let existing = visitors.get(key);
      if (!existing) {
        const traitMap: Record<string, string> = {};
        if (userObj?.traits) {
          for (const t of userObj.traits) traitMap[t.key.toLowerCase()] = t.value;
        }
        const anon = anonymousId || userObj?.anonymousId || fallbackKey;
        const ext = userObj?.externalUserId || null;
        existing = {
          key,
          visitorLabel: anonymizeVisitorLabel(ext, anon),
          userId: userId || null,
          anonymousId: anon,
          externalUserId: ext,
          firstSeenAt: userObj?.firstSeenAt || null,
          traits: traitMap,
          sessions: [],
          events: [],
          responses: [],
          sessionDurationSeconds: 0,
          userAgent: null,
          uaDetails: parseUserAgentDetails(null),
          origin: null,
          pageViews: 0,
          uniquePages: new Set(),
          entryPage: null,
          exitPage: null,
          previousBeforeExit: null,
          productViews: 0,
          viewedProducts: new Set(),
          viewedCategories: new Set(),
          searches: 0,
          cartAdds: 0,
          cartRemovals: 0,
          checkoutStarted: false,
          checkoutCompleted: false,
          checkoutAbandoned: false,
          promptViewed: false,
          frictionCount: 0,
          activeActionsCount: 0,
          monetaryValue: null,
          lastActivityAt: null,
          isEligible: false,
        };
        visitors.set(key, existing);
      }
      return existing;
    };

    for (const s of sessions) {
      if (BOT_REGEX.test(s.userAgent || '')) {
        excludedBotSessions++;
        continue;
      }
      const v = getOrCreateVisitor(s.userId, s.anonymousId, `s:${s.id}`);
      v.sessions.push(s);
      if (!v.userAgent && s.userAgent) {
        v.userAgent = s.userAgent;
        v.uaDetails = parseUserAgentDetails(s.userAgent);
      }
      if (!v.origin && s.origin) v.origin = s.origin;
      if (!v.externalUserId && s.user?.externalUserId) {
        v.externalUserId = s.user.externalUserId;
        v.visitorLabel = anonymizeVisitorLabel(v.externalUserId, v.anonymousId);
      }
      if (!v.firstSeenAt && s.user?.firstSeenAt) v.firstSeenAt = s.user.firstSeenAt;
      if (s.user?.traits) {
        for (const t of s.user.traits) v.traits[t.key.toLowerCase()] = t.value;
      }

      const durSec = Math.max(0, (s.lastActivityAt.getTime() - s.startedAt.getTime()) / 1000);
      v.sessionDurationSeconds += durSec;
      if (!v.lastActivityAt || s.lastActivityAt > v.lastActivityAt) {
        v.lastActivityAt = s.lastActivityAt;
      }
      sessionToVisitorKey.set(s.id, v.key);
    }

    // Track per-page & per-product counts
    const pageStatsMap = new Map<string, { path: string; views: number; visitors: Set<string> }>();
    const productStatsMap = new Map<string, { product: string; views: number; visitors: Set<string> }>();

    let missingPropsInDb = 0;
    let unidentifiedEventsInDb = 0;

    for (const ev of events) {
      const mappedKey = ev.sessionId ? sessionToVisitorKey.get(ev.sessionId) : undefined;
      const v = mappedKey
        ? visitors.get(mappedKey)!
        : getOrCreateVisitor(ev.userId, null, `e:${ev.id}`);

      if (!ev.sessionId) unidentifiedEventsInDb++;

      v.events.push(ev);
      if (!v.origin && ev.origin) v.origin = ev.origin;
      if (!v.lastActivityAt || ev.timestamp > v.lastActivityAt) {
        v.lastActivityAt = ev.timestamp;
      }

      const evName = ev.eventName.toLowerCase();
      const props = safeJsonParse(ev.properties);
      const propKeys = Object.keys(props).filter((k) => k !== '_eventId');
      if (propKeys.length === 0 && evName !== 'session_started') missingPropsInDb++;

      const path = extractPath(props);
      if (evName === 'page_viewed' || evName === 'category_viewed' || evName === 'product_viewed') {
        if (evName === 'page_viewed') v.pageViews++;
        if (path) {
          if (!v.entryPage) v.entryPage = path;
          if (v.exitPage && v.exitPage !== path) {
            v.previousBeforeExit = v.exitPage;
          }
          v.exitPage = path;
          v.uniquePages.add(path);

          if (evName === 'page_viewed') {
            const ps = pageStatsMap.get(path) || { path, views: 0, visitors: new Set() };
            ps.views++;
            ps.visitors.add(v.key);
            pageStatsMap.set(path, ps);
          }
        }
      }

      if (evName === 'page_exited' || evName === 'page_duration') {
        if (path) {
          if (typeof props.previousPath === 'string' && props.previousPath) {
            v.previousBeforeExit = props.previousPath;
          } else if (v.exitPage && v.exitPage !== path) {
            v.previousBeforeExit = v.exitPage;
          }
          v.exitPage = path;
        }
        if (typeof props.durationSeconds === 'number' && props.durationSeconds > 0 && v.sessionDurationSeconds === 0) {
          v.sessionDurationSeconds += props.durationSeconds;
        }
      }

      if (evName === 'category_viewed' && typeof props.category === 'string') {
        v.viewedCategories.add(props.category);
      }

      if (evName === 'product_viewed' || evName === 'movie_viewed') {
        v.productViews++;
        const prod = extractProduct(props);
        if (prod) {
          v.viewedProducts.add(prod);
          const pst = productStatsMap.get(prod) || { product: prod, views: 0, visitors: new Set() };
          pst.views++;
          pst.visitors.add(v.key);
          productStatsMap.set(prod, pst);
        }
      }

      if (evName === 'search_performed' || evName === 'search_no_results') v.searches++;
      if (evName === 'product_added_to_cart' || evName === 'cart_added') v.cartAdds++;
      if (evName === 'product_removed_from_cart') v.cartRemovals++;
      if (evName === 'checkout_started') v.checkoutStarted = true;
      if (evName === 'checkout_completed' || evName === 'purchase_completed') v.checkoutCompleted = true;
      if (evName === 'checkout_abandoned') v.checkoutAbandoned = true;

      if (inviteEventSet.has(evName)) v.promptViewed = true;
      if (frictionEventSet.has(evName)) v.frictionCount++;
      if (activeEventSet.has(evName)) v.activeActionsCount++;

      const rawVal = props.orderValue ?? props.cartValue ?? props.cart_value ?? props.amount ?? props.total;
      if (typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal > 0) {
        v.monetaryValue = (v.monetaryValue ?? 0) + rawVal;
      }
    }

    for (const resp of responses) {
      const mappedKey = resp.sessionId ? sessionToVisitorKey.get(resp.sessionId) : undefined;
      const v = mappedKey
        ? visitors.get(mappedKey)!
        : getOrCreateVisitor(resp.userId, resp.session?.anonymousId || null, `r:${resp.id}`);

      v.responses.push(resp);
      if (!v.origin && resp.origin) v.origin = resp.origin;
      if (!v.userAgent && resp.session?.userAgent) {
        v.userAgent = resp.session.userAgent;
        v.uaDetails = parseUserAgentDetails(resp.session.userAgent);
      }
      if (!v.lastActivityAt || resp.submittedAt > v.lastActivityAt) {
        v.lastActivityAt = resp.submittedAt;
      }
    }

    // Synchronize Eligible Users, Respondents, Silent Users, and Observing Window
    // 1. Every unique non-bot visitor who visits in the window is counted in Eligible Users.
    // 2. Any eligible visitor who submits feedback is counted in Respondents.
    // 3. Any eligible visitor who does not submit feedback is counted in Silent Users once the
    //    defined observation period or meaningful engagement threshold has been reached.
    const allVisitors = Array.from(visitors.values());
    const eligibleVisitors: VisitorRecord[] = [];
    const respondentsList: VisitorRecord[] = [];
    const silentList: VisitorRecord[] = [];
    const insufficientObservationVisitors: VisitorRecord[] = [];
    let nextObservationCheckMs: number | null = null;

    for (const v of allVisitors) {
      v.isEligible = true;
      eligibleVisitors.push(v);

      const hasSubmitted = v.responses.length > 0;
      if (hasSubmitted) {
        respondentsList.push(v);
        continue;
      }

      const hasDeepEngagement =
        v.activeActionsCount > 0 ||
        v.productViews > 0 ||
        v.cartAdds > 0 ||
        v.checkoutStarted ||
        v.searches > 0 ||
        v.promptViewed;
      const meaningfulEvents = v.events.filter(
        (e) => e.eventName.toLowerCase() !== 'session_started'
      );
      const hasExited = v.events.some((e) => e.eventName.toLowerCase() === 'page_exited');

      const activityTimes: number[] = [];
      for (const s of v.sessions) activityTimes.push(s.startedAt.getTime());
      for (const e of v.events) activityTimes.push(e.timestamp.getTime());
      const firstActivityMs = activityTimes.length > 0 ? Math.min(...activityTimes) : null;
      const elapsedObservationSec = firstActivityMs
        ? Math.max(v.sessionDurationSeconds, (now - firstActivityMs) / 1000)
        : v.sessionDurationSeconds;

      const observationComplete =
        hasDeepEngagement ||
        v.pageViews >= minPageViews ||
        elapsedObservationSec >= minSessionSeconds ||
        meaningfulEvents.length >= 2 ||
        hasExited;

      if (observationComplete) {
        silentList.push(v);
      } else {
        insufficientObservationVisitors.push(v);
        const remainingMs = Math.max(500, Math.ceil((minSessionSeconds - elapsedObservationSec) * 1000));
        if (nextObservationCheckMs === null || remainingMs < nextObservationCheckMs) {
          nextObservationCheckMs = Math.min(15000, remainingMs);
        }
      }
    }

    const eligibleCount = eligibleVisitors.length;
    const respondentCount = respondentsList.length;
    const silentCount = silentList.length;

    // Consistent formula: Response Rate = Eligible unique visitors who submitted feedback / Eligible unique visitors * 100
    const responseRatePct =
      eligibleCount > 0 ? Number(((respondentCount / eligibleCount) * 100).toFixed(1)) : 0;
    const silentRatePct =
      eligibleCount > 0 ? Number(((silentCount / eligibleCount) * 100).toFixed(1)) : 0;

    // Invited / prompt-exposed visitors
    const promptExposedVisitors = eligibleVisitors.filter((v) => v.promptViewed || v.responses.length > 0);
    const promptConversionPct =
      promptExposedVisitors.length > 0
        ? Number(((respondentCount / promptExposedVisitors.length) * 100).toFixed(1))
        : null;

    const isReturningVisitor = (v: VisitorRecord) => {
      if (v.sessions.length > 1) return true;
      if (v.firstSeenAt && v.sessions[0]?.startedAt) {
        return v.sessions[0].startedAt.getTime() - v.firstSeenAt.getTime() > 3600000;
      }
      return false;
    };

    const isViewOnlyVisitor = (v: VisitorRecord) =>
      v.activeActionsCount === 0 && v.productViews === 0 && v.cartAdds === 0 && !v.checkoutStarted && v.searches === 0;

    // Helper to build a SegmentSummary
    const toSegmentSummary = (
      key: string,
      label: string,
      dimension: string,
      description: string,
      criteriaTooltip: string,
      subset: VisitorRecord[],
      denominatorTotal: number = eligibleCount
    ): SegmentSummary => {
      const count = subset.length;
      const respCount = subset.filter((v) => v.responses.length > 0).length;
      const silCount = count - respCount;
      const trafficSharePct = denominatorTotal > 0 ? Number(((count / denominatorTotal) * 100).toFixed(1)) : 0;
      const responseSharePct = respondentCount > 0 ? Number(((respCount / respondentCount) * 100).toFixed(1)) : 0;
      const segResponseRatePct = count > 0 ? Number(((respCount / count) * 100).toFixed(1)) : 0;
      const disparityPp = Number((responseSharePct - trafficSharePct).toFixed(1));
      const confidence: SegmentSummary['confidence'] =
        count >= 30 ? 'High' : count >= 10 ? 'Moderate' : 'Low Sample';

      let status: SegmentSummary['status'] = 'Balanced';
      if (disparityPp <= -5) status = 'Underrepresented';
      else if (disparityPp >= 5) status = 'Overrepresented';

      return {
        key,
        label,
        dimension,
        description,
        criteriaTooltip,
        eligibleCount: count,
        respondentCount: respCount,
        silentCount: silCount,
        trafficSharePct,
        responseSharePct,
        responseRatePct: segResponseRatePct,
        disparityPp,
        sampleSufficient: count >= 10,
        confidence,
        status,
        sampleVisitors: subset.slice(0, 8).map((v) => ({
          visitorLabel: v.visitorLabel,
          device: v.uaDetails.label,
          sessions: v.sessions.length,
          events: v.events.length,
          responded: v.responses.length > 0,
          lastPage: v.exitPage || v.entryPage || '/',
        })),
      };
    };

    // PRIORITY 3: All 11 Visitor Segments
    const segments11: SegmentSummary[] = [
      toSegmentSummary(
        'new_visitors',
        'New Visitors',
        'classification',
        'First-time eligible visitors within the observation window.',
        'Eligible visitors with 1 session and firstSeenAt within current window.',
        eligibleVisitors.filter((v) => !isReturningVisitor(v))
      ),
      toSegmentSummary(
        'returning_visitors',
        'Returning Visitors',
        'classification',
        'Visitors returning across multiple sessions.',
        'Eligible visitors with 2+ sessions or prior firstSeenAt > 1h before latest session.',
        eligibleVisitors.filter((v) => isReturningVisitor(v))
      ),
      toSegmentSummary(
        'view_only_visitors',
        'View-Only Visitors',
        'classification',
        'Visitors who browsed pages without deeper product, search, cart, or feature actions.',
        'Eligible visitors with 0 active/product/search/cart/checkout actions.',
        eligibleVisitors.filter((v) => isViewOnlyVisitor(v))
      ),
      toSegmentSummary(
        'engaged_non_respondents',
        'Engaged Visitors (No Feedback)',
        'classification',
        'Active visitors who interacted with features/products without submitting feedback.',
        'Eligible visitors with >=1 active action and 0 submitted responses.',
        silentList.filter((v) => !isViewOnlyVisitor(v))
      ),
      toSegmentSummary(
        'product_browsers',
        'Product Browsers',
        'classification',
        'Visitors who viewed products or categories.',
        'Eligible visitors firing product_viewed, category_viewed, or movie_viewed.',
        eligibleVisitors.filter((v) => v.productViews > 0 || v.viewedCategories.size > 0)
      ),
      toSegmentSummary(
        'search_users',
        'Search Users',
        'classification',
        'Visitors who performed site or catalog searches.',
        'Eligible visitors firing search_performed or search_no_results.',
        eligibleVisitors.filter((v) => v.searches > 0)
      ),
      toSegmentSummary(
        'cart_abandoners',
        'Cart Abandoners',
        'classification',
        'Visitors who added items to cart without completing checkout.',
        'Visitors with product_added_to_cart > 0 and no checkout_completed.',
        eligibleVisitors.filter((v) => v.cartAdds > 0 && !v.checkoutCompleted)
      ),
      toSegmentSummary(
        'checkout_abandoners',
        'Checkout Abandoners',
        'classification',
        'Visitors who started checkout and exited without completing purchase.',
        'Visitors with checkout_started/checkout_abandoned and no checkout_completed.',
        eligibleVisitors.filter((v) => (v.checkoutStarted || v.checkoutAbandoned) && !v.checkoutCompleted)
      ),
      toSegmentSummary(
        'prompt_viewers_no_response',
        'Prompt Viewers (No Response)',
        'classification',
        'Visitors exposed to a feedback prompt/button who did not submit.',
        'Visitors firing feedback_form_viewed / feedback_opened without feedback_submitted.',
        silentList.filter((v) => v.promptViewed)
      ),
      toSegmentSummary(
        'feedback_respondents',
        'Feedback Respondents',
        'classification',
        'Eligible visitors who completed and submitted feedback.',
        'Eligible visitors with >=1 submitted response in window.',
        respondentsList
      ),
      toSegmentSummary(
        'insufficient_observation',
        'Insufficient Observation Data',
        'classification',
        'Shallow single-hit sessions excluded from silent-user classification.',
        `Visitors with < ${minPageViews} page views and < ${minSessionSeconds}s duration and no explicit action.`,
        insufficientObservationVisitors,
        allVisitors.length || 1
      ),
    ];

    // View-only vs active comparison for Primary Finding
    const viewOnlyEligible = eligibleVisitors.filter((v) => isViewOnlyVisitor(v)).length;
    const activeEligible = eligibleCount - viewOnlyEligible;
    const viewOnlyResp = respondentsList.filter((v) => isViewOnlyVisitor(v)).length;
    const trafficViewOnlyPct = eligibleCount > 0 ? Number(((viewOnlyEligible / eligibleCount) * 100).toFixed(1)) : 0;
    const trafficActivePct = eligibleCount > 0 ? Number((100 - trafficViewOnlyPct).toFixed(1)) : 0;
    const feedbackViewOnlyPct = respondentCount > 0 ? Number(((viewOnlyResp / respondentCount) * 100).toFixed(1)) : 0;
    const feedbackActivePct = respondentCount > 0 ? Number((100 - feedbackViewOnlyPct).toFixed(1)) : 0;
    const viewOnlyDeficitPp = Number((feedbackViewOnlyPct - trafficViewOnlyPct).toFixed(1));

    // PRIORITY 4: Live Visitor Activity
    const activeThreshold = new Date(now - activeTimeoutMinutes * 60000);
    const activeSessions = sessions.filter((s) => !BOT_REGEX.test(s.userAgent || '') && s.lastActivityAt >= activeThreshold);
    const deviceCatCounts = { Mobile: 0, Desktop: 0, Tablet: 0, Other: 0 };
    for (const v of eligibleVisitors) {
      deviceCatCounts[v.uaDetails.deviceCategory]++;
    }

    const latestEventsFormatted = [...events]
      .reverse()
      .slice(0, 20)
      .map((ev) => {
        const mappedKey = ev.sessionId ? sessionToVisitorKey.get(ev.sessionId) : undefined;
        const v = mappedKey ? visitors.get(mappedKey) : undefined;
        const props = safeJsonParse(ev.properties);
        return {
          id: ev.id,
          visitorLabel: v ? v.visitorLabel : 'Visitor #anon',
          eventName: ev.eventName,
          path: extractPath(props),
          product: extractProduct(props),
          deviceCategory: v ? v.uaDetails.deviceCategory : 'Other',
          origin: ev.origin || v?.origin || 'unknown',
          timestamp: ev.timestamp.toISOString(),
        };
      });

    const visitorTimelines = [...allVisitors]
      .filter((v) => v.events.length > 0)
      .sort((a, b) => (b.lastActivityAt?.getTime() || 0) - (a.lastActivityAt?.getTime() || 0))
      .slice(0, 8)
      .map((v) => ({
        visitorLabel: v.visitorLabel,
        isReturning: isReturningVisitor(v),
        responded: v.responses.length > 0,
        device: v.uaDetails.label,
        lastActivityAt: v.lastActivityAt?.toISOString() || null,
        steps: v.events.slice(-8).map((e) => {
          const p = safeJsonParse(e.properties);
          const prod = extractProduct(p);
          const path = extractPath(p);
          const detail = prod || path || '';
          return {
            eventName: e.eventName,
            detail,
            timestamp: e.timestamp.toISOString(),
          };
        }),
      }));

    const mostVisitedPages = Array.from(pageStatsMap.values())
      .map((p) => ({ path: p.path, views: p.views, uniqueVisitors: p.visitors.size }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 6);

    const mostViewedProducts = Array.from(productStatsMap.values())
      .map((p) => ({ product: p.product, views: p.views, uniqueVisitors: p.visitors.size }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 6);

    // PRIORITY 5: Visitor Journey & Conversion Funnel (Dynamic generic + commerce stages)
    const hasCommerceEvents = allVisitors.some(
      (v) => v.productViews > 0 || v.cartAdds > 0 || v.checkoutStarted || v.checkoutCompleted
    );

    const priorVisitorsBySession = new Map<string, string>();
    for (const ps of priorSessions) {
      if (BOT_REGEX.test(ps.userAgent || '')) continue;
      if (!matchesWebsite(ps.origin)) continue;
      priorVisitorsBySession.set(ps.id, ps.userId ? `u:${ps.userId}` : `a:${ps.anonymousId}`);
    }

    const countPriorStageVisitors = (matcher: (evName: string) => boolean): number => {
      const set = new Set<string>();
      for (const pe of priorEvents) {
        if (!matchesWebsite(pe.origin)) continue;
        if (matcher(pe.eventName.toLowerCase())) {
          const vk = pe.userId
            ? `u:${pe.userId}`
            : pe.sessionId && priorVisitorsBySession.has(pe.sessionId)
            ? priorVisitorsBySession.get(pe.sessionId)!
            : `pe:${pe.sessionId || pe.eventName}`;
          set.add(vk);
        }
      }
      return set.size;
    };

    const rawStages = hasCommerceEvents
      ? [
          {
            key: 'visit',
            label: 'Website Visit',
            events: ['session_started'],
            matched: allVisitors.filter((v) => v.sessions.length > 0 || v.events.length > 0),
            priorCount: new Set(priorVisitorsBySession.values()).size,
          },
          {
            key: 'page_view',
            label: 'Page / Category Viewed',
            events: ['page_viewed', 'category_viewed'],
            matched: allVisitors.filter((v) => v.pageViews > 0 || v.viewedCategories.size > 0),
            priorCount: countPriorStageVisitors((n) => n === 'page_viewed' || n === 'category_viewed'),
          },
          {
            key: 'product_interest',
            label: 'Product / Search Viewed',
            events: ['product_viewed', 'search_performed'],
            matched: allVisitors.filter((v) => v.productViews > 0 || v.searches > 0),
            priorCount: countPriorStageVisitors((n) => n === 'product_viewed' || n === 'search_performed'),
          },
          {
            key: 'cart',
            label: 'Added to Cart',
            events: ['product_added_to_cart', 'cart_added'],
            matched: allVisitors.filter((v) => v.cartAdds > 0),
            priorCount: countPriorStageVisitors((n) => n === 'product_added_to_cart' || n === 'cart_added'),
          },
          {
            key: 'checkout_start',
            label: 'Checkout Started',
            events: ['checkout_started'],
            matched: allVisitors.filter((v) => v.checkoutStarted || v.checkoutCompleted),
            priorCount: countPriorStageVisitors((n) => n === 'checkout_started' || n === 'checkout_completed'),
          },
          {
            key: 'completed',
            label: 'Order Completed',
            events: ['checkout_completed', 'purchase_completed'],
            matched: allVisitors.filter((v) => v.checkoutCompleted),
            priorCount: countPriorStageVisitors((n) => n === 'checkout_completed' || n === 'purchase_completed'),
          },
        ]
      : [
          {
            key: 'visit',
            label: 'Website Visit',
            events: ['session_started'],
            matched: allVisitors.filter((v) => v.sessions.length > 0 || v.events.length > 0),
            priorCount: new Set(priorVisitorsBySession.values()).size,
          },
          {
            key: 'page_view',
            label: 'Page Viewed',
            events: ['page_viewed'],
            matched: allVisitors.filter((v) => v.pageViews > 0),
            priorCount: countPriorStageVisitors((n) => n === 'page_viewed'),
          },
          {
            key: 'engaged',
            label: 'Active Feature / Search',
            events: ['feature_used', 'search_performed'],
            matched: allVisitors.filter((v) => v.activeActionsCount > 0 || v.searches > 0),
            priorCount: countPriorStageVisitors((n) => activeEventSet.has(n)),
          },
          {
            key: 'prompt_viewed',
            label: 'Feedback Prompt Viewed',
            events: ['feedback_form_viewed', 'feedback_opened'],
            matched: allVisitors.filter((v) => v.promptViewed || v.responses.length > 0),
            priorCount: countPriorStageVisitors((n) => inviteEventSet.has(n)),
          },
          {
            key: 'feedback_submitted',
            label: 'Feedback Submitted',
            events: ['feedback_submitted'],
            matched: allVisitors.filter((v) => v.responses.length > 0),
            priorCount: new Set(priorResponses.filter((r) => matchesWebsite(r.origin)).map((r) => r.userId || r.sessionId || r.id)).size,
          },
        ];

    const startStageCount = rawStages[0]?.matched.length || 0;
    let biggestAbandonment: { fromStage: string; toStage: string; dropOffPct: number; dropOffCount: number } | null = null;

    const funnelStages = rawStages.map((st, idx) => {
      const count = st.matched.length;
      const prevCount = idx > 0 ? rawStages[idx - 1].matched.length : count;
      const stepConversionPct = prevCount > 0 ? Number(Math.min(100, (count / prevCount) * 100).toFixed(1)) : 0;
      const dropOffCount = idx > 0 ? Math.max(0, prevCount - count) : 0;
      const dropOffPct = idx > 0 && prevCount > 0 ? Number(((dropOffCount / prevCount) * 100).toFixed(1)) : 0;
      const conversionFromStartPct = startStageCount > 0 ? Number(Math.min(100, (count / startStageCount) * 100).toFixed(1)) : 0;
      const deltaPct =
        st.priorCount > 0 ? Number((((count - st.priorCount) / st.priorCount) * 100).toFixed(1)) : null;

      if (idx > 0 && prevCount > 0 && (!biggestAbandonment || dropOffPct > biggestAbandonment.dropOffPct)) {
        biggestAbandonment = {
          fromStage: rawStages[idx - 1].label,
          toStage: st.label,
          dropOffPct,
          dropOffCount,
        };
      }

      return {
        key: st.key,
        label: st.label,
        eventNames: st.events,
        uniqueVisitors: count,
        conversionFromStartPct,
        stepConversionPct,
        dropOffPct,
        dropOffCount,
        priorPeriodVisitors: st.priorCount,
        deltaPct,
        sampleVisitors: st.matched.slice(0, 8).map((v) => ({
          visitorLabel: v.visitorLabel,
          device: v.uaDetails.label,
          lastPage: v.exitPage || v.entryPage || '/',
          responded: v.responses.length > 0,
        })),
      };
    });

    // PRIORITY 6: Exit Point Analysis
    const exitGroups = new Map<
      string,
      {
        exitPage: string;
        exitsCount: number;
        previousPages: Map<string, number>;
        devices: Map<string, number>;
        segments: Map<string, number>;
        precedingEvents: Map<string, number>;
        explicitReasons: string[];
      }
    >();

    for (const v of eligibleVisitors) {
      const hasExplicitExit = v.events.some(
        (e) => e.eventName.toLowerCase() === 'page_exited' || e.eventName.toLowerCase() === 'checkout_abandoned'
      );
      const isInactive = !v.lastActivityAt || v.lastActivityAt < activeThreshold;
      if (!hasExplicitExit && !isInactive) continue;

      const exitPage = v.exitPage || v.entryPage;
      if (!exitPage) continue;

      const g = exitGroups.get(exitPage) || {
        exitPage,
        exitsCount: 0,
        previousPages: new Map(),
        devices: new Map(),
        segments: new Map(),
        precedingEvents: new Map<string, number>(),
        explicitReasons: [] as string[],
      };
      g.exitsCount++;

      const prevPage = v.previousBeforeExit || '(Direct Entry)';
      g.previousPages.set(prevPage, (g.previousPages.get(prevPage) || 0) + 1);
      g.devices.set(v.uaDetails.deviceCategory, (g.devices.get(v.uaDetails.deviceCategory) || 0) + 1);

      const segLabel = v.checkoutAbandoned
        ? 'Checkout Abandoners'
        : v.cartAdds > 0 && !v.checkoutCompleted
        ? 'Cart Abandoners'
        : isViewOnlyVisitor(v)
        ? 'View-Only Visitors'
        : 'Engaged Visitors';
      g.segments.set(segLabel, (g.segments.get(segLabel) || 0) + 1);

      for (const e of v.events.slice(-4)) {
        const name = e.eventName;
        g.precedingEvents.set(name, (g.precedingEvents.get(name) || 0) + 1);
        const p = safeJsonParse(e.properties);
        if (typeof p.exitReason === 'string' && p.exitReason !== 'page_hide' && p.exitReason !== 'page_unload') {
          g.explicitReasons.push(p.exitReason);
        }
      }
      exitGroups.set(exitPage, g);
    }

    const topMapKey = (m: Map<string, number>): string => {
      let best = 'Unknown';
      let bestCount = -1;
      for (const [k, c] of m.entries()) {
        if (c > bestCount) {
          best = k;
          bestCount = c;
        }
      }
      return best;
    };

    const exitPoints = Array.from(exitGroups.values())
      .map((g) => {
        const totalVisits = pageStatsMap.get(g.exitPage)?.visitors.size || g.exitsCount;
        const exitRatePct = totalVisits > 0 ? Number(Math.min(100, (g.exitsCount / totalVisits) * 100).toFixed(1)) : 100;
        const topEvents = Array.from(g.precedingEvents.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([name]) => name);

        let pattern = 'Standard session exit';
        let possibleExplanation = 'Possible behavioural explanation: visitors completed browsing without further conversion events.';
        let explanationIsCollected = false;

        if (g.explicitReasons.length > 0) {
          pattern = 'Collected exit feedback/reason';
          possibleExplanation = `Collected reason: ${g.explicitReasons[0]}`;
          explanationIsCollected = true;
        } else if (g.exitPage.includes('checkout') || topEvents.includes('checkout_started') || topEvents.includes('checkout_abandoned')) {
          pattern = 'Checkout-stage departure';
          possibleExplanation = 'Possible behavioural explanation: visitors initiated checkout and exited before completion (payment, shipping cost, or form friction).';
        } else if (topEvents.includes('product_viewed')) {
          pattern = 'Post-product view departure';
          possibleExplanation = 'Possible behavioural explanation: visitors viewed product details without adding to cart.';
        } else if (topEvents.includes('search_performed') && !topEvents.includes('product_viewed')) {
          pattern = 'Search without interaction';
          possibleExplanation = 'Possible behavioural explanation: search results may not have matched visitor intent.';
        }

        return {
          exitPage: g.exitPage,
          previousPage: topMapKey(g.previousPages),
          exitsCount: g.exitsCount,
          totalPageVisits: totalVisits,
          exitRatePct,
          topSegment: topMapKey(g.segments),
          topDevice: topMapKey(g.devices),
          eventsBeforeExit: topEvents,
          detectedPattern: pattern,
          possibleExplanation,
          explanationIsCollected,
        };
      })
      .sort((a, b) => b.exitsCount - a.exitsCount)
      .slice(0, 10);

    // PRIORITY 7: Deep Segment Breakdowns across multiple filterable dimensions
    const buildDimension = (
      dimension: string,
      classifier: (v: VisitorRecord) => { key: string; label: string }
    ): SegmentSummary[] => {
      const grouped = new Map<string, { label: string; list: VisitorRecord[] }>();
      for (const v of eligibleVisitors) {
        const c = classifier(v);
        const cur = grouped.get(c.key) || { label: c.label, list: [] };
        cur.list.push(v);
        grouped.set(c.key, cur);
      }
      return Array.from(grouped.entries())
        .map(([k, val]) =>
          toSegmentSummary(k, val.label, dimension, `${val.label} cohort`, `Grouped by ${dimension}`, val.list)
        )
        .sort((a, b) => a.disparityPp - b.disparityPp);
    };

    const deepSegments = {
      deviceType: buildDimension('deviceType', (v) => ({
        key: `dev_${v.uaDetails.deviceCategory.toLowerCase()}`,
        label: v.uaDetails.deviceCategory,
      })),
      browser: buildDimension('browser', (v) => ({
        key: `br_${v.uaDetails.browser.toLowerCase()}`,
        label: v.uaDetails.browser,
      })),
      os: buildDimension('os', (v) => ({
        key: `os_${v.uaDetails.os.toLowerCase()}`,
        label: v.uaDetails.os,
      })),
      visitorType: buildDimension('visitorType', (v) =>
        isReturningVisitor(v)
          ? { key: 'vt_returning', label: 'Returning Visitors' }
          : { key: 'vt_new', label: 'New Visitors' }
      ),
      sessionFrequency: buildDimension('sessionFrequency', (v) => {
        if (v.sessions.length >= 3) return { key: 'sf_3plus', label: '3+ Sessions' };
        if (v.sessions.length === 2) return { key: 'sf_2', label: '2 Sessions' };
        return { key: 'sf_1', label: '1 Session' };
      }),
      pageEngagement: buildDimension('pageEngagement', (v) => {
        if (v.uniquePages.size >= 4) return { key: 'pe_deep', label: 'Deep (4+ Pages)' };
        if (v.uniquePages.size >= 2) return { key: 'pe_medium', label: 'Multi-Page (2-3 Pages)' };
        return { key: 'pe_single', label: 'Single Page' };
      }),
      productInterest: buildDimension('productInterest', (v) => {
        const firstCat = Array.from(v.viewedCategories)[0];
        if (firstCat) return { key: `cat_${firstCat.toLowerCase()}`, label: `Category: ${firstCat}` };
        const firstProd = Array.from(v.viewedProducts)[0];
        if (firstProd) return { key: `prod_${firstProd.toLowerCase()}`, label: `Viewed: ${firstProd}` };
        return { key: 'prod_none', label: 'No Product Viewed' };
      }),
      geo: (() => {
        const withGeo = eligibleVisitors.filter((v) => v.traits['country'] || v.traits['region'] || v.traits['locale']);
        if (withGeo.length === 0) return [];
        return buildDimension('geo', (v) => {
          const region = v.traits['country'] || v.traits['region'] || v.traits['locale'] || 'Not Collected';
          return { key: `geo_${region.toLowerCase()}`, label: region };
        });
      })(),
      cartBehaviour: buildDimension('cartBehaviour', (v) => {
        if (v.checkoutCompleted) return { key: 'cart_purchased', label: 'Completed Order' };
        if (v.checkoutStarted || v.checkoutAbandoned) return { key: 'cart_checkout_drop', label: 'Checkout Abandoned' };
        if (v.cartAdds > 0) return { key: 'cart_abandoned', label: 'Added to Cart (No Checkout)' };
        return { key: 'cart_none', label: 'No Cart Activity' };
      }),
      feedbackParticipation: buildDimension('feedbackParticipation', (v) => {
        if (v.responses.length > 0) return { key: 'fb_responded', label: 'Submitted Feedback' };
        if (v.promptViewed) return { key: 'fb_prompted_silent', label: 'Saw Prompt (Silent)' };
        return { key: 'fb_unprompted_silent', label: 'Never Prompted (Silent)' };
      }),
    };

    // PRIORITY 9: Representation Gap Ranking Table (consistent eligible denominator)
    const representationGapTable = [
      ...deepSegments.deviceType,
      ...deepSegments.browser,
      ...deepSegments.visitorType,
      ...deepSegments.cartBehaviour,
      ...segments11.filter((s) => s.key === 'view_only_visitors' || s.key === 'search_users'),
    ]
      .filter((s) => s.eligibleCount > 0)
      .sort((a, b) => a.disparityPp - b.disparityPp);

    // PRIORITY 8: Respondents vs Silent Users Behavioural Comparison
    const avg = (list: VisitorRecord[], fn: (v: VisitorRecord) => number) =>
      list.length > 0 ? Number((list.reduce((s, v) => s + fn(v), 0) / list.length).toFixed(1)) : 0;
    const pct = (list: VisitorRecord[], pred: (v: VisitorRecord) => boolean) =>
      list.length > 0 ? Number(((list.filter(pred).length / list.length) * 100).toFixed(1)) : 0;
    const topPagesFor = (list: VisitorRecord[], field: 'entryPage' | 'exitPage') => {
      const counts = new Map<string, number>();
      for (const v of list) {
        const val = v[field];
        if (val) counts.set(val, (counts.get(val) || 0) + 1);
      }
      return Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([page, count]) => ({ page, count }));
    };
    const deviceDistFor = (list: VisitorRecord[]) => {
      const counts = { Mobile: 0, Desktop: 0, Tablet: 0, Other: 0 };
      for (const v of list) counts[v.uaDetails.deviceCategory]++;
      return counts;
    };

    const behaviouralComparison = {
      sampleSize: { respondents: respondentCount, silentUsers: silentCount },
      methodologyNote:
        'Observed correlation across eligible visitors in the selected time window; behavioural differences do not imply causation.',
      metrics: [
        {
          label: 'Avg Session Duration',
          silentValue: formatDuration(avg(silentList, (v) => v.sessionDurationSeconds)),
          respondentValue: formatDuration(avg(respondentsList, (v) => v.sessionDurationSeconds)),
        },
        {
          label: 'Pages Viewed / User',
          silentValue: String(avg(silentList, (v) => v.pageViews)),
          respondentValue: String(avg(respondentsList, (v) => v.pageViews)),
        },
        {
          label: 'Avg Sessions / User',
          silentValue: String(avg(silentList, (v) => v.sessions.length)),
          respondentValue: String(avg(respondentsList, (v) => v.sessions.length)),
        },
        {
          label: 'Avg Product Views',
          silentValue: String(avg(silentList, (v) => v.productViews)),
          respondentValue: String(avg(respondentsList, (v) => v.productViews)),
        },
        {
          label: 'Search Activity / User',
          silentValue: String(avg(silentList, (v) => v.searches)),
          respondentValue: String(avg(respondentsList, (v) => v.searches)),
        },
        {
          label: 'Cart Activity Rate',
          silentValue: `${pct(silentList, (v) => v.cartAdds > 0)}%`,
          respondentValue: `${pct(respondentsList, (v) => v.cartAdds > 0)}%`,
        },
        {
          label: 'Checkout Activity Rate',
          silentValue: `${pct(silentList, (v) => v.checkoutStarted)}%`,
          respondentValue: `${pct(respondentsList, (v) => v.checkoutStarted)}%`,
        },
        {
          label: 'Prompt Exposure Rate',
          silentValue: `${pct(silentList, (v) => v.promptViewed)}%`,
          respondentValue: `${pct(respondentsList, (v) => v.promptViewed || v.responses.length > 0)}%`,
        },
      ],
      deviceDistribution: {
        silent: deviceDistFor(silentList),
        respondents: deviceDistFor(respondentsList),
      },
      entryPages: {
        silent: topPagesFor(silentList, 'entryPage'),
        respondents: topPagesFor(respondentsList, 'entryPage'),
      },
      exitPages: {
        silent: topPagesFor(silentList, 'exitPage'),
        respondents: topPagesFor(respondentsList, 'exitPage'),
      },
    };

    // Primary Finding Headline & Summary
    const mostUnderrep = representationGapTable.find((s) => s.disparityPp <= -5) || null;
    let primaryHeadline = 'Tracked visitor cohorts are proportionally represented';
    let primarySummary = `Across ${eligibleCount} eligible visitors and ${respondentCount} unique respondents, participation aligns with observed traffic.`;
    let primaryDeficitPp = viewOnlyDeficitPp;

    if (eligibleCount === 0) {
      primaryHeadline = 'No eligible visitor telemetry recorded yet';
      primarySummary = 'Once visitors browse multiple pages or spend time on connected websites, silent user findings will appear here.';
      primaryDeficitPp = 0;
    } else if (viewOnlyDeficitPp <= -5) {
      primaryHeadline = 'View-only visitors are underrepresented in your feedback';
      primarySummary = `View-only visitors make up ${trafficViewOnlyPct}% of eligible traffic (${viewOnlyEligible}), but represent ${feedbackViewOnlyPct}% of respondents (${viewOnlyResp}).`;
      primaryDeficitPp = viewOnlyDeficitPp;
    } else if (mostUnderrep) {
      primaryHeadline = `${mostUnderrep.label} are underrepresented in feedback responses`;
      primarySummary = `${mostUnderrep.label} account for ${mostUnderrep.trafficSharePct}% of eligible traffic (${mostUnderrep.eligibleCount} visitors), compared to ${mostUnderrep.responseSharePct}% of respondents.`;
      primaryDeficitPp = mostUnderrep.disparityPp;
    } else if (silentCount > 0 && respondentCount === 0) {
      primaryHeadline = `${silentCount} eligible visitors have not submitted feedback yet`;
      primarySummary = `All ${eligibleCount} eligible visitors observed over the last ${days} days are currently silent (0 responses collected).`;
      primaryDeficitPp = -100;
    }

    const secondarySeg = deepSegments.visitorType.find((s) => s.key === 'vt_new' && s.eligibleCount > 0);
    const secondaryFinding = secondarySeg
      ? `${secondarySeg.label} represent ${secondarySeg.trafficSharePct}% of eligible traffic (${secondarySeg.eligibleCount}) and ${secondarySeg.responseSharePct}% of feedback responses.`
      : `${insufficientObservationVisitors.length} shallow single-page visitor(s) were excluded until additional observation telemetry arrives.`;

    // PRIORITY 10: Deterministic Statistical Observations (strictly separated from AI hypotheses)
    const statisticalObservations: ExplainableInsight[] = [];
    if (eligibleCount >= 3) {
      const mobileSeg = deepSegments.deviceType.find((d) => d.key === 'dev_mobile');
      if (mobileSeg && mobileSeg.eligibleCount > 0) {
        statisticalObservations.push({
          id: 'stat_mobile',
          kind: 'statistical',
          title:
            mobileSeg.disparityPp < 0
              ? `Mobile traffic is underrepresented by ${Math.abs(mobileSeg.disparityPp)} pp`
              : 'Mobile vs Desktop participation split',
          observation: `Mobile visitors represent ${mobileSeg.trafficSharePct}% of eligible traffic (${mobileSeg.eligibleCount} visitors) and ${mobileSeg.responseSharePct}% of feedback responses (${mobileSeg.respondentCount}).`,
          supportingData: `${mobileSeg.respondentCount} of ${mobileSeg.eligibleCount} mobile visitors responded (${mobileSeg.responseRatePct}% response rate).`,
          segment: 'Mobile Visitors',
          sampleSize: mobileSeg.eligibleCount,
          timePeriod: `Last ${days} days`,
          confidence: mobileSeg.confidence === 'Low Sample' ? 'Directional (Low Sample)' : mobileSeg.confidence,
          suggestedImprovement: 'Configure mobile-friendly bottom-sheet targeting inside Forms -> Website Integration & Targeting.',
        });
      }

      const cartSeg = segments11.find((s) => s.key === 'cart_abandoners' || s.key === 'checkout_abandoners');
      const abandonCount = (segments11.find((s) => s.key === 'checkout_abandoners')?.eligibleCount || 0) +
        (segments11.find((s) => s.key === 'cart_abandoners')?.eligibleCount || 0);
      if (abandonCount > 0 && cartSeg) {
        statisticalObservations.push({
          id: 'stat_abandon',
          kind: 'statistical',
          title: 'Cart & checkout abandonment without feedback',
          observation: `${abandonCount} eligible visitors added items or started checkout without completing purchase.`,
          supportingData: `${segments11.find((s) => s.key === 'checkout_abandoners')?.silentCount || 0} silent checkout abandoners and ${segments11.find((s) => s.key === 'cart_abandoners')?.silentCount || 0} silent cart abandoners.`,
          segment: 'Cart & Checkout Abandoners',
          sampleSize: abandonCount,
          timePeriod: `Last ${days} days`,
          confidence: abandonCount >= 30 ? 'High' : abandonCount >= 10 ? 'Moderate' : 'Directional (Low Sample)',
          suggestedImprovement: 'Attach an exit or checkout_abandoned trigger to an existing form under Forms.',
        });
      }

      const newSeg = segments11.find((s) => s.key === 'new_visitors');
      const retSeg = segments11.find((s) => s.key === 'returning_visitors');
      if (newSeg && retSeg && (newSeg.eligibleCount > 0 || retSeg.eligibleCount > 0)) {
        statisticalObservations.push({
          id: 'stat_new_vs_ret',
          kind: 'statistical',
          title: 'New vs Returning visitor participation rate',
          observation: `Returning visitors respond at ${retSeg.responseRatePct}% (${retSeg.respondentCount}/${retSeg.eligibleCount}) compared to ${newSeg.responseRatePct}% (${newSeg.respondentCount}/${newSeg.eligibleCount}) for new visitors.`,
          supportingData: `New visitors: ${newSeg.trafficSharePct}% traffic / ${newSeg.responseSharePct}% feedback.`,
          segment: 'New vs Returning Visitors',
          sampleSize: eligibleCount,
          timePeriod: `Last ${days} days`,
          confidence: eligibleCount >= 30 ? 'High' : eligibleCount >= 10 ? 'Moderate' : 'Directional (Low Sample)',
          suggestedImprovement: 'Target new visitors with a lightweight 1-question clarity prompt in Forms.',
        });
      }
    }

    // PRIORITY 11: Segment Opportunities (NO campaign creation here — navigates to Forms)
    const segmentOpportunities = segments11
      .filter((s) => s.key !== 'feedback_respondents' && s.key !== 'insufficient_observation' && s.silentCount > 0)
      .sort((a, b) => a.disparityPp - b.disparityPp)
      .slice(0, 4)
      .map((s) => ({
        segmentKey: s.key,
        segmentLabel: s.label,
        silentCount: s.silentCount,
        disparityPp: s.disparityPp,
        responseRatePct: s.responseRatePct,
        recommendedTrigger:
          s.key === 'checkout_abandoners'
            ? 'checkout_abandoned'
            : s.key === 'cart_abandoners'
            ? 'product_added_to_cart'
            : s.key === 'search_users'
            ? 'search_performed'
            : 'page_viewed',
        recommendationText: `Configure a targeted form under Forms -> Website Integration & Targeting for ${s.label} (${s.silentCount} silent visitors).`,
      }));

    // Existing Campaign Forms (created & configured inside Forms)
    const configuredCampaigns = forms
      .map((f) => ({ form: f, settings: safeJsonParse(f.settings) }))
      .filter((item) => item.settings?.targeting?.enabled || item.settings?.campaignType === 'silent_users')
      .map(({ form, settings }) => {
        const targeting = settings.targeting || {};
        const targetSegKey = (targeting.targetSegments && targeting.targetSegments[0]) || settings.targetSegmentKey || '';
        const matchedSeg = segments11.find((s) => s.key === targetSegKey) || representationGapTable.find((s) => s.key === targetSegKey);
        const baselineShare = typeof targeting.baselineSnapshot?.responseSharePct === 'number'
          ? targeting.baselineSnapshot.responseSharePct
          : typeof settings.baselineSnapshot?.responseSharePct === 'number'
          ? settings.baselineSnapshot.responseSharePct
          : 0;
        const currentShare = matchedSeg ? matchedSeg.responseSharePct : baselineShare;

        return {
          id: form.id,
          name: form.name,
          slug: form.slug,
          shareId: form.shareId,
          status: targeting.campaignStatus || form.status,
          websiteDomain: targeting.websiteDomain || 'All allowed domains',
          targetSegmentLabel: matchedSeg?.label || settings.targetSegmentLabel || targetSegKey || 'All Visitors',
          triggerEvent: targeting.triggerEvent || settings.triggerEvent || 'page_viewed',
          totalResponses: form._count.responses,
          beforeResponseSharePct: baselineShare,
          afterResponseSharePct: currentShare,
          recoveredPp: Number((currentShare - baselineShare).toFixed(1)),
        };
      });

    // PRIORITY 12: Data Quality & Methodology
    const runtimeDiagnostics = ingestionDiagnostics.getMetrics(projectId, environmentId);
    const recentSdkKeyUse = sdkKeys.some((k) => k.lastUsedAt && Date.now() - k.lastUsedAt.getTime() < 7 * 86400000);
    const lastDbEventAt = events.length > 0 ? events[events.length - 1].timestamp.toISOString() : null;
    const minSampleThreshold = 10;
    const dataStatus: 'empty' | 'insufficient' | 'ready' =
      allVisitors.length === 0
        ? 'empty'
        : eligibleCount < minSampleThreshold || respondentCount === 0
        ? 'insufficient'
        : 'ready';

    const warnings: string[] = [];
    if (dataStatus === 'empty') {
      warnings.push('No sessions or events recorded in this project/environment window.');
    } else if (dataStatus === 'insufficient') {
      warnings.push(
        `Low sample: ${eligibleCount} eligible visitor(s) and ${respondentCount} response(s). Collect at least ${minSampleThreshold} eligible visitors and 1+ response for statistically meaningful comparisons.`
      );
    }
    if (unidentifiedEventsInDb > 0) {
      warnings.push(`${unidentifiedEventsInDb} event(s) arrived without a valid sessionId.`);
    }
    if (missingPropsInDb > 0) {
      warnings.push(`${missingPropsInDb} event(s) had empty properties (missing page/product context).`);
    }

    return {
      projectId,
      environmentId,
      days,
      generatedAt: new Date().toISOString(),
      availableWebsites,
      dataStatus,
      minimumRecommendedVisitors: minSampleThreshold,
      insufficientReason: warnings[0] || null,
      kpis: {
        eligibleUsers: eligibleCount,
        uniqueVisitorsTotal: allVisitors.length,
        totalSessions: sessions.length - excludedBotSessions,
        respondents: respondentCount,
        silentUsers: silentCount,
        insufficientObservationCount: insufficientObservationVisitors.length,
        nextObservationCheckMs,
        minSessionSeconds,
        responseRatePct,
        silentRatePct,
        promptConversionPct,
        promptExposedCount: promptExposedVisitors.length,
        frequencyCapDays,
      },
      primaryFinding: {
        headline: primaryHeadline,
        summary: primarySummary,
        secondaryFinding,
        representationDeficitPp: primaryDeficitPp,
        trafficViewOnlyPct,
        trafficActivePct,
        feedbackViewOnlyPct,
        feedbackActivePct,
        viewOnlyEligible,
        activeEligible,
      },
      segments11,
      liveActivity: {
        activeSessionsCount: activeSessions.length,
        activeTimeoutMinutes,
        newVisitorsCount: eligibleVisitors.filter((v) => !isReturningVisitor(v)).length,
        returningVisitorsCount: eligibleVisitors.filter((v) => isReturningVisitor(v)).length,
        latestEvents: latestEventsFormatted,
        mostVisitedPages,
        mostViewedProducts,
        currentDeviceCategories: deviceCatCounts,
        visitorTimelines,
      },
      visitorJourney: {
        funnelMode: hasCommerceEvents ? 'ecommerce' : 'generic',
        stages: funnelStages,
        biggestAbandonmentPoint: biggestAbandonment,
      },
      exitPointAnalysis: exitPoints,
      deepSegments,
      behaviouralComparison,
      representationGapTable,
      statisticalObservations,
      segmentOpportunities,
      campaigns: configuredCampaigns,
      dataQuality: {
        sdkConnectionStatus:
          events.length > 0 || sessions.length > 0 || recentSdkKeyUse ? 'connected' : 'awaiting_telemetry',
        lastEventReceivedAt: runtimeDiagnostics.lastEventReceivedAt || lastDbEventAt,
        lastSuccessfulSyncAt: runtimeDiagnostics.lastSuccessfulSyncAt || lastDbEventAt,
        totalEventsReceived: Math.max(runtimeDiagnostics.totalReceived, events.length),
        successfullyProcessedEvents: Math.max(runtimeDiagnostics.processed, events.length),
        failedEvents: runtimeDiagnostics.failed,
        duplicateEventsDetected: runtimeDiagnostics.duplicatesDetected,
        unidentifiedSessions: unidentifiedEventsInDb + runtimeDiagnostics.unidentifiedSessions,
        missingVisitorIdentifiers: runtimeDiagnostics.missingVisitorIdentifiers,
        missingEventProperties: missingPropsInDb,
        excludedBotSessions,
        dataFreshness: lastDbEventAt ? 'Live (DB synchronized)' : 'No telemetry yet',
        sampleSufficiency:
          dataStatus === 'ready' ? 'Sufficient' : dataStatus === 'insufficient' ? 'Low Sample' : 'No Data',
        warnings,
        recentErrors: runtimeDiagnostics.recentErrors,
        metricDefinitions: [
          {
            metric: 'Eligible Unique Visitors',
            formula: `Unique non-bot visitors with >= ${minPageViews} page views, >= ${minSessionSeconds}s session, >= 2 non-init events, or deep action in last ${days}d`,
          },
          {
            metric: 'Response Rate',
            formula: 'Eligible unique visitors who submitted feedback / Eligible unique visitors * 100',
          },
          {
            metric: 'Representation Gap (pp)',
            formula: 'Segment share of respondents (%) - Segment share of eligible traffic (%)',
          },
        ],
      },
    };
  }

  public static async generateExplainableObservations(
    projectId: string,
    environmentId: string,
    config: SilentUsersConfig = {}
  ): Promise<{
    statisticalObservations: ExplainableInsight[];
    aiHypotheses: ExplainableInsight[];
    provider: string;
    model: string;
    insufficientData: boolean;
  }> {
    const intel = await this.getIntelligence(projectId, environmentId, config);

    if (intel.kpis.eligibleUsers < 5) {
      return {
        statisticalObservations: intel.statisticalObservations,
        aiHypotheses: [],
        provider: 'none',
        model: 'insufficient-data',
        insufficientData: true,
      };
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length < 10) {
      return {
        statisticalObservations: intel.statisticalObservations,
        aiHypotheses: [],
        provider: 'deterministic-only',
        model: 'statistical-engine',
        insufficientData: false,
      };
    }

    const summaryPayload = {
      days: intel.days,
      kpis: intel.kpis,
      topSegments: intel.representationGapTable.slice(0, 6).map((s) => ({
        label: s.label,
        eligibleCount: s.eligibleCount,
        respondentCount: s.respondentCount,
        trafficSharePct: s.trafficSharePct,
        responseSharePct: s.responseSharePct,
        disparityPp: s.disparityPp,
      })),
      exitPoints: intel.exitPointAnalysis.slice(0, 4),
      behaviouralComparison: intel.behaviouralComparison.metrics,
    };

    const prompt = `You are FeedbackLab's Silent Users Intelligence analyst.
Produce 3 AI-generated hypotheses based STRICTLY on the REAL telemetry JSON below.

STRICT RULES:
- Never fabricate numbers or claim statistical certainty where sampleSize is small.
- Separate hypotheses from deterministic facts.
- Return ONLY valid JSON:
{
  "hypotheses": [
    {
      "title": "Short title",
      "observation": "What pattern the numbers suggest",
      "supportingData": "Exact metrics from the JSON",
      "segment": "Target visitor segment",
      "sampleSize": number,
      "timePeriod": "Last ${intel.days} days",
      "confidence": "High" | "Moderate" | "Directional (Low Sample)",
      "suggestedImprovement": "Concrete product or Forms targeting change"
    }
  ]
}

REAL TELEMETRY:
${JSON.stringify(summaryPayload, null, 2)}`;

    const configuredModel = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
    const modelsToTry = [configuredModel, 'gemini-3.6-flash', 'gemini-3.8-flash'].filter(
      (m, idx, self) => self.indexOf(m) === idx
    );

    for (const modelName of modelsToTry) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          }),
        });

        if (res.ok) {
          const json = await res.json();
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            const parsed = JSON.parse(text.trim());
            if (Array.isArray(parsed?.hypotheses) && parsed.hypotheses.length > 0) {
              const aiHypotheses: ExplainableInsight[] = parsed.hypotheses.slice(0, 3).map((h: any, idx: number) => ({
                id: `ai_hyp_${idx + 1}`,
                kind: 'ai_hypothesis',
                title: String(h.title || `AI Hypothesis ${idx + 1}`),
                observation: String(h.observation || ''),
                supportingData: String(h.supportingData || ''),
                segment: String(h.segment || 'General Visitors'),
                sampleSize: typeof h.sampleSize === 'number' ? h.sampleSize : intel.kpis.eligibleUsers,
                timePeriod: String(h.timePeriod || `Last ${intel.days} days`),
                confidence:
                  h.confidence === 'High' || h.confidence === 'Moderate'
                    ? h.confidence
                    : 'Directional (Low Sample)',
                suggestedImprovement: String(h.suggestedImprovement || ''),
              }));

              return {
                statisticalObservations: intel.statisticalObservations,
                aiHypotheses,
                provider: 'gemini',
                model: modelName,
                insufficientData: false,
              };
            }
          }
        }
      } catch (err) {
        console.warn(`SilentUsers AI hypothesis generation failed on ${modelName}:`, err);
      }
    }

    return {
      statisticalObservations: intel.statisticalObservations,
      aiHypotheses: [],
      provider: 'deterministic-only',
      model: 'statistical-engine',
      insufficientData: false,
    };
  }

  /**
   * Preserved backend helper for campaign form creation (used by Forms targeting/campaign workflow)
   */
  public static async createCampaignForm(
    projectId: string,
    environmentId: string,
    payload: {
      name: string;
      slug?: string;
      description?: string;
      questionTitle: string;
      options: string[];
      targetSegmentKey: string;
      targetSegmentLabel: string;
      triggerEvent: string;
      frequencyCapDays?: number;
      baselineSnapshot?: Record<string, unknown>;
    }
  ) {
    const baseSlug = (payload.slug || payload.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const uniqueSuffix = crypto.randomBytes(2).toString('hex');
    const finalSlug = `${baseSlug}-${uniqueSuffix}`;
    const shareId = crypto.randomUUID();

    const settingsObj = {
      allowMultipleResponses: false,
      showBranding: true,
      thankYouTitle: 'Thank you for helping us improve!',
      thankYouMessage: 'Your quick response helps us fix issues faster.',
      campaignType: 'silent_users',
      targetSegmentKey: payload.targetSegmentKey,
      targetSegmentLabel: payload.targetSegmentLabel,
      triggerEvent: payload.triggerEvent || 'page_viewed',
      frequencyCapDays: payload.frequencyCapDays || 7,
      baselineSnapshot: payload.baselineSnapshot || {},
      targeting: {
        enabled: true,
        targetSegments: [payload.targetSegmentKey],
        triggerEvent: payload.triggerEvent || 'page_viewed',
        frequencyDays: payload.frequencyCapDays || 7,
        campaignStatus: 'active',
        baselineSnapshot: payload.baselineSnapshot || {},
      },
    };

    const form = await prisma.form.create({
      data: {
        projectId,
        environmentId,
        name: payload.name,
        slug: finalSlug,
        shareId,
        description:
          payload.description ||
          `Targeted micro-survey for ${payload.targetSegmentLabel} triggered on ${payload.triggerEvent}.`,
        status: 'active',
        theme: JSON.stringify({ primaryColor: '#5b6cff', position: 'bottom-right' }),
        settings: JSON.stringify(settingsObj),
        questions: {
          create: [
            {
              type: 'single_choice',
              title: payload.questionTitle,
              isRequired: true,
              orderIndex: 0,
              options: JSON.stringify(payload.options.length > 0 ? payload.options : ['Yes', 'No']),
              settings: JSON.stringify({ oneTap: true }),
            },
            {
              type: 'short_text',
              title: 'Anything else you want to share? (Optional)',
              isRequired: false,
              orderIndex: 1,
              options: JSON.stringify([]),
              settings: JSON.stringify({ placeholder: 'Quick note...' }),
            },
          ],
        },
      },
      include: {
        questions: { orderBy: { orderIndex: 'asc' } },
      },
    });

    WebhookService.dispatch(projectId, environmentId, WebhookEvents.FORM_UPDATED, {
      action: 'silent_users_campaign_created',
      formId: form.id,
      name: form.name,
      slug: form.slug,
      targetSegment: payload.targetSegmentLabel,
      triggerEvent: payload.triggerEvent,
    });

    return form;
  }
}
