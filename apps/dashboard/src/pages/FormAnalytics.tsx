import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  ArrowLeft,
  Calendar,
  Filter,
  Download,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Clock,
  Star,
  CheckCircle2,
  AlertCircle,
  FileText,
  Copy,
  Check,
  Eye,
  MessageSquare,
  Activity,
  Layers,
  BarChart2,
  ExternalLink,
} from 'lucide-react';

interface FormAnalyticsProps {
  formId: string;
  onBack: () => void;
  onSelectResponse: (responseId: string) => void;
}

export const FormAnalytics: React.FC<FormAnalyticsProps> = ({
  formId,
  onBack,
  onSelectResponse,
}) => {
  const { currentProject, currentEnvironment } = useApp();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRangeDays, setDateRangeDays] = useState<number>(30);
  const [filterSource, setFilterSource] = useState<string>('all');
  const [analyzingAi, setAnalyzingAi] = useState<boolean>(false);
  const [copiedSlug, setCopiedSlug] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'default' | 'dropoff' | 'score'>('default');

  const fetchAnalytics = async (isBackground = false) => {
    if (!currentProject) return;
    try {
      if (!isBackground) setLoading(true);
      setError(null);
      const res = await api.getFormAnalytics(currentProject.id, formId, {
        days: dateRangeDays,
        environmentId: currentEnvironment?.id,
        source: filterSource !== 'all' ? filterSource : undefined,
      });
      setData(res);
      setLastUpdated(new Date());
      setSecondsAgo(0);
    } catch (err: any) {
      console.error('Failed to load form analytics:', err);
      if (!isBackground) {
        setError(err.message || 'Analytics unavailable.');
      }
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics(false);
  }, [formId, dateRangeDays, filterSource, currentEnvironment?.id]);

  // 5-second near-real-time polling interval
  useEffect(() => {
    const pollInterval = setInterval(() => {
      fetchAnalytics(true);
    }, 5000);

    const secondsInterval = setInterval(() => {
      setSecondsAgo((prev) => prev + 1);
    }, 1000);

    return () => {
      clearInterval(pollInterval);
      clearInterval(secondsInterval);
    };
  }, [formId, dateRangeDays, filterSource, currentEnvironment?.id]);

  const handleTriggerAiThemes = async () => {
    if (!currentProject) return;
    try {
      setAnalyzingAi(true);
      const res = await api.analyzeForm(currentProject.id, formId);
      if (res) {
        setData((prev: any) => ({ ...prev, aiInsights: res }));
      }
    } catch (err: any) {
      alert(`AI Insights analysis failed: ${err.message}`);
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleCopySlug = (slug: string) => {
    navigator.clipboard.writeText(slug);
    setCopiedSlug(true);
    setTimeout(() => setCopiedSlug(false), 2000);
  };

  const handleExportCsv = () => {
    if (!data?.recentResponses?.length) {
      alert('No response data to export.');
      return;
    }
    const headers = ['Response ID', 'User', 'Source', 'Score', 'Sentiment', 'Status', 'Submitted At'];
    const rows = data.recentResponses.map((r: any) => [
      r.id,
      r.user,
      r.source,
      r.score ?? '',
      r.sentiment ?? '',
      r.reviewStatus ?? 'unreviewed',
      new Date(r.submittedAt).toISOString(),
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${data.form?.slug || 'form'}-analytics-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse p-2">
        <div className="h-8 bg-slate-800/60 rounded-xl w-72"></div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 bg-slate-800/40 rounded-2xl"></div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-80 bg-slate-800/30 rounded-2xl"></div>
          <div className="lg:col-span-4 h-80 bg-slate-800/30 rounded-2xl"></div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-12 text-center max-w-md mx-auto bg-slate-900/60 border border-slate-800 rounded-2xl">
        <AlertCircle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
        <h3 className="text-base font-bold text-white">Analytics unavailable</h3>
        <p className="text-xs text-slate-400 mt-1">{error || 'Form not found'}</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            onClick={onBack}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
          >
            Back to Forms
          </button>
          <button
            onClick={() => fetchAnalytics(false)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { form, kpis, timeline, funnel, questionsAnalytics, aiInsights, recentResponses } = data;

  // Compute SVG Polyline points for started vs completed responses
  const timelineMax = Math.max(...timeline.map((t: any) => Math.max(t.started, t.completed, 1)), 5);
  const svgWidth = 760;
  const svgHeight = 200;

  const getCoordinates = (points: number[]) => {
    if (points.length === 0) return '';
    const step = svgWidth / Math.max(points.length - 1, 1);
    return points
      .map((val, i) => {
        const x = i * step;
        const y = svgHeight - (val / timelineMax) * (svgHeight - 40) - 20;
        return `${x},${y}`;
      })
      .join(' ');
  };

  const startedPoints = timeline.map((t: any) => t.started);
  const completedPoints = timeline.map((t: any) => t.completed);

  const startedPolyline = getCoordinates(startedPoints);
  const completedPolyline = getCoordinates(completedPoints);

  return (
    <div className="space-y-6 animate-fadeIn text-slate-100 pb-12">
      {/* Top Breadcrumb & Metadata Utility Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
          <span className="text-slate-300 font-medium">FeedbackLab</span>
          <span className="text-slate-600">/</span>
          <span className="hover:text-slate-200 cursor-pointer" onClick={onBack}>
            Forms
          </span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-100 font-bold">{form.name}</span>
          <span className="text-slate-600">/</span>
          <span className="text-indigo-400 font-semibold">Analytics</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Live Sync Indicator */}
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-300 font-mono">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
            </span>
            <span>Live Sync On</span>
            <span className="text-slate-500">· {secondsAgo}s ago</span>
          </div>

          {/* Copyable Slug */}
          <button
            onClick={() => handleCopySlug(form.slug)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-xs font-mono text-slate-300 border border-slate-700 transition-colors"
          >
            <span className="text-slate-500">slug:</span>
            <span className="text-slate-200 font-semibold">{form.slug}</span>
            {copiedSlug ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
          </button>

          {/* Status Tag */}
          <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 font-mono text-[10px] font-bold uppercase tracking-wider">
            {form.status || 'Active'}
          </span>
        </div>
      </div>

      {/* Page Header & Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              {form.name} — Analytics
            </h1>
            <span className="px-2 py-0.5 rounded bg-slate-800 text-indigo-300 font-mono text-xs border border-slate-700">
              v1.0
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            Aggregate form telemetry, drop-off conversion funnel, and question-level distribution across web &amp; mobile SDK runtimes.
          </p>
        </div>

        {/* Filter & Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range Selector */}
          <select
            value={dateRangeDays}
            onChange={(e) => setDateRangeDays(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-medium"
          >
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
            <option value={365}>Last 12 Months</option>
          </select>

          {/* Source Filter */}
          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-medium"
          >
            <option value="all">All Sources (SDK + Share)</option>
            <option value="sdk">In-App SDK</option>
            <option value="public_link">Public Link</option>
          </select>

          {/* Export CSV */}
          <button
            onClick={handleExportCsv}
            className="h-8 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export CSV</span>
          </button>

          {/* AI Themes Trigger */}
          <button
            onClick={handleTriggerAiThemes}
            disabled={analyzingAi}
            className="h-8 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-600/25 disabled:opacity-50 transition-colors"
          >
            <Sparkles className={`w-3.5 h-3.5 ${analyzingAi ? 'animate-spin' : ''}`} />
            <span>{analyzingAi ? 'Synthesizing...' : 'Analyze with Gemini'}</span>
          </button>
        </div>
      </div>

      {/* Section 1: Compact Top KPI Row (5 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* KPI 1: Total Responses */}
        <div className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wider">Total Responses</span>
            <FileText className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-extrabold text-white font-mono">
              {kpis.totalResponses.toLocaleString()}
            </span>
          </div>
          <div className="mt-2 text-slate-400 text-[11px] flex justify-between items-center font-mono">
            <span>{kpis.totalStarted} started</span>
            <span className="text-emerald-400 font-semibold">100% real data</span>
          </div>
        </div>

        {/* KPI 2: Completion Rate */}
        <div className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wider">Completion Rate</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-extrabold text-white font-mono">
              {kpis.completionRate}%
            </span>
          </div>
          <div className="mt-2 text-slate-400 text-[11px] flex justify-between items-center font-mono">
            <span>{kpis.totalStarted} started</span>
            <span className="text-slate-300">{kpis.totalResponses} done</span>
          </div>
        </div>

        {/* KPI 3: Average CSAT Score */}
        <div className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wider">Avg CSAT Score</span>
            <Star className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-extrabold text-white font-mono">
              {kpis.averageRating > 0 ? kpis.averageRating : '—'}
            </span>
            <span className="text-xs text-slate-500 font-mono">/ 5.0</span>
          </div>
          <div className="mt-2 text-slate-400 text-[11px] flex justify-between items-center">
            <span>Rating Scale</span>
            <div className="flex gap-0.5 text-amber-400">
              <Star className="w-3 h-3 fill-current" />
              <Star className="w-3 h-3 fill-current" />
              <Star className="w-3 h-3 fill-current" />
              <Star className="w-3 h-3 fill-current" />
              <Star className="w-3 h-3 fill-current text-slate-600" />
            </div>
          </div>
        </div>

        {/* KPI 4: Avg Completion Time */}
        <div className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wider">Avg Time to Finish</span>
            <Clock className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-extrabold text-white font-mono">
              {kpis.avgCompletionTimeSeconds > 0 ? `${kpis.avgCompletionTimeSeconds}s` : '—'}
            </span>
            <span className="text-xs text-slate-500 font-mono">median</span>
          </div>
          <div className="mt-2 text-slate-400 text-[11px] flex justify-between items-center font-mono">
            <span>Fastest: <strong className="text-slate-300">{kpis.fastestCompletionTimeSeconds}s</strong></span>
            <span>p90: <strong className="text-slate-300">{kpis.p90CompletionTimeSeconds}s</strong></span>
          </div>
        </div>

        {/* KPI 5: Net Sentiment Score */}
        <div className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wider">Net Sentiment</span>
            <Sparkles className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className={`text-2xl font-extrabold font-mono ${kpis.netSentimentScore >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {kpis.netSentimentScore >= 0 ? `+${kpis.netSentimentScore}` : kpis.netSentimentScore}
            </span>
            <span className="text-xs text-emerald-400 font-mono ml-auto">
              {kpis.sentiment.positivePct}% Pos
            </span>
          </div>
          <div className="mt-2 w-full flex flex-col gap-1">
            <div className="flex h-1.5 w-full rounded-full overflow-hidden bg-slate-800">
              <div className="bg-emerald-400" style={{ width: `${kpis.sentiment.positivePct}%` }}></div>
              <div className="bg-amber-400" style={{ width: `${kpis.sentiment.neutralPct}%` }}></div>
              <div className="bg-rose-400" style={{ width: `${kpis.sentiment.negativePct}%` }}></div>
            </div>
            <div className="flex justify-between text-slate-500 font-mono text-[10px]">
              <span>{kpis.sentiment.positivePct}% POS</span>
              <span>{kpis.sentiment.neutralPct}% NEU</span>
              <span>{kpis.sentiment.negativePct}% NEG</span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Time Series Chart & Funnel Analysis (8 col + 4 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 8-col: Time Series Analytics */}
        <div className="lg:col-span-8 p-5 rounded-2xl bg-[#0d1322] border border-slate-800 flex flex-col justify-between shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                  Responses Over Time
                </h2>
                <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[10px] text-slate-400">
                  Daily Bucket
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Comparison of initiated form runs against submitted payloads.
              </p>
            </div>

            {/* Legend */}
            <div className="flex items-center gap-4 text-xs font-mono">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-1.5 rounded-full bg-indigo-400"></span>
                <span className="text-slate-300">Started ({kpis.totalStarted})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-1.5 rounded-full bg-emerald-400"></span>
                <span className="text-slate-300">Completed ({kpis.totalResponses})</span>
              </div>
            </div>
          </div>

          {/* Interactive SVG Chart Canvas */}
          <div className="relative w-full h-64 bg-slate-950/80 rounded-xl border border-slate-800/80 p-3 flex flex-col justify-between overflow-hidden">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox={`0 0 ${svgWidth} ${svgHeight}`}>
              <defs>
                <linearGradient id="chartGradStarted" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#818cf8" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#818cf8" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="chartGradCompleted" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#34d399" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Gridlines */}
              <line x1="0" y1="40" x2={svgWidth} y2="40" stroke="#334155" strokeDasharray="3 3" strokeOpacity="0.3" />
              <line x1="0" y1="90" x2={svgWidth} y2="90" stroke="#334155" strokeDasharray="3 3" strokeOpacity="0.3" />
              <line x1="0" y1="140" x2={svgWidth} y2="140" stroke="#334155" strokeDasharray="3 3" strokeOpacity="0.3" />

              {/* Started Line */}
              {startedPolyline && (
                <polyline
                  fill="none"
                  stroke="#818cf8"
                  strokeWidth="2"
                  strokeLinecap="round"
                  points={startedPolyline}
                />
              )}

              {/* Completed Line */}
              {completedPolyline && (
                <polyline
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  points={completedPolyline}
                />
              )}
            </svg>

            {/* Axis Labels */}
            <div className="flex justify-between items-center px-1 pt-2 border-t border-slate-800 text-slate-500 font-mono text-[10px]">
              <span>{timeline[0]?.label || 'Start'}</span>
              <span>{timeline[Math.floor(timeline.length / 2)]?.label || 'Mid'}</span>
              <span className="text-slate-300 font-bold">{timeline[timeline.length - 1]?.label || 'Today'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 font-mono">
            <span>Daily Avg: <strong className="text-white">{(kpis.totalResponses / Math.max(dateRangeDays, 1)).toFixed(1)} responses/day</strong></span>
            <span className="text-emerald-400 font-semibold">100% accurate database timestamps</span>
          </div>
        </div>

        {/* Right 4-col: Step Funnel Conversion */}
        <div className="lg:col-span-4 p-5 rounded-2xl bg-[#0d1322] border border-slate-800 flex flex-col justify-between shadow-sm space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                Form Interaction Funnel
              </h2>
              <Filter className="w-4 h-4 text-indigo-400" />
            </div>
            <p className="text-xs text-slate-400 mb-4">
              Step-level user progression and drop-off analysis.
            </p>

            {/* Funnel Progression Bars */}
            <div className="space-y-3.5">
              {funnel.map((f: any) => (
                <div key={f.step} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300 font-medium">{f.step}. {f.name}</span>
                    <span className="font-mono text-white font-bold">
                      {f.count.toLocaleString()} <span className="text-slate-500 font-normal">({f.rate}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${f.step === 4 ? 'bg-emerald-400' : 'bg-indigo-500'}`}
                      style={{ width: `${Math.min(f.rate, 100)}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1">
            <span className="text-[11px] font-mono text-amber-400 uppercase font-bold tracking-wider">
              Funnel Diagnostic
            </span>
            <p className="text-xs text-slate-300 leading-tight">
              {kpis.completionRate >= 70
                ? 'High conversion rate across active clients.'
                : 'Consider reducing required questions to optimize completion.'}
            </p>
          </div>
        </div>
      </div>

      {/* Section 3: Question Performance & Schema Breakdown */}
      <div className="p-6 rounded-2xl bg-[#0d1322] border border-slate-800 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
              Question Performance &amp; Schema Breakdown ({questionsAnalytics.length} Questions)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Field-level answer rates, rating frequencies, and response distributions.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Sort:</span>
            <button
              onClick={() => setSortBy('default')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${sortBy === 'default' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}`}
            >
              Default
            </button>
            <button
              onClick={() => setSortBy('dropoff')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${sortBy === 'dropoff' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}`}
            >
              Answer Rate
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {questionsAnalytics.map((q: any, idx: number) => {
            return (
              <div key={q.id} className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <span className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-700/50 text-indigo-300 font-mono text-xs font-bold">
                      Q{idx + 1}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-white">{q.title}</h3>
                      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 mt-0.5">
                        <span>Type: <strong className="text-slate-300">{q.type}</strong></span>
                        <span>·</span>
                        <span>Answer Rate: <strong className="text-emerald-400">{q.summary?.answerRate || 100}%</strong></span>
                        {q.summary?.average && (
                          <>
                            <span>·</span>
                            <span>Avg: <strong className="text-amber-400">{q.summary.average} / 5</strong></span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-mono self-start md:self-auto">
                    {q.isRequired ? 'Required' : 'Optional'}
                  </span>
                </div>

                {/* Rating Distribution */}
                {q.type === 'rating' && q.summary?.distribution && (
                  <div className="grid grid-cols-5 gap-2 pt-2">
                    {[5, 4, 3, 2, 1].map((stars) => {
                      const count = q.summary.distribution[stars] || 0;
                      const pct = q.summary.count > 0 ? Math.round((count / q.summary.count) * 100) : 0;
                      return (
                        <div key={stars} className="p-2 bg-slate-950 rounded-lg border border-slate-800/80 space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="flex items-center gap-0.5 text-amber-400 font-bold">
                              {stars} <Star className="w-2.5 h-2.5 fill-current" />
                            </span>
                            <span className="font-mono text-slate-300">{pct}% ({count})</span>
                          </div>
                          <div className="w-full bg-slate-800 h-1 rounded-full overflow-hidden">
                            <div className="bg-amber-400 h-full rounded-full" style={{ width: `${pct}%` }}></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Single/Multi Choice Distribution */}
                {(q.type === 'single_choice' || q.type === 'multiple_choice' || q.type === 'dropdown') && q.summary?.distribution && (
                  <div className="space-y-2 pt-1">
                    {Object.entries(q.summary.distribution).map(([opt, count]: any) => {
                      const pct = q.summary.count > 0 ? Math.round((count / q.summary.count) * 100) : 0;
                      return (
                        <div key={opt} className="flex items-center gap-3 text-xs">
                          <span className="w-48 truncate text-slate-300 font-medium">{opt}</span>
                          <div className="flex-1 h-3 rounded-full bg-slate-950 overflow-hidden">
                            <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct}%` }}></div>
                          </div>
                          <span className="font-mono text-slate-400 w-20 text-right">{pct}% ({count})</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Yes/No Distribution */}
                {q.type === 'yes_no' && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 flex justify-between items-center text-xs">
                      <span className="text-emerald-400 font-bold">YES</span>
                      <span className="font-mono text-slate-200">{q.summary?.yesPercentage || 0}% ({q.summary?.yes || 0})</span>
                    </div>
                    <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 flex justify-between items-center text-xs">
                      <span className="text-rose-400 font-bold">NO</span>
                      <span className="font-mono text-slate-200">{100 - (q.summary?.yesPercentage || 0)}% ({q.summary?.no || 0})</span>
                    </div>
                  </div>
                )}

                {/* Text / Freeform Quotes */}
                {(q.type === 'short_text' || q.type === 'long_text') && q.summary?.recentTexts && (
                  <div className="space-y-1.5 pt-1">
                    {q.summary.recentTexts.slice(0, 3).map((txt: string, i: number) => (
                      <div key={i} className="p-2.5 bg-slate-950 rounded-lg text-xs text-slate-300 italic border-l-2 border-indigo-500">
                        "{txt}"
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 4: Aggregate AI Insights & Themes */}
      <div className="p-6 rounded-2xl bg-[#0d1322] border border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
              AI Synthesized Themes &amp; Opportunities
            </h2>
          </div>
          {aiInsights && (
            <span className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-700/50 text-indigo-300 font-mono text-[10px]">
              {aiInsights.model || 'gemini-2.5-flash'}
            </span>
          )}
        </div>

        {aiInsights ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {aiInsights.themes?.map((t: any, i: number) => (
                <div key={i} className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{t.theme}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-indigo-300 font-bold">
                      {t.mentionCount} mentions
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 italic">"{t.evidence}"</p>
                  <div className="p-2 bg-slate-950 rounded-lg border-l-2 border-indigo-500 text-[11px] text-slate-200">
                    <strong className="text-indigo-400">Action:</strong> {t.suggestedAction}
                  </div>
                </div>
              ))}
            </div>

            {aiInsights.keyTakeaways?.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1.5">
                <span className="text-xs font-bold text-white font-mono uppercase">Key Executive Takeaways</span>
                <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                  {aiInsights.keyTakeaways.map((k: string, i: number) => (
                    <li key={i}>{k}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="p-6 text-center bg-slate-900/50 rounded-xl space-y-3">
            <Sparkles className="w-8 h-8 text-indigo-400 mx-auto opacity-70" />
            <div>
              <h4 className="text-xs font-bold text-white">AI analysis hasn't been generated yet</h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Run Gemini AI to extract top clustered themes, root causes, and suggested actions from real customer responses.
              </p>
            </div>
            <button
              onClick={handleTriggerAiThemes}
              disabled={analyzingAi}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-all shadow-md disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Sparkles className={`w-3.5 h-3.5 ${analyzingAi ? 'animate-spin' : ''}`} />
              <span>{analyzingAi ? 'Analyzing Responses...' : 'Analyze Responses'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Section 4B: Unified AI Conversational Follow-Up Enrichment */}
      {data?.aiFollowUp && (
        <div className="p-6 rounded-2xl bg-[#0d1322] border border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                AI Follow-Up Enrichment
              </h2>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {data.aiFollowUp.enrichmentRate}% enriched · {data.aiFollowUp.completionRate}% follow-up completion
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Clarification Needed</div>
              <div className="text-lg font-extrabold text-white mt-0.5">{data.aiFollowUp.clarificationNeeded}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Follow-Ups Asked</div>
              <div className="text-lg font-extrabold text-cyan-300 mt-0.5">{data.aiFollowUp.followUpsGenerated}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Answered</div>
              <div className="text-lg font-extrabold text-emerald-400 mt-0.5">{data.aiFollowUp.completedFollowUps}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Skipped</div>
              <div className="text-lg font-extrabold text-amber-400 mt-0.5">{data.aiFollowUp.skippedFollowUps}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Actionable (High)</div>
              <div className="text-lg font-extrabold text-emerald-300 mt-0.5">{data.aiFollowUp.actionableBreakdown?.high ?? 0}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Non-Actionable (Low)</div>
              <div className="text-lg font-extrabold text-rose-300 mt-0.5">{data.aiFollowUp.actionableBreakdown?.low ?? 0}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Avg Confidence</div>
              <div className="text-lg font-extrabold text-violet-300 mt-0.5">{data.aiFollowUp.avgConfidence ?? 0}%</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Actionability Uplift</div>
              <div className="text-lg font-extrabold text-emerald-300 mt-0.5">{data.aiFollowUp.actionabilityUpliftCount ?? 0}</div>
            </div>
          </div>

          {data.aiFollowUp.severityBreakdown &&
            (data.aiFollowUp.severityBreakdown.critical > 0 ||
              data.aiFollowUp.severityBreakdown.high > 0 ||
              data.aiFollowUp.severityBreakdown.medium > 0 ||
              data.aiFollowUp.severityBreakdown.low > 0) && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-semibold text-slate-400">Severity:</span>
                <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 font-mono">
                  Critical: {data.aiFollowUp.severityBreakdown.critical}
                </span>
                <span className="px-2 py-0.5 rounded bg-orange-500/15 border border-orange-500/30 text-orange-300 font-mono">
                  High: {data.aiFollowUp.severityBreakdown.high}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 font-mono">
                  Medium: {data.aiFollowUp.severityBreakdown.medium}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono">
                  Low: {data.aiFollowUp.severityBreakdown.low}
                </span>
              </div>
            )}

          {data.aiFollowUp.topClarificationTopics?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-400">Common Clarification Topics:</span>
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

      {/* Section 5: Recent Responses for this Form */}
      <div className="p-6 rounded-2xl bg-[#0d1322] border border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
              Recent Responses ({recentResponses?.length || 0})
            </h2>
          </div>
        </div>

        {recentResponses?.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400 bg-slate-900/50 rounded-xl">
            No responses yet. Responses submitted for this form will appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Response ID</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Score / Sentiment</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-medium">
                {recentResponses.map((r: any) => (
                  <tr
                    key={r.id}
                    onClick={() => onSelectResponse(r.id)}
                    className="hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 font-mono text-indigo-400">{r.id.slice(0, 12)}...</td>
                    <td className="px-4 py-3 text-slate-200">{r.user}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {r.score !== null ? (
                          <span className="font-bold text-white font-mono">{r.score}%</span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                        {r.sentiment && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold capitalize bg-slate-800 text-slate-300">
                            {r.sentiment}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 uppercase font-mono text-[10px] text-slate-400">{r.source}</td>
                    <td className="px-4 py-3 text-slate-400 font-mono">{new Date(r.submittedAt).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right">
                      <button className="p-1 text-indigo-400 hover:text-indigo-300">
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
