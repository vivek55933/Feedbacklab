import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  Sparkles,
  MessageSquare,
  CheckCircle2,
  SkipForward,
  TrendingUp,
  Search,
  RefreshCw,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  X,
  Bot,
  User,
  Clock,
  Tag,
  ShieldCheck,
  BarChart3,
  ShoppingCart,
  AlertCircle,
  Code2,
} from 'lucide-react';

const STATUS_BADGE: Record<string, string> = {
  completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  awaiting_follow_up: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  skipped: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  failed: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  analyzing: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
};

const STATUS_LABEL: Record<string, string> = {
  completed: 'Completed',
  awaiting_follow_up: 'Awaiting Reply',
  skipped: 'Skipped',
  failed: 'AI Failed',
  analyzing: 'Analyzing',
};

const SENTIMENT_BADGE: Record<string, string> = {
  Positive: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  Negative: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  Mixed: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  Neutral: 'bg-slate-700/60 text-slate-300 border-slate-600/50',
};

const SENTIMENT_BAR: Record<string, string> = {
  Positive: 'bg-emerald-500',
  Neutral: 'bg-slate-400',
  Mixed: 'bg-amber-500',
  Negative: 'bg-rose-500',
  Unanalyzed: 'bg-slate-700',
};

export const ConversationalFollowUp: React.FC = () => {
  const { currentProject, currentEnvironment } = useApp();

  const [secretKey, setSecretKey] = useState<string>('');
  const [aiStatus, setAiStatus] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [conversations, setConversations] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & sorting
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterSentiment, setFilterSentiment] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterCampaign, setFilterCampaign] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  // Details drawer
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<any>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Resolve project/environment secret key for authenticated admin API calls
  useEffect(() => {
    let active = true;
    const loadKeysAndStatus = async () => {
      if (!currentProject || !currentEnvironment) return;
      try {
        const [keys, status] = await Promise.all([
          api.getKeys(currentProject.id, currentEnvironment.id),
          api.getConversationalAiStatus(),
        ]);
        if (!active) return;
        setAiStatus(status);

        let foundSecret = keys.find((k: any) => k.keyType === 'secret')?.key || '';
        // Fallback: check any secret key belonging to the same project
        if (!foundSecret) {
          const projKeys = await api.getKeys(currentProject.id);
          foundSecret = projKeys.find((k: any) => k.keyType === 'secret')?.key || '';
        }
        setSecretKey(foundSecret);
        if (!foundSecret) {
          setError(
            'No project secret key (sk_...) found for this environment. Create one in SDK Setup & Keys to unlock conversational analytics.'
          );
          setLoading(false);
        }
      } catch (err: any) {
        if (active) {
          setError(err.message || 'Failed to load AI configuration.');
          setLoading(false);
        }
      }
    };
    loadKeysAndStatus();
    return () => {
      active = false;
    };
  }, [currentProject?.id, currentEnvironment?.id]);

  const fetchData = useCallback(async () => {
    if (!secretKey || !currentEnvironment) return;
    try {
      setLoading(true);
      setError(null);
      const [analyticsRes, listRes] = await Promise.all([
        api.getConversationalAnalytics(secretKey, {
          environmentId: currentEnvironment.id,
          campaignId: filterCampaign,
        }),
        api.getConversationalList(secretKey, {
          environmentId: currentEnvironment.id,
          status: filterStatus,
          sentiment: filterSentiment,
          category: filterCategory,
          campaignId: filterCampaign,
          search,
          sortBy,
          sortOrder,
          page,
          pageSize: 10,
        }),
      ]);
      setAnalytics(analyticsRes);
      setConversations(listRes.items || []);
      setPagination(listRes.pagination || { page: 1, pageSize: 10, total: 0, totalPages: 1 });
    } catch (err: any) {
      setError(err.message || 'Failed to load conversational follow-up data.');
    } finally {
      setLoading(false);
    }
  }, [secretKey, currentEnvironment?.id, filterStatus, filterSentiment, filterCategory, filterCampaign, search, sortBy, sortOrder, page]);

  useEffect(() => {
    if (secretKey && currentEnvironment) {
      fetchData();
    }
  }, [fetchData, secretKey, currentEnvironment]);

  const openDetails = async (feedbackId: string) => {
    setSelectedId(feedbackId);
    setSelectedConversation(null);
    setDetailsLoading(true);
    try {
      const detail = await api.getConversationalDetails(secretKey, feedbackId);
      setSelectedConversation(detail);
    } catch (err: any) {
      setSelectedConversation(null);
      setError(err.message || 'Unable to load conversation details.');
    } finally {
      setDetailsLoading(false);
    }
  };

  const totals = analytics?.totals || {
    totalFeedback: 0,
    followUpsGenerated: 0,
    completedConversations: 0,
    completedWithFollowUp: 0,
    skippedFollowUps: 0,
    awaitingFollowUp: 0,
    failedAnalysis: 0,
    enrichmentRate: 0,
  };

  const kpiCards = [
    {
      label: 'Total Feedback',
      value: totals.totalFeedback,
      sub: `${totals.awaitingFollowUp} awaiting reply`,
      icon: MessageSquare,
      accent: 'text-indigo-400 bg-indigo-500/15 border-indigo-500/30',
    },
    {
      label: 'Follow-Up Generated',
      value: totals.followUpsGenerated,
      sub: 'Dynamic AI follow-ups',
      icon: Sparkles,
      accent: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30',
    },
    {
      label: 'Completed Conversations',
      value: totals.completedConversations,
      sub: `${totals.completedWithFollowUp} enriched by follow-up`,
      icon: CheckCircle2,
      accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
    },
    {
      label: 'Skipped Follow-Ups',
      value: totals.skippedFollowUps,
      sub: 'Original feedback saved',
      icon: SkipForward,
      accent: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
    },
    {
      label: 'Enrichment Rate',
      value: `${totals.enrichmentRate}%`,
      sub: 'Answered / generated',
      icon: TrendingUp,
      accent: 'text-violet-400 bg-violet-500/15 border-violet-500/30',
    },
  ];

  const categoriesList: Array<{ name: string; count: number; percentage: number }> = analytics?.categories || [];
  const campaignsList: Array<{ campaignId: string; count: number }> = analytics?.campaigns || [];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-white tracking-tight">AI Conversational Follow-Up</h2>
            {aiStatus?.configured ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {aiStatus.provider} · {aiStatus.model}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[11px] font-semibold">
                <AlertTriangle className="w-3 h-3" />
                AI Key Not Configured
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Live database analytics, follow-up conversations, and structured AI insights for{' '}
            <strong className="text-slate-200">{currentProject?.name}</strong> (
            <span className="text-indigo-400 font-semibold">{currentEnvironment?.name}</span>).
          </p>
        </div>
        <button
          onClick={fetchData}
          disabled={loading || !secretKey}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Data
        </button>
      </div>

      {/* Honest AI Configuration Notice */}
      {aiStatus && !aiStatus.configured && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-100/90 space-y-1.5">
            <div className="font-bold text-amber-300">
              AI provider API key is not configured — real follow-up generation is disabled
            </div>
            <p>
              Original user feedback is still safely stored in the database, but no fake or hardcoded AI questions are
              generated. Configure one provider in <code className="px-1.5 py-0.5 rounded bg-slate-900/80 text-amber-200">Feedbacklab/.env</code> and restart the API server:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2 text-slate-300">
                <div className="text-amber-300 font-semibold mb-1">Google Gemini</div>
                <div>GEMINI_API_KEY=your_key</div>
                <div>GEMINI_MODEL=gemini-3.6-flash</div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2 text-slate-300">
                <div className="text-amber-300 font-semibold mb-1">OpenAI / Compatible</div>
                <div>AI_API_KEY=your_key</div>
                <div>AI_BASE_URL=https://api.openai.com/v1</div>
                <div>AI_MODEL=gpt-4o-mini</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* A. Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">{card.label}</span>
                <div className={`w-8 h-8 rounded-xl border flex items-center justify-center ${card.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-white tracking-tight">{card.value}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{card.sub}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* D. AI Insights Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Category & Sentiment Distributions */}
        <div className="glass-panel rounded-2xl p-5 space-y-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-bold text-white">Category &amp; Sentiment Breakdown</h3>
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Sentiment</div>
            {(analytics?.sentiments || []).length === 0 ? (
              <p className="text-xs text-slate-500">No analyzed feedback yet.</p>
            ) : (
              analytics.sentiments.map((s: any) => (
                <div key={s.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300 font-medium">{s.name}</span>
                    <span className="text-slate-400 font-mono">
                      {s.count} ({s.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${SENTIMENT_BAR[s.name] || 'bg-indigo-500'}`}
                      style={{ width: `${Math.max(s.percentage, 3)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Categories</div>
            {categoriesList.length === 0 ? (
              <p className="text-xs text-slate-500">No categories recorded yet.</p>
            ) : (
              categoriesList.slice(0, 5).map((cat) => (
                <div key={cat.name} className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 truncate pr-2">{cat.name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-indigo-300 font-mono text-[11px] shrink-0">
                    {cat.count} · {cat.percentage}%
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Most Common Issues & Actionability */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <h3 className="text-sm font-bold text-white">Most Common Issues</h3>
          </div>

          {(analytics?.topIssues || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Issues will appear here as analyzed feedback is stored in the database.
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.topIssues.map((issue: any) => (
                <div key={issue.category} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{issue.category}</span>
                    <span className="text-[10px] font-mono text-rose-300 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-full">
                      {issue.count} report{issue.count === 1 ? '' : 's'}
                    </span>
                  </div>
                  {(issue.sampleSummary || issue.sampleReason) && (
                    <p className="text-[11px] text-slate-400 line-clamp-2">
                      {issue.sampleSummary || issue.sampleReason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Purchase Drop-Off & Factual Insights */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">Purchase Friction &amp; Insights</h3>
          </div>

          <div className="space-y-2">
            {(analytics?.insights || []).map((line: string, i: number) => (
              <div key={i} className="text-xs text-slate-300 flex items-start gap-2 bg-slate-900/50 rounded-lg p-2.5 border border-slate-800/80">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                <span>{line}</span>
              </div>
            ))}
          </div>

          {(analytics?.purchaseDropOffReasons || []).length > 0 && (
            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Incomplete Purchase Signals
              </div>
              {analytics.purchaseDropOffReasons.slice(0, 3).map((d: any, idx: number) => (
                <div key={idx} className="text-[11px] text-slate-300 bg-cyan-950/20 border border-cyan-800/30 rounded-lg p-2.5">
                  <div className="flex justify-between font-semibold text-cyan-300 mb-0.5">
                    <span>{d.category}</span>
                    <span>×{d.count}</span>
                  </div>
                  <p className="text-slate-400 line-clamp-2">{d.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* B. Conversation History Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Conversation History</h3>
            <p className="text-xs text-slate-400">
              Click any conversation to inspect the full AI chat timeline and structured summary.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search user, campaign, text..."
                className="bg-slate-900 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 w-52"
              />
            </div>

            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setPage(1);
              }}
              className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="awaiting_follow_up">Awaiting Reply</option>
              <option value="skipped">Skipped</option>
              <option value="failed">AI Failed</option>
            </select>

            <select
              value={filterSentiment}
              onChange={(e) => {
                setFilterSentiment(e.target.value);
                setPage(1);
              }}
              className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Sentiments</option>
              <option value="Positive">Positive</option>
              <option value="Neutral">Neutral</option>
              <option value="Mixed">Mixed</option>
              <option value="Negative">Negative</option>
            </select>

            <select
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value);
                setPage(1);
              }}
              className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Categories</option>
              {categoriesList.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={filterCampaign}
              onChange={(e) => {
                setFilterCampaign(e.target.value);
                setPage(1);
              }}
              className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All Campaigns</option>
              {campaignsList.map((c) => (
                <option key={c.campaignId} value={c.campaignId}>
                  {c.campaignId}
                </option>
              ))}
            </select>

            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [by, ord] = e.target.value.split(':');
                setSortBy(by);
                setSortOrder(ord as 'asc' | 'desc');
              }}
              className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="createdAt:asc">Oldest First</option>
              <option value="confidence:desc">Highest Confidence</option>
              <option value="status:asc">Status (A-Z)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">User ID</th>
                <th className="px-4 py-3 font-semibold">Campaign</th>
                <th className="px-4 py-3 font-semibold">Original Feedback</th>
                <th className="px-4 py-3 font-semibold">Follow-Up</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Sentiment</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading && conversations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin inline mr-2 text-indigo-400" />
                    Loading conversations...
                  </td>
                </tr>
              ) : conversations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    No conversational feedback found matching your filters. Trigger a conversation from the Demo Website or SDK.
                  </td>
                </tr>
              ) : (
                conversations.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => openDetails(c.id)}
                    className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3.5 font-mono text-slate-200 whitespace-nowrap">
                      {c.userId || 'anonymous'}
                    </td>
                    <td className="px-4 py-3.5 text-indigo-300 font-medium whitespace-nowrap">
                      {c.campaignId}
                    </td>
                    <td className="px-4 py-3.5 text-slate-200 max-w-xs truncate">
                      {c.originalResponse}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {c.followUps?.length > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 text-[10px] font-semibold">
                          <Sparkles className="w-3 h-3" />
                          Yes ({c.followUps.filter((f: any) => f.answer).length}/{c.followUps.length} answered)
                        </span>
                      ) : (
                        <span className="text-slate-500 text-[11px]">No</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                          STATUS_BADGE[c.status] || 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {STATUS_LABEL[c.status] || c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {c.aiAnalysis?.sentiment ? (
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                            SENTIMENT_BADGE[c.aiAnalysis.sentiment] || SENTIMENT_BADGE.Neutral
                          }`}
                        >
                          {c.aiAnalysis.sentiment}
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-300 whitespace-nowrap">
                      {c.aiAnalysis?.category || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap font-mono text-[11px]">
                      {new Date(c.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3.5 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing page <strong className="text-slate-200">{pagination.page}</strong> of{' '}
            <strong className="text-slate-200">{pagination.totalPages}</strong> ({pagination.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(p + 1, pagination.totalPages))}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* C. Conversation Details Slide-over Drawer */}
      {selectedId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-[#0d1322] border-l border-slate-800 h-full flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400" />
                  Conversation Details
                </h3>
                <p className="text-[11px] font-mono text-slate-400 mt-0.5">{selectedId}</p>
              </div>
              <button
                onClick={() => {
                  setSelectedId(null);
                  setSelectedConversation(null);
                }}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {detailsLoading || !selectedConversation ? (
                <div className="flex items-center justify-center py-20 text-slate-400 text-sm">
                  <RefreshCw className="w-5 h-5 animate-spin mr-2 text-indigo-400" />
                  Loading conversation...
                </div>
              ) : (
                <>
                  {/* Metadata Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                      <div className="text-[10px] uppercase text-slate-500 font-semibold flex items-center gap-1">
                        <Tag className="w-3 h-3" /> Category
                      </div>
                      <div className="text-xs font-bold text-white mt-1">
                        {selectedConversation.aiAnalysis?.category || 'Uncategorized'}
                      </div>
                    </div>
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">Sentiment</div>
                      <div className="text-xs font-bold text-white mt-1">
                        {selectedConversation.aiAnalysis?.sentiment || 'Unanalyzed'}
                      </div>
                    </div>
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                      <div className="text-[10px] uppercase text-slate-500 font-semibold flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Actionability
                      </div>
                      <div className="text-xs font-bold text-white mt-1">
                        {selectedConversation.aiAnalysis?.actionability || 'Unknown'}
                      </div>
                    </div>
                    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3">
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">Confidence</div>
                      <div className="text-xs font-bold text-indigo-300 mt-1">
                        {typeof selectedConversation.aiAnalysis?.confidence === 'number'
                          ? `${Math.round(selectedConversation.aiAnalysis.confidence * 100)}%`
                          : '—'}
                      </div>
                    </div>
                  </div>

                  {/* Final AI Summary */}
                  {selectedConversation.aiAnalysis?.summary && (
                    <div className="rounded-2xl bg-indigo-500/10 border border-indigo-500/30 p-4 space-y-1.5">
                      <div className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        AI-Generated Feedback Summary
                      </div>
                      <p className="text-sm text-slate-100 leading-relaxed">
                        {selectedConversation.aiAnalysis.summary}
                      </p>
                      {selectedConversation.aiAnalysis.provider && (
                        <div className="text-[10px] text-indigo-300/70 font-mono pt-1">
                          Provider: {selectedConversation.aiAnalysis.provider} · Model: {selectedConversation.aiAnalysis.model}
                        </div>
                      )}
                    </div>
                  )}

                  {selectedConversation.aiAnalysis?.error && (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-200">
                      <div className="font-bold text-amber-300 mb-0.5">AI Analysis Error</div>
                      <div className="font-mono text-[11px]">{selectedConversation.aiAnalysis.error}</div>
                    </div>
                  )}

                  {/* Chat-Style Timeline */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Conversation Timeline
                    </h4>
                    <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-4">
                      {/* Initial question */}
                      <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                          <Bot className="w-4 h-4 text-slate-300" />
                        </div>
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[85%]">
                          <div className="text-[10px] text-slate-400 font-semibold mb-1">Initial Question</div>
                          <p className="text-sm text-slate-100">{selectedConversation.originalQuestion}</p>
                        </div>
                      </div>

                      {/* Original user response */}
                      <div className="flex items-start gap-2.5 justify-end">
                        <div className="bg-indigo-600 rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[85%]">
                          <div className="text-[10px] text-indigo-200 font-semibold mb-1">
                            User ({selectedConversation.userId || 'anonymous'})
                          </div>
                          <p className="text-sm text-white">{selectedConversation.originalResponse}</p>
                        </div>
                        <div className="w-7 h-7 rounded-lg bg-indigo-500/20 flex items-center justify-center shrink-0">
                          <User className="w-4 h-4 text-indigo-300" />
                        </div>
                      </div>

                      {/* AI Follow-Ups */}
                      {(selectedConversation.followUps || []).map((fu: any) => (
                        <React.Fragment key={fu.id}>
                          <div className="flex items-start gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-cyan-500/20 flex items-center justify-center shrink-0">
                              <Sparkles className="w-4 h-4 text-cyan-300" />
                            </div>
                            <div className="bg-indigo-950/60 border border-indigo-500/30 rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[85%]">
                              <div className="text-[10px] text-cyan-300 font-semibold mb-1">
                                AI Follow-Up #{fu.sequenceNumber}
                              </div>
                              <p className="text-sm text-slate-100">{fu.question}</p>
                              {fu.reason && (
                                <p className="text-[11px] text-slate-400 mt-1.5 border-t border-slate-800/80 pt-1">
                                  Reason: {fu.reason}
                                </p>
                              )}
                            </div>
                          </div>

                          {fu.skipped ? (
                            <div className="flex justify-end">
                              <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold">
                                User skipped this follow-up question
                              </span>
                            </div>
                          ) : fu.answer ? (
                            <div className="flex items-start gap-2.5 justify-end">
                              <div className="bg-indigo-600 rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[85%]">
                                <div className="text-[10px] text-indigo-200 font-semibold mb-1">Follow-Up Answer</div>
                                <p className="text-sm text-white">{fu.answer}</p>
                              </div>
                              <div className="w-7 h-7 rounded-lg bg-indigo-500/20 flex items-center justify-center shrink-0">
                                <User className="w-4 h-4 text-indigo-300" />
                              </div>
                            </div>
                          ) : null}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  {/* Additional Metadata */}
                  <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Campaign</span>
                      <span className="font-mono text-indigo-300">{selectedConversation.campaignId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">User ID</span>
                      <span className="font-mono text-slate-200">{selectedConversation.userId || 'anonymous'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Status</span>
                      <span className="font-semibold text-white">
                        {STATUS_LABEL[selectedConversation.status] || selectedConversation.status}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Submitted
                      </span>
                      <span className="font-mono text-slate-300">
                        {new Date(selectedConversation.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {selectedConversation.aiAnalysis?.reason && (
                      <div className="pt-2 border-t border-slate-800">
                        <div className="text-slate-400 mb-1">AI Analysis Reason</div>
                        <p className="text-slate-200">{selectedConversation.aiAnalysis.reason}</p>
                      </div>
                    )}
                    {selectedConversation.context && Object.keys(selectedConversation.context).length > 0 && (
                      <details className="pt-2 border-t border-slate-800">
                        <summary className="cursor-pointer text-slate-400 hover:text-slate-200 flex items-center gap-1.5">
                          <Code2 className="w-3.5 h-3.5" /> Event &amp; Campaign Context (JSON)
                        </summary>
                        <pre className="mt-2 p-3 rounded-lg bg-slate-950 text-[11px] text-cyan-300 overflow-x-auto">
                          {JSON.stringify(selectedConversation.context, null, 2)}
                        </pre>
                      </details>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
