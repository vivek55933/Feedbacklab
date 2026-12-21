import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { Modal } from '../components/Modal';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Database,
  Download,
  ExternalLink,
  Eye,
  Filter,
  Globe,
  Info,
  Layers,
  Lightbulb,
  LogOut,
  Monitor,
  Radio,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';

type DeepDimensionKey =
  | 'deviceType'
  | 'browser'
  | 'os'
  | 'visitorType'
  | 'sessionFrequency'
  | 'pageEngagement'
  | 'productInterest'
  | 'geo'
  | 'cartBehaviour'
  | 'feedbackParticipation';

interface TelemetryConfig {
  minSessionSeconds: number;
  minPageViews: number;
  frequencyCapDays: number;
  activeTimeoutMinutes: number;
  activeEvents: string;
  inviteEvents: string;
  errorEvents: string;
}

const DEFAULT_TELEMETRY_CONFIG: TelemetryConfig = {
  minSessionSeconds: 5,
  minPageViews: 2,
  frequencyCapDays: 7,
  activeTimeoutMinutes: 15,
  activeEvents:
    'feature_used, search_performed, category_viewed, product_viewed, product_added_to_cart, product_removed_from_cart, product_quantity_updated, wishlist_added, checkout_started, checkout_completed, purchase_completed, form_submitted, feedback_submitted',
  inviteEvents:
    'feedback_form_viewed, feedback_button_clicked, feedback_opened, form_opened, prompt_shown, survey_invited, survey_dismissed',
  errorEvents:
    'checkout_abandoned, error_occurred, payment_failed, api_error, rage_click, search_no_results',
};

const DEEP_DIMENSION_LABELS: Array<{ key: DeepDimensionKey; label: string }> = [
  { key: 'deviceType', label: 'Device Type' },
  { key: 'browser', label: 'Browser' },
  { key: 'os', label: 'Operating System' },
  { key: 'visitorType', label: 'New vs Returning' },
  { key: 'sessionFrequency', label: 'Session Frequency' },
  { key: 'pageEngagement', label: 'Page Engagement' },
  { key: 'productInterest', label: 'Product / Category' },
  { key: 'geo', label: 'Geographic Region' },
  { key: 'cartBehaviour', label: 'Cart Behaviour' },
  { key: 'feedbackParticipation', label: 'Feedback Participation' },
];

function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString();
}

export const SilentUsersIntelligence: React.FC = () => {
  const {
    projects,
    currentProject,
    currentEnvironment,
    selectProject,
    selectEnvironment,
    setActiveTab,
    setSelectedFormId,
    setPendingTargetingHint,
  } = useApp();

  // Filter & Config State
  const [days, setDays] = useState<number>(30);
  const [websiteFilter, setWebsiteFilter] = useState<string>('all');
  const [segmentFilter, setSegmentFilter] = useState<string>('all');
  const [config, setConfig] = useState<TelemetryConfig>(DEFAULT_TELEMETRY_CONFIG);
  const [draftConfig, setDraftConfig] = useState<TelemetryConfig>(DEFAULT_TELEMETRY_CONFIG);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  // Analytics & Live Refresh State
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(true);

  // Interactive Drilldown & Section State
  const [selectedStage, setSelectedStage] = useState<any | null>(null);
  const [drilldownSegment, setDrilldownSegment] = useState<any | null>(null);
  const [activeDimension, setActiveDimension] = useState<DeepDimensionKey>('deviceType');
  const [rankingSearch, setRankingSearch] = useState<string>('');
  const [openMethodology, setOpenMethodology] = useState<Record<string, boolean>>({
    exits: true,
    deepSegments: true,
    behaviour: true,
    representation: true,
    insights: true,
    dataQuality: true,
    campaignsTracking: true,
  });

  // AI Hypotheses State
  const [aiHypotheses, setAiHypotheses] = useState<any[] | null>(null);
  const [aiProviderInfo, setAiProviderInfo] = useState<{ provider: string; model: string } | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);

  const isFetchingRef = useRef<boolean>(false);

  const fetchIntelligence = useCallback(
    async (silentRefresh = false) => {
      if (!currentProject || !currentEnvironment) return;
      if (isFetchingRef.current && silentRefresh) return;

      isFetchingRef.current = true;
      try {
        if (!silentRefresh) setLoading(true);
        else setRefreshing(true);
        setError(null);

        const result = await api.getSilentUsersIntelligence(currentProject.id, currentEnvironment.id, {
          days,
          minSessionSeconds: config.minSessionSeconds,
          minPageViews: config.minPageViews,
          frequencyCapDays: config.frequencyCapDays,
          activeTimeoutMinutes: config.activeTimeoutMinutes,
          website: websiteFilter !== 'all' ? websiteFilter : undefined,
          segment: segmentFilter !== 'all' ? segmentFilter : undefined,
          activeEvents: config.activeEvents,
          inviteEvents: config.inviteEvents,
          errorEvents: config.errorEvents,
        });

        setData(result);
        setLastUpdatedAt(new Date());
      } catch (err: any) {
        setError(err.message || 'Failed to load Silent Users Intelligence telemetry');
      } finally {
        setLoading(false);
        setRefreshing(false);
        isFetchingRef.current = false;
      }
    },
    [currentProject?.id, currentEnvironment?.id, days, websiteFilter, segmentFilter, config]
  );

  // Reset AI cache and website/segment filters on scope change
  useEffect(() => {
    setAiHypotheses(null);
    setAiProviderInfo(null);
    setSelectedStage(null);
    setDrilldownSegment(null);
  }, [currentProject?.id, currentEnvironment?.id, days]);

  useEffect(() => {
    fetchIntelligence(false);
  }, [fetchIntelligence]);

  // Real-time SSE telemetry stream + 5s polling fallback + observation expiry timer
  useEffect(() => {
    if (!currentProject || !currentEnvironment || !autoRefreshEnabled) {
      setSseConnected(false);
      return;
    }

    let es: EventSource | null = null;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerLiveRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchIntelligence(true);
      }, 200);
    };

    try {
      const streamUrl = api.getSilentUsersStreamUrl(currentProject.id, currentEnvironment.id);
      es = new EventSource(streamUrl);
      es.onopen = () => setSseConnected(true);
      es.onerror = () => setSseConnected(false);

      es.addEventListener('connected', () => {
        setSseConnected(true);
      });

      es.addEventListener('telemetry', () => {
        setSseConnected(true);
        triggerLiveRefresh();
      });

      es.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data);
          if (parsed.type === 'connected') {
            setSseConnected(true);
            return;
          }
          triggerLiveRefresh();
        } catch {
          // ignore malformed heartbeat
        }
      };
    } catch {
      setSseConnected(false);
    }

    const pollInterval = setInterval(() => {
      fetchIntelligence(true);
    }, 5000);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      if (es) es.close();
      clearInterval(pollInterval);
    };
  }, [currentProject?.id, currentEnvironment?.id, autoRefreshEnabled, fetchIntelligence]);

  // Automatically re-evaluate when an observing visitor finishes the eligibility/observation period
  useEffect(() => {
    if (!autoRefreshEnabled) return;
    const waitMs = data?.kpis?.nextObservationCheckMs;
    if (typeof waitMs !== 'number' || waitMs <= 0) return;

    const timer = setTimeout(() => {
      fetchIntelligence(true);
    }, waitMs + 250);

    return () => clearTimeout(timer);
  }, [data?.kpis?.nextObservationCheckMs, autoRefreshEnabled, fetchIntelligence]);

  const handleRunAiAnalysis = async () => {
    if (!currentProject || !currentEnvironment) return;
    try {
      setAiLoading(true);
      const res = await api.analyzeSilentUsers(currentProject.id, {
        environmentId: currentEnvironment.id,
        days,
        website: websiteFilter !== 'all' ? websiteFilter : undefined,
        segment: segmentFilter !== 'all' ? segmentFilter : undefined,
        minSessionSeconds: config.minSessionSeconds,
        minPageViews: config.minPageViews,
        frequencyCapDays: config.frequencyCapDays,
        activeTimeoutMinutes: config.activeTimeoutMinutes,
        activeEvents: config.activeEvents,
        inviteEvents: config.inviteEvents,
        errorEvents: config.errorEvents,
      });
      setAiHypotheses(res.aiHypotheses || []);
      setAiProviderInfo({ provider: res.provider, model: res.model });
    } catch (err: any) {
      alert(`AI analysis error: ${err.message}`);
    } finally {
      setAiLoading(false);
    }
  };

  const handleNavigateToFormsForSegment = (params: {
    segmentKey?: string;
    segmentLabel?: string;
    triggerEvent?: string;
    pagePattern?: string;
    deviceTarget?: 'all' | 'desktop' | 'mobile' | 'tablet';
    suggestedQuestion?: string;
    suggestedOptions?: string[];
  }) => {
    setPendingTargetingHint(params);
    setActiveTab('forms');
  };

  const handleExportCsv = () => {
    if (!data?.representationGapTable) return;
    const rows = [
      ['Segment', 'Dimension', 'Eligible Visitors', 'Respondents', 'Silent Users', 'Traffic Share %', 'Feedback Share %', 'Response Rate %', 'Gap (pp)', 'Confidence'],
      ...data.representationGapTable.map((row: any) => [
        row.label,
        row.dimension,
        row.eligibleCount,
        row.respondentCount,
        row.silentCount,
        row.trafficSharePct,
        row.responseSharePct,
        row.responseRatePct,
        row.disparityPp,
        row.confidence,
      ]),
    ];
    const csv = rows.map((r) => r.map((v: any) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `silent-users-intelligence-${currentProject?.slug || 'project'}-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredGapTable = useMemo(() => {
    const table: any[] = data?.representationGapTable || [];
    if (!rankingSearch.trim()) return table;
    const q = rankingSearch.toLowerCase();
    return table.filter(
      (r) => r.label.toLowerCase().includes(q) || r.dimension.toLowerCase().includes(q)
    );
  }, [data?.representationGapTable, rankingSearch]);

  const toggleSection = (key: string) =>
    setOpenMethodology((prev) => ({ ...prev, [key]: !prev[key] }));

  if (!currentProject || !currentEnvironment) {
    return (
      <div className="p-8 text-center text-slate-400">
        Select a project and environment to view Silent Users Intelligence.
      </div>
    );
  }

  const kpis = data?.kpis || {
    eligibleUsers: 0,
    uniqueVisitorsTotal: 0,
    totalSessions: 0,
    respondents: 0,
    silentUsers: 0,
    insufficientObservationCount: 0,
    responseRatePct: 0,
    silentRatePct: 0,
    promptConversionPct: 0,
    promptExposedCount: 0,
    frequencyCapDays: config.frequencyCapDays,
  };
  const primary = data?.primaryFinding;
  const live = data?.liveActivity;
  const journey = data?.visitorJourney;
  const comparison = data?.behaviouralComparison;
  const dq = data?.dataQuality;

  return (
    <div className="space-y-6 pb-16 text-slate-100 animate-fadeIn">
      {/* 1. HEADER & PROJECT / ENVIRONMENT / WEBSITE / DATE FILTERS */}
      <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Silent Users Intelligence
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-500/10 text-teal-300 border border-teal-500/30">
                <Sparkles className="w-3 h-3" />
                AI Powered
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  sseConnected
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                }`}
              >
                <Radio className={`w-3 h-3 ${sseConnected ? 'animate-pulse' : ''}`} />
                {sseConnected ? 'Live SSE Stream' : '8s Auto-Polling'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1.5">
              Real-time behavioural analytics comparing active website visitors with feedback participation across connected websites.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lastUpdatedAt && (
              <span className="text-[11px] text-slate-400 font-mono flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/70 border border-slate-800">
                <Clock className="w-3 h-3 text-slate-500" />
                Updated {lastUpdatedAt.toLocaleTimeString()}
              </span>
            )}
            <button
              onClick={() => setAutoRefreshEnabled((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                autoRefreshEnabled
                  ? 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                  : 'bg-slate-900 text-slate-400 border-slate-800'
              }`}
              title="Toggle live auto-refresh"
            >
              Auto: {autoRefreshEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => fetchIntelligence(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-400' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              onClick={handleExportCsv}
              disabled={!data?.representationGapTable?.length}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 border border-slate-700 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              onClick={() => {
                setDraftConfig(config);
                setSettingsOpen(true);
              }}
              className="p-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
              title="Eligibility & Observation Window Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Multi-Scope Filters Bar */}
        <div className="mt-4 pt-4 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Project
            </label>
            <select
              value={currentProject.id}
              onChange={(e) => selectProject(e.target.value)}
              className="w-full bg-slate-900/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Environment
            </label>
            <select
              value={currentEnvironment.id}
              onChange={(e) => selectEnvironment(e.target.value)}
              className="w-full bg-slate-900/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              {(currentProject.environments || []).map((env: any) => (
                <option key={env.id} value={env.id}>
                  {env.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Connected Website / Origin
            </label>
            <select
              value={websiteFilter}
              onChange={(e) => setWebsiteFilter(e.target.value)}
              className="w-full bg-slate-900/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Connected Websites</option>
              {(data?.availableWebsites || []).map((site: string) => (
                <option key={site} value={site}>
                  {site}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Segment Filter
            </label>
            <select
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value)}
              className="w-full bg-slate-900/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Eligible Segments</option>
              {(data?.segments11 || [])
                .filter((s: any) => s.key !== 'insufficient_observation')
                .map((s: any) => (
                  <option key={s.key} value={s.key}>
                    {s.label} ({s.eligibleCount})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Observation Window
            </label>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="w-full bg-slate-900/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
            </select>
          </div>
        </div>
      </div>

      {/* Loading / Error / Data Status Banner */}
      {loading ? (
        <div className="rounded-2xl bg-[#0d1526] border border-slate-800 p-12 flex items-center justify-center gap-3 text-slate-300">
          <RefreshCw className="w-5 h-5 animate-spin text-blue-400" />
          <span className="text-sm">Computing live telemetry across visitors, sessions, and feedback responses...</span>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-rose-950/30 border border-rose-500/30 p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-rose-200 text-sm">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => fetchIntelligence(false)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {data?.dataStatus !== 'ready' && (
            <div
              className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                data?.dataStatus === 'empty'
                  ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                  : 'bg-amber-950/30 border-amber-500/30 text-amber-100'
              }`}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    data?.dataStatus === 'empty' ? 'text-blue-400' : 'text-amber-400'
                  }`}
                />
                <div className="text-xs space-y-1">
                  <div className="font-bold text-sm">
                    {data?.dataStatus === 'empty'
                      ? 'No Telemetry Collected Yet for This Scope'
                      : 'Insufficient Observation Sample for Full Statistical Confidence'}
                  </div>
                  <p className="text-slate-300">
                    {data?.insufficientReason ||
                      'Install @feedbacklab/web-sdk on your website and send session, page_viewed, product_viewed, or feedback events.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('sdk')}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shrink-0"
              >
                Open SDK Setup
              </button>
            </div>
          )}

          {/* 2. MAIN VISITOR METRICS (4 KPI CARDS) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Eligible Users</span>
                <span
                  title={`Non-bot visitors meeting >= ${config.minPageViews} page views, >= ${config.minSessionSeconds}s, or meaningful engagement.`}
                  className="text-slate-500 cursor-help"
                >
                  <Info className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="text-3xl font-bold text-white mt-2 font-mono">
                {kpis.eligibleUsers.toLocaleString()}
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span>Unique website visitors ({kpis.totalSessions} sessions)</span>
                {kpis.insufficientObservationCount > 0 && (
                  <span className="text-amber-300">{kpis.insufficientObservationCount} observing</span>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Respondents</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/15 text-teal-300 border border-teal-500/30">
                  {kpis.responseRatePct}% active
                </span>
              </div>
              <div className="text-3xl font-bold text-teal-300 mt-2 font-mono">
                {kpis.respondents.toLocaleString()}
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
                Unique eligible visitors who submitted feedback
              </div>
            </div>

            <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Silent Users</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                  {kpis.silentRatePct}% unvoiced
                </span>
              </div>
              <div className="text-3xl font-bold text-white mt-2 font-mono">
                {kpis.silentUsers.toLocaleString()}
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
                {kpis.insufficientObservationCount > 0
                  ? `${kpis.insufficientObservationCount} awaiting ${config.minSessionSeconds}s observation window`
                  : 'Eligible visitors without feedback submission'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Response Rate</span>
                <span
                  title="Eligible unique visitors who submitted feedback / Eligible unique visitors × 100"
                  className="text-slate-500 cursor-help"
                >
                  <Info className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="text-3xl font-bold text-blue-400 mt-2 font-mono">
                {kpis.responseRatePct}%
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span>{kpis.promptExposedCount} prompted</span>
                <span>Prompt conv: {kpis.promptConversionPct}%</span>
              </div>
            </div>
          </div>

          {/* 3. LIVE VISITOR ACTIVITY */}
          <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-400" />
                  <span>Live Visitor Activity</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Active sessions within the last {live?.activeTimeoutMinutes || config.activeTimeoutMinutes} minutes, anonymized event timeline, and popular pages/products.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-semibold">
                  {live?.activeSessionsCount || 0} Active Now
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-slate-300 border border-slate-800">
                  New: {live?.newVisitorsCount || 0}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-slate-300 border border-slate-800">
                  Returning: {live?.returningVisitorsCount || 0}
                </span>
              </div>
            </div>

            {/* Device Category Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Desktop', count: live?.currentDeviceCategories?.Desktop || 0, icon: Monitor },
                { label: 'Mobile', count: live?.currentDeviceCategories?.Mobile || 0, icon: Smartphone },
                { label: 'Tablet', count: live?.currentDeviceCategories?.Tablet || 0, icon: Smartphone },
                { label: 'Total Sessions', count: kpis.totalSessions || 0, icon: Users },
              ].map((item) => {
                const IconComp = item.icon;
                return (
                  <div
                    key={item.label}
                    className="bg-slate-900/70 border border-slate-800/80 rounded-xl px-3.5 py-2.5 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <IconComp className="w-3.5 h-3.5 text-blue-400" />
                      <span>{item.label}</span>
                    </div>
                    <span className="text-sm font-bold text-white font-mono">{item.count}</span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Latest Received Events */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 flex flex-col">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Latest Received Events
                </h3>
                {live?.latestEvents?.length ? (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {live.latestEvents.slice(0, 10).map((ev: any) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-slate-950/60 border border-slate-800/60"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-teal-300 font-semibold truncate">
                              {ev.eventName}
                            </span>
                            <span className="text-[10px] text-slate-500">• {ev.deviceCategory}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {ev.visitorLabel} {ev.product ? `→ ${ev.product}` : ev.path ? `→ ${ev.path}` : ''}
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-500 font-mono shrink-0">
                          {formatRelativeTime(ev.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 py-8 text-center">
                    No events received yet in this window.
                  </div>
                )}
              </div>

              {/* Most Visited Pages & Most Viewed Products */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Most Visited Pages
                  </h3>
                  {live?.mostVisitedPages?.length ? (
                    <div className="space-y-1.5">
                      {live.mostVisitedPages.slice(0, 4).map((p: any) => (
                        <div key={p.path} className="flex items-center justify-between text-xs bg-slate-950/50 px-2.5 py-1.5 rounded-lg">
                          <span className="font-mono text-slate-200 truncate max-w-[170px]">{p.path}</span>
                          <span className="text-slate-400 font-mono shrink-0">
                            {p.views} views ({p.uniqueVisitors}u)
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No page views tracked yet.</p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-800/70">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Most Viewed Products
                  </h3>
                  {live?.mostViewedProducts?.length ? (
                    <div className="space-y-1.5">
                      {live.mostViewedProducts.slice(0, 4).map((p: any) => (
                        <div key={p.product} className="flex items-center justify-between text-xs bg-slate-950/50 px-2.5 py-1.5 rounded-lg">
                          <span className="text-slate-200 truncate max-w-[170px]">{p.product}</span>
                          <span className="text-teal-300 font-mono shrink-0">
                            {p.views} views ({p.uniqueVisitors}u)
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No product_viewed events tracked yet.</p>
                  )}
                </div>
              </div>

              {/* Anonymized Visitor Activity Timeline */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 flex flex-col">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Visitor Activity Timelines (Anonymized)
                </h3>
                {live?.visitorTimelines?.length ? (
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {live.visitorTimelines.slice(0, 5).map((vt: any, idx: number) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/60 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-white">
                            {vt.visitorLabel}{' '}
                            <span className="text-slate-500 font-normal">
                              ({vt.isReturning ? 'Returning' : 'New'} • {vt.device})
                            </span>
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              vt.responded
                                ? 'bg-teal-500/15 text-teal-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {vt.responded ? 'Respondent' : 'Silent'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-300">
                          {vt.steps.map((st: any, sIdx: number) => (
                            <React.Fragment key={sIdx}>
                              {sIdx > 0 && <ArrowRight className="w-3 h-3 text-slate-600 shrink-0" />}
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[10px]">
                                {st.eventName}
                                {st.detail ? ` (${st.detail})` : ''}
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 py-8 text-center">
                    Anonymized session timelines appear once events arrive.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4. VISITOR JOURNEY & CONVERSION FUNNEL */}
          <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Compass className="w-4 h-4 text-blue-400" />
                  <span>Visitor Journey &amp; Conversion Funnel</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono uppercase text-slate-300">
                    {journey?.funnelMode === 'ecommerce' ? 'Commerce + Feedback' : 'Generic Journey'}
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Click any stage to inspect unique visitors, abandonment rates, and prior-period changes.
                </p>
              </div>
              {journey?.biggestAbandonmentPoint && (
                <div className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
                  <TrendingDown className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>
                    Biggest drop: <strong>{journey.biggestAbandonmentPoint.fromStage}</strong> →{' '}
                    <strong>{journey.biggestAbandonmentPoint.toStage}</strong> (
                    {journey.biggestAbandonmentPoint.dropOffPct}% drop-off)
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              {(journey?.stages || []).map((st: any, idx: number) => {
                const isSelected = selectedStage?.key === st.key;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setSelectedStage(isSelected ? null : st)}
                    className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'bg-blue-950/40 border-blue-500/60 shadow-md shadow-blue-500/10'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span>STAGE {idx + 1}</span>
                        {st.deltaPct !== null && (
                          <span
                            className={`flex items-center gap-0.5 font-semibold ${
                              st.deltaPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {st.deltaPct >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                            {st.deltaPct >= 0 ? '+' : ''}
                            {st.deltaPct}%
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-white mt-1 leading-snug">{st.label}</div>
                      <div className="text-2xl font-bold text-blue-400 font-mono mt-1.5">
                        {st.uniqueVisitors}
                      </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-slate-800/80 space-y-1 text-[11px]">
                      <div className="flex justify-between text-slate-400">
                        <span>Conv from start</span>
                        <span className="text-slate-200 font-mono">{st.conversionFromStartPct}%</span>
                      </div>
                      {idx > 0 && (
                        <div className="flex justify-between text-rose-300">
                          <span>Step drop-off</span>
                          <span className="font-mono">-{st.dropOffPct}%</span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedStage && (
              <div className="p-4 rounded-xl bg-slate-900/90 border border-blue-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Stage Inspection: {selectedStage.label} ({selectedStage.uniqueVisitors} unique visitors)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Tracked events: {(selectedStage.eventNames || []).join(', ')} • Prior period:{' '}
                      {selectedStage.priorPeriodVisitors} visitors
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedStage(null)}
                    className="p-1 text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {selectedStage.sampleVisitors?.length ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {selectedStage.sampleVisitors.map((v: any, idx: number) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs">
                        <div className="flex justify-between items-center font-semibold text-white">
                          <span>{v.visitorLabel}</span>
                          <span className={v.responded ? 'text-teal-400' : 'text-slate-500'}>
                            {v.responded ? 'Responded' : 'Silent'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 truncate">
                          {v.device} • Last: {v.lastPage}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No sample visitors reached this stage in the current filter.</p>
                )}
              </div>
            )}
          </div>

          {/* 5. PRIMARY BEHAVIOURAL FINDING */}
          {primary && (
            <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-6 space-y-5 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  Primary Finding • Observed Over {days} Days
                </span>
                <a
                  href="#segments-section"
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold"
                >
                  Jump to Segment Analysis ↓
                </a>
              </div>

              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug">
                  {primary.headline}
                </h2>
                <p className="text-sm text-slate-300 mt-2">{primary.summary}</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
                <div className="lg:col-span-2 bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">
                        Eligible Traffic ({kpis.eligibleUsers} visitors)
                      </span>
                      <span className="text-slate-400 font-mono">
                        {primary.trafficViewOnlyPct}% View-Only / {primary.trafficActivePct}% Active Participants
                      </span>
                    </div>
                    <div className="h-6 rounded-md overflow-hidden bg-slate-800 flex text-[11px] font-semibold">
                      <div
                        style={{ width: `${primary.trafficViewOnlyPct}%` }}
                        className="bg-blue-500 text-white flex items-center px-2 truncate"
                      >
                        {primary.trafficViewOnlyPct >= 15 ? `View-Only (${primary.trafficViewOnlyPct}%)` : ''}
                      </div>
                      <div
                        style={{ width: `${primary.trafficActivePct}%` }}
                        className="bg-slate-600 text-slate-100 flex items-center justify-end px-2 truncate"
                      >
                        {primary.trafficActivePct >= 18 ? `Active (${primary.trafficActivePct}%)` : ''}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">
                        Feedback Received ({kpis.respondents} respondents)
                      </span>
                      <span className="text-slate-400 font-mono">
                        {primary.feedbackViewOnlyPct}% View-Only / {primary.feedbackActivePct}% Active Participants
                      </span>
                    </div>
                    <div className="h-6 rounded-md overflow-hidden bg-slate-800 flex text-[11px] font-semibold">
                      <div
                        style={{ width: `${primary.feedbackViewOnlyPct}%` }}
                        className="bg-amber-500 text-slate-950 flex items-center px-2 truncate"
                      >
                        {primary.feedbackViewOnlyPct >= 15 ? `View-Only (${primary.feedbackViewOnlyPct}%)` : ''}
                      </div>
                      <div
                        style={{ width: `${primary.feedbackActivePct}%` }}
                        className="bg-teal-500 text-slate-950 flex items-center justify-end px-2 truncate"
                      >
                        {primary.feedbackActivePct >= 18 ? `Active (${primary.feedbackActivePct}%)` : ''}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Representation Deficit
                    </div>
                    <div
                      className={`text-3xl font-bold font-mono mt-1 ${
                        primary.representationDeficitPp < 0 ? 'text-rose-400' : 'text-teal-300'
                      }`}
                    >
                      {primary.representationDeficitPp > 0 ? '+' : ''}
                      {primary.representationDeficitPp} pp
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-800 text-xs text-slate-300">
                    <span className="text-slate-400 font-semibold block mb-0.5">Secondary Finding:</span>
                    {primary.secondaryFinding}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 6. SILENT VISITOR SEGMENTS (11 CLASSIFICATIONS) & SEGMENT OPPORTUNITIES */}
          <div id="segments-section" className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-teal-400" />
                  <span>Silent Visitor Segments (11 Telemetry Classifications)</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Eligibility prevents tagging first-time single-page arrivals as silent until observation depth or active engagement is reached.
                </p>
              </div>
              {segmentFilter !== 'all' && (
                <button
                  onClick={() => setSegmentFilter('all')}
                  className="px-3 py-1 rounded-lg bg-blue-600/20 text-blue-300 border border-blue-500/30 text-xs font-semibold"
                >
                  Clear Active Segment Filter
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {(data?.segments11 || []).map((seg: any) => {
                const isSelected = drilldownSegment?.key === seg.key;
                const isInsufficient = seg.key === 'insufficient_observation';
                return (
                  <div
                    key={seg.key}
                    onClick={() => setDrilldownSegment(isSelected ? null : seg)}
                    className={`cursor-pointer rounded-xl p-4 border transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'bg-blue-950/35 border-blue-500/60'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-white leading-tight">{seg.label}</h3>
                        <span title={seg.criteriaTooltip} className="text-slate-500 hover:text-slate-300 shrink-0">
                          <Info className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{seg.description}</p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">{isInsufficient ? 'Excluded' : 'Visitors'}</span>
                        <span className="font-bold font-mono text-white">{seg.eligibleCount}</span>
                      </div>
                      {!isInsufficient && (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Silent / Respondents</span>
                            <span className="font-mono text-slate-200">
                              {seg.silentCount} / <span className="text-teal-300">{seg.respondentCount}</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Response Rate</span>
                            <span className="font-mono text-blue-300">{seg.responseRatePct}%</span>
                          </div>
                        </>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                            seg.confidence === 'High'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : seg.confidence === 'Moderate'
                              ? 'bg-blue-500/15 text-blue-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {seg.confidence}
                        </span>
                        <span className="text-[10px] text-blue-400 font-semibold">Inspect →</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Segment Drilldown Panel */}
            {drilldownSegment && (
              <div className="p-4 rounded-xl bg-slate-900/90 border border-blue-500/30 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Segment Drilldown: {drilldownSegment.label}
                    </h4>
                    <p className="text-xs text-slate-400">{drilldownSegment.criteriaTooltip}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {drilldownSegment.key !== 'insufficient_observation' &&
                      drilldownSegment.key !== 'feedback_respondents' && (
                        <button
                          onClick={() =>
                            handleNavigateToFormsForSegment({
                              segmentKey: drilldownSegment.key,
                              segmentLabel: drilldownSegment.label,
                              triggerEvent:
                                drilldownSegment.key === 'checkout_abandoners'
                                  ? 'checkout_abandoned'
                                  : drilldownSegment.key === 'cart_abandoners'
                                  ? 'product_added_to_cart'
                                  : drilldownSegment.key === 'search_users'
                                  ? 'search_performed'
                                  : 'page_viewed',
                              suggestedQuestion: `What would help improve your experience as ${drilldownSegment.label.toLowerCase()}?`,
                            })
                          }
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold"
                        >
                          <span>Configure Targeting in Forms</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      )}
                    <button
                      onClick={() => setDrilldownSegment(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {drilldownSegment.sampleVisitors?.length ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {drilldownSegment.sampleVisitors.map((sv: any, idx: number) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs">
                        <div className="flex justify-between font-semibold text-white">
                          <span>{sv.visitorLabel}</span>
                          <span className={sv.responded ? 'text-teal-400' : 'text-amber-400'}>
                            {sv.responded ? 'Responded' : 'Silent'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">
                          {sv.device} • {sv.sessions} session(s) • {sv.events} events
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 truncate mt-0.5">
                          Last page: {sv.lastPage}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No individual visitors sampled for this segment.</p>
                )}
              </div>
            )}

            {/* Underrepresented Opportunity Recommendations (Links to Forms ONLY — NO Campaign Creation here) */}
            {data?.segmentOpportunities?.length > 0 && (
              <div className="pt-4 border-t border-slate-800/80 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-white">Segment Opportunities Requiring Voice Recovery</h3>
                  <p className="text-xs text-slate-400">
                    Campaign creation and targeting rules are managed inside <strong>Forms → Website Integration &amp; Targeting</strong>.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {data.segmentOpportunities.map((opp: any) => (
                    <div
                      key={opp.segmentKey}
                      className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{opp.segmentLabel}</span>
                          <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[10px] font-mono">
                            {opp.disparityPp} pp gap
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">{opp.recommendationText}</p>
                      </div>
                      <button
                        onClick={() =>
                          handleNavigateToFormsForSegment({
                            segmentKey: opp.segmentKey,
                            segmentLabel: opp.segmentLabel,
                            triggerEvent: opp.recommendedTrigger,
                            suggestedQuestion:
                              opp.segmentKey === 'checkout_abandoners'
                                ? 'What prevented you from completing your order today?'
                                : opp.segmentKey === 'cart_abandoners'
                                ? 'Is there anything holding you back before checkout?'
                                : 'Did you find what you were looking for today?',
                            suggestedOptions:
                              opp.segmentKey === 'checkout_abandoners'
                                ? ['Unexpected shipping/fees', 'Payment issue', 'Just comparing', 'Delivery time']
                                : ['Found it easily', 'Missing info/details', 'Price/shipping', 'Technical issue'],
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-xs font-semibold shrink-0 flex items-center gap-1.5"
                      >
                        <span>Configure in Forms</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 7. EXIT POINT ANALYSIS */}
          <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-4">
            <button
              type="button"
              onClick={() => toggleSection('exits')}
              className="w-full flex items-center justify-between text-left"
            >
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <LogOut className="w-4 h-4 text-amber-400" />
                  <span>Exit Point Analysis</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Where eligible visitors leave, preceding pages/events, and clearly labeled behavioural hypotheses.
                </p>
              </div>
              {openMethodology.exits ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
            </button>

            {openMethodology.exits && (
              <div className="overflow-x-auto">
                {data?.exitPointAnalysis?.length ? (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                        <th className="py-2.5 px-3">Exit Page</th>
                        <th className="py-2.5 px-3">Previous Page</th>
                        <th className="py-2.5 px-3">Segment</th>
                        <th className="py-2.5 px-3">Device</th>
                        <th className="py-2.5 px-3">Exit Rate</th>
                        <th className="py-2.5 px-3">Events Before Exit</th>
                        <th className="py-2.5 px-3">Pattern &amp; Interpretation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {data.exitPointAnalysis.map((ex: any) => (
                        <tr key={ex.exitPage} className="hover:bg-slate-900/50">
                          <td className="py-3 px-3 font-mono text-white font-semibold">{ex.exitPage}</td>
                          <td className="py-3 px-3 font-mono text-slate-400">{ex.previousPage}</td>
                          <td className="py-3 px-3 text-slate-200">{ex.topSegment}</td>
                          <td className="py-3 px-3 text-slate-300">{ex.topDevice}</td>
                          <td className="py-3 px-3 font-mono text-amber-300">
                            {ex.exitRatePct}% ({ex.exitsCount}/{ex.totalPageVisits})
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1">
                              {(ex.eventsBeforeExit || []).map((ev: string) => (
                                <span
                                  key={ev}
                                  className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[10px] text-slate-300"
                                >
                                  {ev}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-3 max-w-xs">
                            <div className="font-semibold text-white">{ex.detectedPattern}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              <span
                                className={`inline-block mr-1 px-1 py-0.2 rounded text-[9px] uppercase font-bold ${
                                  ex.explanationIsCollected
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {ex.explanationIsCollected ? 'Collected' : 'Possible Reason'}
                              </span>
                              {ex.possibleExplanation}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-xs text-slate-500 py-4">
                    No exit events or inactive eligible sessions recorded yet in this window.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 8. DEEP SEGMENT ANALYSIS (10 DIMENSIONS) */}
          <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Filter className="w-4 h-4 text-blue-400" />
                  <span>Deep Segment Analysis</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Explore visitor volume, response rate, and representation balance across 10 behavioural &amp; technical dimensions. Click any row to drill down.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {DEEP_DIMENSION_LABELS.map((dim) => (
                <button
                  key={dim.key}
                  onClick={() => setActiveDimension(dim.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    activeDimension === dim.key
                      ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                      : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {dim.label}
                </button>
              ))}
            </div>

            {activeDimension === 'geo' && !(data?.deepSegments?.geo?.length > 0) ? (
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-400">
                No geographic region traits (`country`, `region`, or `locale`) were collected cleanly in this project. FeedbackLab only displays geographic breakdowns when explicitly permitted and provided via user traits.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                      <th className="py-2.5 px-3">Segment</th>
                      <th className="py-2.5 px-3">Eligible Visitors</th>
                      <th className="py-2.5 px-3">Traffic Share</th>
                      <th className="py-2.5 px-3">Respondents</th>
                      <th className="py-2.5 px-3">Feedback Share</th>
                      <th className="py-2.5 px-3">Response Rate</th>
                      <th className="py-2.5 px-3">Gap (pp)</th>
                      <th className="py-2.5 px-3">Confidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {(data?.deepSegments?.[activeDimension] || []).map((row: any) => (
                      <tr
                        key={row.key}
                        onClick={() => setDrilldownSegment(row)}
                        className="hover:bg-slate-900/70 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3 font-semibold text-white">{row.label}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-200">{row.eligibleCount}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">{row.trafficSharePct}%</td>
                        <td className="py-2.5 px-3 font-mono text-teal-300">{row.respondentCount}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">{row.responseSharePct}%</td>
                        <td className="py-2.5 px-3 font-mono text-blue-300">{row.responseRatePct}%</td>
                        <td
                          className={`py-2.5 px-3 font-mono font-semibold ${
                            row.disparityPp <= -5
                              ? 'text-rose-400'
                              : row.disparityPp >= 5
                              ? 'text-emerald-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {row.disparityPp > 0 ? '+' : ''}
                          {row.disparityPp} pp
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300">
                            {row.confidence}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 9. RESPONDENTS VS SILENT USERS (BEHAVIOURAL COMPARISON) */}
          <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-4">
            <button
              type="button"
              onClick={() => toggleSection('behaviour')}
              className="w-full flex items-center justify-between text-left"
            >
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-teal-400" />
                  <span>Respondents vs Silent Users (Behavioural Comparison)</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Sample size: Respondents n={comparison?.sampleSize?.respondents || 0}, Silent Users n={comparison?.sampleSize?.silentUsers || 0}.{' '}
                  {comparison?.methodologyNote}
                </p>
              </div>
              {openMethodology.behaviour ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
            </button>

            {openMethodology.behaviour && comparison && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(comparison.metrics || []).map((m: any) => (
                    <div key={m.label} className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                      <div className="text-[11px] text-slate-400 font-medium">{m.label}</div>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <div>
                          <div className="text-[10px] uppercase text-slate-500">Silent</div>
                          <div className="text-sm font-bold text-white font-mono">{m.silentValue}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] uppercase text-teal-500">Respondents</div>
                          <div className="text-sm font-bold text-teal-300 font-mono">{m.respondentValue}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
                    <h4 className="font-bold text-white mb-2">Device Distribution</h4>
                    {(['Mobile', 'Desktop', 'Tablet'] as const).map((dev) => (
                      <div key={dev} className="flex justify-between py-1 border-b border-slate-800/60 last:border-0">
                        <span className="text-slate-400">{dev}</span>
                        <span className="font-mono text-slate-200">
                          Silent {comparison.deviceDistribution?.silent?.[dev] || 0} / Resp{' '}
                          <span className="text-teal-300">{comparison.deviceDistribution?.respondents?.[dev] || 0}</span>
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
                    <h4 className="font-bold text-white mb-2">Top Entry Pages</h4>
                    <div className="space-y-1">
                      <div className="text-[10px] uppercase text-slate-500">Silent Visitors</div>
                      {(comparison.entryPages?.silent || []).map((p: any) => (
                        <div key={`es_${p.page}`} className="flex justify-between font-mono text-slate-300">
                          <span className="truncate max-w-[160px]">{p.page}</span>
                          <span>{p.count}</span>
                        </div>
                      ))}
                      {(comparison.entryPages?.silent || []).length === 0 && <span className="text-slate-500">None</span>}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
                    <h4 className="font-bold text-white mb-2">Top Exit Pages</h4>
                    <div className="space-y-1">
                      <div className="text-[10px] uppercase text-slate-500">Silent Visitors</div>
                      {(comparison.exitPages?.silent || []).map((p: any) => (
                        <div key={`exs_${p.page}`} className="flex justify-between font-mono text-slate-300">
                          <span className="truncate max-w-[160px]">{p.page}</span>
                          <span>{p.count}</span>
                        </div>
                      ))}
                      {(comparison.exitPages?.silent || []).length === 0 && <span className="text-slate-500">None</span>}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 10. REPRESENTATION GAP RANKING TABLE */}
          <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => toggleSection('representation')}
                className="flex items-center gap-2 text-left"
              >
                <Users className="w-4 h-4 text-blue-400" />
                <div>
                  <h2 className="text-base font-bold text-white">Representation Gap Analysis</h2>
                  <p className="text-xs text-slate-400">
                    Consistent denominator across all segments: Eligible Unique Visitors ({kpis.eligibleUsers}).
                  </p>
                </div>
              </button>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={rankingSearch}
                  onChange={(e) => setRankingSearch(e.target.value)}
                  placeholder="Filter segments..."
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {openMethodology.representation && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                      <th className="py-2.5 px-3">Segment</th>
                      <th className="py-2.5 px-3">Traffic Share</th>
                      <th className="py-2.5 px-3">Feedback Share</th>
                      <th className="py-2.5 px-3">Gap (pp)</th>
                      <th className="py-2.5 px-3">Eligible / Respondents</th>
                      <th className="py-2.5 px-3">Sufficiency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredGapTable.map((row: any) => (
                      <tr
                        key={`${row.dimension}_${row.key}`}
                        onClick={() => setDrilldownSegment(row)}
                        className="hover:bg-slate-900/60 cursor-pointer"
                      >
                        <td className="py-2.5 px-3 font-semibold text-white">{row.label}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-300">{row.trafficSharePct}%</td>
                        <td className="py-2.5 px-3 font-mono text-teal-300">{row.responseSharePct}%</td>
                        <td
                          className={`py-2.5 px-3 font-mono font-bold ${
                            row.disparityPp <= -5
                              ? 'text-rose-400'
                              : row.disparityPp >= 5
                              ? 'text-emerald-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {row.disparityPp > 0 ? '+' : ''}
                          {row.disparityPp} pp
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-300">
                          {row.eligibleCount} / {row.respondentCount}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              row.sampleSufficient
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {row.confidence}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 11. EXPLAINABLE AI INSIGHTS (STATISTICAL OBSERVATIONS SEPARATED FROM AI HYPOTHESES) */}
          <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <span>Explainable Insights &amp; AI Hypotheses</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Deterministic statistical observations are strictly separated from AI-generated hypotheses. Nothing is generated without supporting telemetry.
                </p>
              </div>
              <button
                onClick={handleRunAiAnalysis}
                disabled={aiLoading || kpis.eligibleUsers < 5}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold shrink-0"
              >
                <Sparkles className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
                <span>{aiLoading ? 'Analyzing...' : 'Generate AI Hypotheses'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Statistical Observations */}
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Statistical Observations (Verified Telemetry)</span>
                </div>
                {data?.statisticalObservations?.length ? (
                  data.statisticalObservations.map((ins: any) => (
                    <div key={ins.id} className="p-4 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white text-sm">{ins.title}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300">
                          {ins.confidence}
                        </span>
                      </div>
                      <p className="text-slate-200">{ins.observation}</p>
                      <div className="text-slate-400">
                        <strong className="text-slate-300">Supporting Data:</strong> {ins.supportingData}
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                          Segment: {ins.segment}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                          Sample: n={ins.sampleSize}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                          Period: {ins.timePeriod}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-slate-800/70 text-teal-300">
                        <strong>Suggested Improvement:</strong> {ins.suggestedImprovement}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-xs text-slate-400">
                    Insufficient telemetry to compute deterministic observations yet (requires at least 3 eligible visitors).
                  </div>
                )}
              </div>

              {/* AI-Generated Hypotheses */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI-Generated Hypotheses (Model Interpretation)</span>
                  </div>
                  {aiProviderInfo && (
                    <span className="text-[10px] font-mono text-slate-500">
                      {aiProviderInfo.model}
                    </span>
                  )}
                </div>

                {kpis.eligibleUsers < 5 ? (
                  <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-xs text-slate-400">
                    Insufficient sample ({kpis.eligibleUsers}/5 minimum eligible visitors required before running AI hypotheses). No findings are fabricated.
                  </div>
                ) : aiHypotheses === null ? (
                  <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-xs text-slate-400">
                    Click <strong>Generate AI Hypotheses</strong> to synthesize cautious explanations strictly grounded in your observed segments and exit telemetry.
                  </div>
                ) : aiHypotheses.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-xs text-slate-400">
                    AI model unavailable or returned no additional hypotheses beyond the deterministic statistical observations.
                  </div>
                ) : (
                  aiHypotheses.map((ins: any, idx: number) => (
                    <div key={ins.id || idx} className="p-4 rounded-xl bg-blue-950/20 border border-blue-500/30 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white text-sm">{ins.title}</span>
                        <span className="px-2 py-0.5 rounded bg-blue-500/15 text-[10px] text-blue-300 border border-blue-500/30">
                          AI Hypothesis • {ins.confidence}
                        </span>
                      </div>
                      <p className="text-slate-200">{ins.observation}</p>
                      <div className="text-slate-400">
                        <strong className="text-slate-300">Supporting Data:</strong> {ins.supportingData}
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                          Segment: {ins.segment}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                          Sample: n={ins.sampleSize}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                          Period: {ins.timePeriod}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-slate-800/70 text-blue-300">
                        <strong>Suggested Improvement:</strong> {ins.suggestedImprovement}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* 12. FORMS TARGETING PERFORMANCE (READ-ONLY TRACKING) & DATA QUALITY / METHODOLOGY */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Before & After Form Targeting Performance (configured inside Forms) */}
            <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Globe className="w-4 h-4 text-teal-400" />
                    <span>Targeted Form Campaigns (Before &amp; After)</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configured under Forms → Website Integration &amp; Targeting.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('forms')}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-blue-300 border border-slate-700"
                >
                  Manage in Forms →
                </button>
              </div>

              {data?.campaigns?.length ? (
                <div className="space-y-2.5">
                  {data.campaigns.map((c: any) => (
                    <div
                      key={c.id}
                      onClick={() => {
                        setSelectedFormId(c.id);
                        setActiveTab('forms');
                      }}
                      className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-blue-500/40 cursor-pointer flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-white flex items-center gap-2">
                          <span>{c.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-300 text-[10px] uppercase">
                            {c.status}
                          </span>
                        </div>
                        <div className="text-slate-400 mt-0.5">
                          Target: {c.targetSegmentLabel} • Trigger: <span className="font-mono">{c.triggerEvent}</span>
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <div className="text-white font-bold">{c.totalResponses} resp</div>
                        <div className="text-[11px] text-slate-400">
                          {c.beforeResponseSharePct}% → {c.afterResponseSharePct}% (
                          <span className={c.recoveredPp >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                            {c.recoveredPp >= 0 ? '+' : ''}
                            {c.recoveredPp} pp
                          </span>
                          )
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-xs text-slate-400">
                  No forms currently have Website Integration &amp; Targeting enabled. Open any form inside <strong>Forms</strong> to configure triggers and segments.
                </div>
              )}
            </div>

            {/* Data Quality & Methodology */}
            <div className="rounded-2xl bg-[#0d1526] border border-slate-800/90 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Database className="w-4 h-4 text-blue-400" />
                    <span>Data Quality &amp; Methodology</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Ingestion integrity, deduplication health, and strict calculation formulas.
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                    dq?.sdkConnectionStatus === 'connected'
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {dq?.sdkConnectionStatus === 'connected' ? 'SDK Connected' : 'Awaiting Telemetry'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {[
                  { label: 'Last Event', val: formatRelativeTime(dq?.lastEventReceivedAt) },
                  { label: 'Last Sync', val: formatRelativeTime(dq?.lastSuccessfulSyncAt) },
                  { label: 'Total Received', val: dq?.totalEventsReceived ?? 0 },
                  { label: 'Processed', val: dq?.successfullyProcessedEvents ?? 0 },
                  { label: 'Failed Events', val: dq?.failedEvents ?? 0 },
                  { label: 'Duplicates Blocked', val: dq?.duplicateEventsDetected ?? 0 },
                  { label: 'Unidentified Sessions', val: dq?.unidentifiedSessions ?? 0 },
                  { label: 'Missing Visitor IDs', val: dq?.missingVisitorIdentifiers ?? 0 },
                  { label: 'Missing Properties', val: dq?.missingEventProperties ?? 0 },
                ].map((stat) => (
                  <div key={stat.label} className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
                    <div className="text-[10px] uppercase text-slate-500">{stat.label}</div>
                    <div className="text-sm font-bold text-white font-mono mt-0.5">{stat.val}</div>
                  </div>
                ))}
              </div>

              {dq?.warnings?.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 space-y-1 text-xs text-amber-200">
                  {dq.warnings.map((w: string, i: number) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 pt-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Metric Definitions (Consistent Denominators)
                </div>
                {(dq?.metricDefinitions || []).map((md: any) => (
                  <div key={md.metric} className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-xs">
                    <span className="font-semibold text-white">{md.metric}:</span>{' '}
                    <span className="text-slate-400 font-mono text-[11px]">{md.formula}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Eligibility & Observation Settings Modal */}
      <Modal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Eligibility, Observation & Event Mapping"
      >
        <div className="space-y-4 text-xs text-slate-200">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-1">
                Min Session (sec)
              </label>
              <input
                type="number"
                min={0}
                value={draftConfig.minSessionSeconds}
                onChange={(e) =>
                  setDraftConfig({ ...draftConfig, minSessionSeconds: Number(e.target.value) || 0 })
                }
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-1">
                Min Page Views
              </label>
              <input
                type="number"
                min={1}
                value={draftConfig.minPageViews}
                onChange={(e) =>
                  setDraftConfig({ ...draftConfig, minPageViews: Number(e.target.value) || 1 })
                }
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-1">
                Active Window (min)
              </label>
              <input
                type="number"
                min={1}
                value={draftConfig.activeTimeoutMinutes}
                onChange={(e) =>
                  setDraftConfig({ ...draftConfig, activeTimeoutMinutes: Number(e.target.value) || 15 })
                }
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-1">
                Frequency Cap (days)
              </label>
              <input
                type="number"
                min={1}
                value={draftConfig.frequencyCapDays}
                onChange={(e) =>
                  setDraftConfig({ ...draftConfig, frequencyCapDays: Number(e.target.value) || 7 })
                }
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] uppercase text-slate-400 mb-1">
              Active Participation Events (comma-separated)
            </label>
            <textarea
              rows={2}
              value={draftConfig.activeEvents}
              onChange={(e) => setDraftConfig({ ...draftConfig, activeEvents: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase text-slate-400 mb-1">
              Prompt Exposure / Invite Events
            </label>
            <input
              type="text"
              value={draftConfig.inviteEvents}
              onChange={(e) => setDraftConfig({ ...draftConfig, inviteEvents: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase text-slate-400 mb-1">
              Friction / Abandonment Events
            </label>
            <input
              type="text"
              value={draftConfig.errorEvents}
              onChange={(e) => setDraftConfig({ ...draftConfig, errorEvents: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              onClick={() => setSettingsOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                setConfig(draftConfig);
                setSettingsOpen(false);
              }}
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
            >
              Apply Rules
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
