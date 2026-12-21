import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  MessageSquare,
  Activity,
  Users,
  Compass,
  Star,
  TrendingUp,
  RefreshCw,
  Clock,
  CheckCircle2,
  ExternalLink,
  Sparkles,
} from 'lucide-react';

export const Overview: React.FC = () => {
  const { currentProject, currentEnvironment, setActiveTab } = useApp();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = async () => {
    if (!currentProject || !currentEnvironment) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.getAnalyticsOverview(currentProject.id, currentEnvironment.id);
      setData(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, [currentProject?.id, currentEnvironment?.id]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-400">
        <RefreshCw className="w-6 h-6 animate-spin mr-2 text-indigo-400" />
        <span>Calculating real-time platform intelligence...</span>
      </div>
    );
  }

  const kpis = [
    {
      title: 'Total Responses',
      value: data?.totalResponses ?? 0,
      icon: MessageSquare,
      color: 'from-blue-500/20 to-indigo-500/20 text-indigo-400 border-indigo-500/30',
      subtitle: `${data?.recentResponses?.length || 0} recent submissions`,
    },
    {
      title: 'Total Ingested Events',
      value: data?.totalEvents ?? 0,
      icon: Activity,
      color: 'from-emerald-500/20 to-teal-500/20 text-emerald-400 border-emerald-500/30',
      subtitle: 'Real-time telemetry',
    },
    {
      title: 'Active Sessions',
      value: data?.totalSessions ?? 0,
      icon: Compass,
      color: 'from-purple-500/20 to-pink-500/20 text-purple-400 border-purple-500/30',
      subtitle: 'Connected browser sessions',
    },
    {
      title: 'Unique Identified Users',
      value: data?.totalUsers ?? 0,
      icon: Users,
      color: 'from-amber-500/20 to-orange-500/20 text-amber-400 border-amber-500/30',
      subtitle: 'With custom traits',
    },
  ];

  const nps = data?.nps || { score: 0, total: 0, promoters: 0, passives: 0, detractors: 0 };
  const totalNps = nps.total || 1;
  const promoterPct = Math.round((nps.promoters / totalNps) * 100);
  const passivePct = Math.round((nps.passives / totalNps) * 100);
  const detractorPct = Math.round((nps.detractors / totalNps) * 100);

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Title & Refresh */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Product Intelligence Overview</h2>
          <p className="text-sm text-slate-400 mt-1">
            Real aggregated metrics for <strong className="text-slate-200">{currentProject?.name}</strong> (
            <span className="text-indigo-400 font-semibold">{currentEnvironment?.name}</span>)
          </p>
        </div>
        <button
          onClick={fetchOverview}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700/60 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <div key={idx} className="glass-panel glass-panel-hover rounded-2xl p-5 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  {kpi.title}
                </span>
                <div className={`p-2.5 rounded-xl border bg-gradient-to-br ${kpi.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4">
                <div className="text-3xl font-extrabold text-white tracking-tight">{kpi.value}</div>
                <div className="text-xs text-slate-400 mt-1">{kpi.subtitle}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Satisfaction & NPS Intelligence */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CSAT / Average Rating */}
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
              <span>Customer Satisfaction (CSAT)</span>
            </h3>
            <span className="text-xs text-slate-400">Based on rating questions</span>
          </div>

          <div className="flex items-baseline gap-4 mt-2">
            <span className="text-4xl font-extrabold text-white">{data?.averageRating || '0.0'}</span>
            <span className="text-slate-400 text-sm">/ 5.0 Star Average</span>
          </div>

          <div className="flex gap-1.5 mt-3">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-6 h-6 ${
                  star <= Math.round(data?.averageRating || 0)
                    ? 'text-amber-400 fill-amber-400'
                    : 'text-slate-700'
                }`}
              />
            ))}
          </div>

          <p className="text-xs text-slate-400 mt-4">
            Computed dynamically from <strong>{data?.ratingCount || 0}</strong> verified user rating answers.
          </p>
        </div>

        {/* Net Promoter Score (NPS) */}
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-indigo-400" />
              <span>Net Promoter Score (NPS)</span>
            </h3>
            <span className="text-xs text-slate-400">Scale: -100 to +100</span>
          </div>

          <div className="flex items-baseline gap-4 mt-2">
            <span
              className={`text-4xl font-extrabold ${
                nps.score >= 50
                  ? 'text-emerald-400'
                  : nps.score >= 0
                  ? 'text-indigo-400'
                  : 'text-rose-400'
              }`}
            >
              {nps.score > 0 ? `+${nps.score}` : nps.score}
            </span>
            <span className="text-slate-400 text-sm font-medium">
              {nps.score >= 50 ? 'World-Class' : nps.score >= 0 ? 'Good' : 'Needs Improvement'}
            </span>
          </div>

          {/* Breakdown bar */}
          <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden flex mt-4">
            <div
              style={{ width: `${nps.total ? promoterPct : 0}%` }}
              className="bg-emerald-500 h-full transition-all"
              title={`Promoters (9-10): ${nps.promoters}`}
            />
            <div
              style={{ width: `${nps.total ? passivePct : 0}%` }}
              className="bg-amber-500 h-full transition-all"
              title={`Passives (7-8): ${nps.passives}`}
            />
            <div
              style={{ width: `${nps.total ? detractorPct : 0}%` }}
              className="bg-rose-500 h-full transition-all"
              title={`Detractors (0-6): ${nps.detractors}`}
            />
          </div>

          <div className="flex justify-between text-xs text-slate-400 mt-3 font-medium">
            <span className="text-emerald-400">Promoters: {nps.promoters} ({nps.total ? promoterPct : 0}%)</span>
            <span className="text-amber-400">Passives: {nps.passives} ({nps.total ? passivePct : 0}%)</span>
            <span className="text-rose-400">Detractors: {nps.detractors} ({nps.total ? detractorPct : 0}%)</span>
          </div>
        </div>
      </div>

      {/* Unified AI Follow-Up Enrichment Summary */}
      {data?.aiFollowUp && (
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>AI Conversational Follow-Up Enrichment</span>
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              Computed across all forms, ratings, NPS &amp; CSAT submissions
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3">
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Clarification Needed</div>
              <div className="text-xl font-extrabold text-white mt-1">{data.aiFollowUp.clarificationNeeded}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Follow-Ups Completed</div>
              <div className="text-xl font-extrabold text-emerald-400 mt-1">{data.aiFollowUp.completedFollowUps}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Skipped Follow-Ups</div>
              <div className="text-xl font-extrabold text-amber-400 mt-1">{data.aiFollowUp.skippedFollowUps}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Follow-Up Completion</div>
              <div className="text-xl font-extrabold text-indigo-300 mt-1">{data.aiFollowUp.completionRate}%</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Enrichment Rate</div>
              <div className="text-xl font-extrabold text-cyan-300 mt-1">{data.aiFollowUp.enrichmentRate}%</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Avg AI Confidence</div>
              <div className="text-xl font-extrabold text-violet-300 mt-1">{data.aiFollowUp.avgConfidence ?? 0}%</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Actionability Uplift</div>
              <div className="text-xl font-extrabold text-emerald-300 mt-1">{data.aiFollowUp.actionabilityUpliftCount ?? 0}</div>
            </div>
          </div>

          {data.aiFollowUp.severityBreakdown &&
            (data.aiFollowUp.severityBreakdown.critical > 0 ||
              data.aiFollowUp.severityBreakdown.high > 0 ||
              data.aiFollowUp.severityBreakdown.medium > 0 ||
              data.aiFollowUp.severityBreakdown.low > 0) && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                <span className="font-semibold text-slate-400">Severity Breakdown:</span>
                <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 font-mono">
                  Critical: {data.aiFollowUp.severityBreakdown.critical}
                </span>
                <span className="px-2 py-0.5 rounded bg-orange-500/15 border border-orange-500/30 text-orange-300 font-mono">
                  High: {data.aiFollowUp.severityBreakdown.high}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono">
                  Medium: {data.aiFollowUp.severityBreakdown.medium}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono">
                  Low: {data.aiFollowUp.severityBreakdown.low}
                </span>
              </div>
            )}

          {data.aiFollowUp.topClarificationTopics?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold text-slate-400">Top Clarification Topics:</span>
              {data.aiFollowUp.topClarificationTopics.map((t: any) => (
                <span
                  key={t.topic}
                  className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/25 text-indigo-300 text-[11px] font-medium"
                >
                  {t.topic} ({t.count})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Recent Responses List */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">Recent Feedback Submissions</h3>
            <p className="text-xs text-slate-400 mt-0.5">Live incoming feedback from in-app SDK and public links</p>
          </div>
          <button
            onClick={() => setActiveTab('responses')}
            className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1"
          >
            <span>View All Responses</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>

        {data?.recentResponses?.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-sm">
            No responses recorded in this environment yet. Try submitting feedback from the{' '}
            <button
              onClick={() => setActiveTab('sdk-playground')}
              className="text-indigo-400 underline font-semibold"
            >
              SDK Playground
            </button>
            !
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {data?.recentResponses?.map((resp: any) => (
              <div
                key={resp.id}
                onClick={() => setActiveTab('responses')}
                className="p-4 hover:bg-slate-800/30 transition-colors flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                      resp.sentiment === 'positive'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : resp.sentiment === 'negative'
                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        : 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}
                  >
                    {resp.score !== null ? `${resp.score}%` : 'N/A'}
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-100">{resp.formName}</h4>
                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                      <span className="capitalize font-mono px-1.5 py-0.2 rounded bg-slate-800 text-[10px]">
                        {resp.source}
                      </span>
                      <span>•</span>
                      <span>{resp.answersCount} answers</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-400 font-mono">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>{new Date(resp.submittedAt).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
