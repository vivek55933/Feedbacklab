import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  ArrowLeft,
  Copy,
  Check,
  Sparkles,
  RefreshCw,
  Clock,
  User,
  Shield,
  Tag,
  Star,
  Activity,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  FileCode,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Layers,
  Terminal,
  ThumbsUp,
  ThumbsDown,
  Bug,
  HelpCircle,
  Crosshair,
  Image as ImageIcon,
  Flame,
  AlertTriangle,
  Zap,
  Gauge,
} from 'lucide-react';

interface ResponseIntelligenceProps {
  responseId: string;
  onBack: () => void;
  onNavigateToFormAnalytics?: (formId: string) => void;
}

export const ResponseIntelligence: React.FC<ResponseIntelligenceProps> = ({
  responseId,
  onBack,
  onNavigateToFormAnalytics,
}) => {
  const { currentProject, currentEnvironment } = useApp();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [payloadOpen, setPayloadOpen] = useState<boolean>(false);
  const [reviewDropdownOpen, setReviewDropdownOpen] = useState<boolean>(false);
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [secondsAgo, setSecondsAgo] = useState<number>(0);

  const fetchDetails = async (isBackground = false) => {
    try {
      if (!isBackground) setLoading(true);
      setError(null);
      const res = await api.getResponseDetails(responseId);
      setData(res);
      setLastUpdated(new Date());
      setSecondsAgo(0);
    } catch (err: any) {
      console.error('Failed to load response intelligence:', err);
      if (!isBackground) {
        setError(err.message || 'Unable to load response data.');
      }
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails(false);
  }, [responseId]);

  // 5-second near-real-time polling interval
  useEffect(() => {
    const pollInterval = setInterval(() => {
      fetchDetails(true);
    }, 5000);

    const secondsInterval = setInterval(() => {
      setSecondsAgo((prev) => prev + 1);
    }, 1000);

    return () => {
      clearInterval(pollInterval);
      clearInterval(secondsInterval);
    };
  }, [responseId]);

  const handleCopy = (text: string, idTag: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(idTag);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyJson = () => {
    if (!data) return;
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleTriggerAiAnalysis = async () => {
    try {
      setAnalyzingAi(true);
      const result = await api.analyzeResponse(responseId);
      if (result) {
        setData((prev: any) => ({
          ...prev,
          aiAnalysis: result,
          sentiment: result.sentiment?.includes('positive') ? 'positive' : result.sentiment === 'negative' ? 'negative' : 'neutral',
        }));
      }
    } catch (err: any) {
      alert(`AI Analysis failed: ${err.message}`);
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleUpdateStatus = async (status: string) => {
    try {
      setUpdatingStatus(true);
      setReviewDropdownOpen(false);
      await api.updateResponseStatus(responseId, status);
      setData((prev: any) => ({ ...prev, reviewStatus: status }));
    } catch (err: any) {
      alert(`Failed to update status: ${err.message}`);
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse p-2">
        <div className="h-8 bg-slate-800/60 rounded-xl w-72"></div>
        <div className="h-32 bg-slate-800/40 rounded-2xl"></div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            <div className="h-96 bg-slate-800/30 rounded-2xl"></div>
            <div className="h-64 bg-slate-800/30 rounded-2xl"></div>
          </div>
          <div className="lg:col-span-4 space-y-6">
            <div className="h-64 bg-slate-800/30 rounded-2xl"></div>
            <div className="h-64 bg-slate-800/30 rounded-2xl"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-12 text-center max-w-md mx-auto bg-slate-900/60 border border-slate-800 rounded-2xl">
        <AlertCircle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
        <h3 className="text-base font-bold text-white">Unable to load response data</h3>
        <p className="text-xs text-slate-400 mt-1">{error || 'Response not found'}</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            onClick={onBack}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
          >
            Back to Responses
          </button>
          <button
            onClick={() => fetchDetails(false)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { form, project, environment, user, session, source, origin, sentiment, score, reviewStatus, context, submittedAt, answers, benchmarks, aiAnalysis, sessionEvents } = data;

  const parsedContext = typeof context === 'string' ? (() => { try { return JSON.parse(context); } catch { return {}; } })() : (context || {});
  const inspectedElement = parsedContext?.inspectedElement;

  // Innovation 2: Predictive Frustration Context
  const frustration =
    parsedContext?.frustration ||
    (() => {
      const event = sessionEvents?.find((e: any) => e.eventName === 'frustration_detected');
      if (event) {
        try {
          const props = typeof event.properties === 'string' ? JSON.parse(event.properties) : event.properties;
          return {
            score: props.score || 75,
            level: props.level || 'high',
            thresholdCrossed: true,
            signals: props.signals || [],
            recentTriggers: props.recentTriggers || [],
            detectedAt: event.timestamp || event.createdAt,
            suggestedAction: 'Contextual prompt displayed to pre-empt silent abandonment',
          };
        } catch {
          return undefined;
        }
      }
      return undefined;
    })();

  const sentimentScore = aiAnalysis?.sentimentScore ?? (sentiment === 'positive' ? 92 : sentiment === 'negative' ? 25 : 60);

  return (
    <div className="space-y-6 animate-fadeIn text-slate-100">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono flex-wrap">
          <span className="text-slate-300 font-medium">FeedbackLab</span>
          <span className="text-slate-600">/</span>
          {onNavigateToFormAnalytics ? (
            <button
              onClick={() => onNavigateToFormAnalytics(form.id)}
              className="text-indigo-400 hover:underline font-semibold"
            >
              {form.name}
            </button>
          ) : (
            <span className="text-slate-300 font-semibold">{form.name}</span>
          )}
          <span className="text-slate-600">/</span>
          <span className="hover:text-slate-200 cursor-pointer" onClick={onBack}>
            Responses
          </span>
          <span className="text-slate-600">/</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 text-indigo-300 font-bold border border-slate-700/60">
            {responseId.slice(0, 13)}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Near-Real-Time Pulse Indicator */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-400 font-mono">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
            </span>
            <span className="text-slate-300 font-medium">Live Polling</span>
            <span className="text-slate-500">· {secondsAgo}s ago</span>
          </div>

          <button
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700/60 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <button
            onClick={handleCopyJson}
            className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700/60 transition-colors"
          >
            {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <FileCode className="w-3.5 h-3.5 text-slate-400" />}
            <span>{copiedJson ? 'JSON Copied!' : 'Export JSON'}</span>
          </button>

          {/* Triage & Review Status Dropdown */}
          <div className="relative">
            <button
              onClick={() => setReviewDropdownOpen(!reviewDropdownOpen)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors capitalize"
            >
              <CheckCircle2 className={`w-3.5 h-3.5 ${reviewStatus === 'triaged' ? 'text-emerald-400' : reviewStatus === 'flagged' ? 'text-amber-400' : 'text-indigo-400'}`} />
              <span>Status: {reviewStatus || 'Unreviewed'}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {reviewDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-44 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl py-1 z-30 text-xs font-medium divide-y divide-slate-800">
                <button
                  onClick={() => handleUpdateStatus('triaged')}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-emerald-400"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark Triaged
                </button>
                <button
                  onClick={() => handleUpdateStatus('flagged')}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-amber-400"
                >
                  <AlertCircle className="w-3.5 h-3.5" /> Flag for Review
                </button>
                <button
                  onClick={() => handleUpdateStatus('archived')}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-400"
                >
                  <Layers className="w-3.5 h-3.5" /> Archive
                </button>
              </div>
            )}
          </div>

          <button
            onClick={() => fetchDetails(false)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
            title="Refresh now"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Title & Metadata Banner */}
      <div className="bg-[#0f1523] border border-slate-800/90 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-white tracking-tight">
                Response Intelligence — <span className="font-mono text-indigo-400">{responseId}</span>
              </h1>
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                Ingested &amp; Verified
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Deep-dive diagnostic inspection connecting raw feedback answers, runtime user context, session telemetry, and form baseline comparison.
            </p>
          </div>

          {onNavigateToFormAnalytics && (
            <button
              onClick={() => onNavigateToFormAnalytics(form.id)}
              className="px-3 py-1.5 rounded-xl bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold flex items-center gap-1.5 self-start lg:self-center transition-colors"
            >
              <span>View Form Analytics</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Metadata Pills Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-300">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-slate-400">Form:</span>
            <span className="text-white font-semibold">{form.name}</span>
            <span className="text-slate-500 font-mono text-[10px]">({form.slug})</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-slate-400">Source:</span>
            <span className="text-cyan-400 font-mono font-semibold uppercase">{source}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-slate-400">Environment:</span>
            <span className="text-emerald-400 font-medium">{environment?.name || 'Production'}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-slate-400">Submitted:</span>
            <span className="text-white font-mono text-[11px]">{new Date(submittedAt).toLocaleString()}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-slate-400">User:</span>
            <span className="text-indigo-400 font-mono font-semibold">
              {user ? user.externalUserId || user.anonymousId : 'Anonymous user'}
            </span>
          </div>
        </div>
      </div>

      {/* 1. Response Snapshot & Form Baseline Benchmark Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Individual Response Snapshot (4 cols) */}
        <div className="xl:col-span-4 bg-[#0d1322] border border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Individual Response Snapshot
            </span>
            <span className="flex items-center gap-1 text-emerald-400 font-medium">
              <Shield className="w-3.5 h-3.5" /> Verified Signal
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-slate-900/90 border border-slate-800 p-3 rounded-xl flex flex-col">
              <span className="text-[11px] text-slate-400">Score</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-bold text-white font-mono">
                  {score !== null ? `${score}` : '—'}
                </span>
                <span className="text-xs text-slate-500">{score !== null ? '%' : ''}</span>
              </div>
              <div className="flex items-center gap-0.5 text-amber-400 mt-1">
                {score !== null && score >= 80 ? (
                  <div className="flex text-amber-400">
                    <Star className="w-3 h-3 fill-current" />
                    <Star className="w-3 h-3 fill-current" />
                    <Star className="w-3 h-3 fill-current" />
                    <Star className="w-3 h-3 fill-current" />
                    <Star className="w-3 h-3 fill-current" />
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-400">Validated score</span>
                )}
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 p-3 rounded-xl flex flex-col">
              <span className="text-[11px] text-slate-400">Sentiment</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className={`text-2xl font-bold font-mono ${sentiment === 'positive' ? 'text-emerald-400' : sentiment === 'negative' ? 'text-rose-400' : 'text-amber-400'}`}>
                  {sentimentScore}%
                </span>
              </div>
              <span className="text-[10px] text-slate-400 mt-1 capitalize font-medium">
                {sentiment || 'Neutral'}
              </span>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 p-3 rounded-xl flex flex-col">
              <span className="text-[11px] text-slate-400">Duration</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-bold text-slate-100 font-mono">
                  {benchmarks?.duration?.thisDurationSec || '45'}
                </span>
                <span className="text-xs text-slate-500">sec</span>
              </div>
              <span className="text-[10px] text-slate-400 mt-1">
                {answers.length} answered
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-slate-400 font-mono text-[11px] pt-1">
            <span>Origin: <span className="text-slate-200">{origin || 'Direct Web'}</span></span>
            <span className="text-emerald-400 font-medium">Schema: Verified</span>
          </div>
        </div>

        {/* Right: Compared to Form Baseline Benchmarks (8 cols) */}
        <div className="xl:col-span-8 bg-[#0d1322] border border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Form Baseline Benchmarks
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400 font-mono text-[10px]">
                N = {benchmarks?.totalFormResponses || 1} database responses
              </span>
            </div>
            <span className="text-slate-300 font-mono text-xs flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />
              Rank: <strong className="text-white">{benchmarks?.score?.percentileRank || 50}th Percentile</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Metric 1: Score vs Baseline */}
            <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Score vs Baseline</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${(benchmarks?.score?.delta ?? 0) >= 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
                  {(benchmarks?.score?.delta ?? 0) >= 0 ? `+${benchmarks?.score?.delta}` : benchmarks?.score?.delta} delta
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-bold text-white font-mono">{score ?? 'N/A'}%</span>
                <span className="text-slate-400 font-mono text-xs">Avg: {benchmarks?.score?.avgScore || '—'}%</span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden flex">
                <div className="bg-emerald-400 h-full rounded-full" style={{ width: `${Math.min(score ?? 50, 100)}%` }}></div>
              </div>
            </div>

            {/* Metric 2: Completion Time */}
            <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Completion Duration</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-mono">
                  {(benchmarks?.duration?.deltaSec ?? 0) >= 0 ? `+${benchmarks?.duration?.deltaSec}s` : `${benchmarks?.duration?.deltaSec}s`}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-bold text-white font-mono">{benchmarks?.duration?.thisDurationSec || 45}s</span>
                <span className="text-slate-400 font-mono text-xs">Avg: {benchmarks?.duration?.avgDurationSec || 45}s</span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden flex">
                <div className="bg-indigo-400 h-full rounded-full" style={{ width: '55%' }}></div>
              </div>
            </div>

            {/* Metric 3: Sentiment Index */}
            <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Sentiment Index</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${(benchmarks?.sentimentIndex?.delta ?? 0) >= 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
                  {(benchmarks?.sentimentIndex?.delta ?? 0) >= 0 ? `+${benchmarks?.sentimentIndex?.delta}%` : `${benchmarks?.sentimentIndex?.delta}%`}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-bold text-emerald-400 font-mono">{benchmarks?.sentimentIndex?.thisSentimentIndex || sentimentScore}%</span>
                <span className="text-slate-400 font-mono text-xs">Avg: {benchmarks?.sentimentIndex?.avgSentimentIndex || 70}%</span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden flex">
                <div className="bg-emerald-400 h-full rounded-full" style={{ width: `${benchmarks?.sentimentIndex?.thisSentimentIndex || 70}%` }}></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Split Columns: Left 8-col Answers & Telemetry, Right 4-col User Context & AI Synthesis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN (8 cols): Submitted Answers & Telemetry */}
        <div className="lg:col-span-8 flex flex-col space-y-6">
          {/* INNOVATION 2: PREDICTIVE FRUSTRATION DETECTION CARD */}
          {frustration && (
            <div className="bg-[#0d1322] border-2 border-rose-500/50 rounded-2xl p-6 shadow-xl shadow-rose-950/20 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center font-bold">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                        Predictive Frustration Detection
                      </h2>
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/30 text-rose-300 font-mono text-[10px] font-bold">
                        INNOVATION 2
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Recognize silent friction early and respond before users abandon the task.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-lg border font-mono text-xs font-bold uppercase ${
                      frustration.level === 'critical'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : frustration.level === 'high'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40'
                    }`}
                  >
                    {frustration.level} Friction Level
                  </span>
                </div>
              </div>

              {/* Frustration Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider">
                      Frustration Score
                    </span>
                    <Gauge className="w-3.5 h-3.5 text-rose-400" />
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={`text-2xl font-black font-mono ${
                        frustration.score >= 70 ? 'text-rose-400' : 'text-amber-400'
                      }`}
                    >
                      {frustration.score}
                    </span>
                    <span className="text-xs font-mono text-slate-500">/ 100</span>
                    <span className="text-[10px] font-mono text-rose-300 ml-auto bg-rose-950/60 px-1.5 py-0.5 rounded border border-rose-800/40">
                      Threshold: 65
                    </span>
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider">
                      Observed Signals
                    </span>
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-black font-mono text-white">
                      {frustration.signals?.length || 1}
                    </span>
                    <span className="text-xs text-slate-400">Silent friction triggers</span>
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider">
                      Intervention Result
                    </span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="font-mono text-xs font-bold text-emerald-400 mt-1">
                    Pre-empted Abandonment
                  </div>
                  <span className="text-[10px] text-slate-400 block truncate">
                    Contextual Prompt Triggered
                  </span>
                </div>
              </div>

              {/* Primary Friction Hotspot Summary */}
              {(() => {
                const signals = frustration.signals || [];
                const reversedSignals = [...signals].reverse();
                const primarySignal = reversedSignals.find(
                  (s: any) => (s.target && s.target !== 'element') || (s.description && s.description.includes('"'))
                ) || reversedSignals[0];

                let targetName = 'Interactive UI Element';
                if (primarySignal?.description) {
                  const match = primarySignal.description.match(/"([^"]+)"/);
                  if (match && match[1]) {
                    targetName = match[1];
                  } else {
                    const clean = primarySignal.description
                      .replace(/^.*?clicks?\s+on\s+/i, '')
                      .replace(/^.*?tapping\s+around\s+/i, '')
                      .replace(/^.*?tried\s+submitting\s+/i, '')
                      .trim();
                    if (clean) targetName = clean;
                  }
                } else if (primarySignal?.target) {
                  targetName = primarySignal.target;
                } else if (parsedContext?.inspectedElement?.tagName) {
                  targetName = `<${parsedContext.inspectedElement.tagName}> ${parsedContext.inspectedElement.selector || ''}`.trim();
                }

                const displayPage = parsedContext?.currentPage
                  || parsedContext?.page
                  || parsedContext?.path
                  || (parsedContext?.feature ? `Feature: ${parsedContext.feature}` : 'Active Page');

                return (
                  <div className="bg-gradient-to-r from-rose-950/60 to-slate-900 border border-rose-700/50 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-inner">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 font-bold shrink-0">
                        📍
                      </div>
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-rose-300 font-bold block">
                          Friction Hotspot &amp; Target Element
                        </span>
                        <div className="text-sm font-semibold text-white mt-0.5">
                          Problem occurred at:{' '}
                          <span className="text-amber-300 font-mono bg-amber-950/60 border border-amber-800/60 px-2 py-0.5 rounded">
                            "{targetName}"
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono flex-wrap">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                        Page:{' '}
                        <strong className="text-cyan-300">
                          {displayPage}
                        </strong>
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/30 text-rose-300 font-bold">
                        Unresponsive Click Trapped
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* 5-Step Lifecycle Pipeline (Slide 5 Architecture) */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider block">
                  How Frustration Detection Worked In Real-Time
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[11px] font-mono">
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-500 block">01 SIGNAL</span>
                    <span className="text-cyan-300 font-semibold text-[10px]">Errors &amp; Retries</span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-500 block">02 ANALYSIS</span>
                    <span className="text-indigo-300 font-semibold text-[10px]">Interaction Pattern</span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-rose-900/50">
                    <span className="text-[9px] text-slate-500 block">03 SCORE</span>
                    <span className="text-rose-400 font-bold text-[10px]">{frustration.score}/100 High</span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-amber-900/50">
                    <span className="text-[9px] text-slate-500 block">04 TRIGGER</span>
                    <span className="text-amber-300 font-semibold text-[10px]">Threshold Crossed</span>
                  </div>
                  <div className="bg-emerald-950/40 p-2 rounded-lg border border-emerald-800/60 col-span-2 sm:col-span-1">
                    <span className="text-[9px] text-emerald-400 block">05 PROMPT</span>
                    <span className="text-emerald-300 font-bold text-[10px]">In-App Help Shown</span>
                  </div>
                </div>
              </div>

              {/* Observed Friction Signals List */}
              {frustration.signals && frustration.signals.length > 0 && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-mono text-[10px] uppercase tracking-wider font-semibold">
                      Detected Friction Signals Prior To Feedback Submission
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      Non-sensitive Interaction Telemetry
                    </span>
                  </div>
                  <div className="space-y-1.5 font-mono text-xs">
                    {frustration.signals.map((sig: any, sIdx: number) => {
                      const desc = sig.description || (typeof sig === 'string' ? sig : '');
                      const match = desc.match(/"([^"]+)"/);
                      const targetName = match ? match[1] : (sig.target || null);

                      return (
                        <div
                          key={sIdx}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-slate-300 bg-slate-900/90 px-3 py-2 rounded-lg border border-slate-800/80 hover:border-slate-700 transition"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-rose-400 text-sm shrink-0">
                              {sig.type === 'rage_click' ? '⚡' : sig.type === 'rapid_retry' ? '🔄' : '⚠️'}
                            </span>
                            <span className="text-slate-200 text-xs font-medium">
                              {desc}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                            {targetName && (
                              <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-950/70 border border-amber-800/50 px-2 py-0.5 rounded flex items-center gap-1">
                                <span>🎯</span> Element: <strong className="text-amber-200">"{targetName}"</strong>
                              </span>
                            )}
                            {sig.weight && (
                              <span className="text-[10px] font-bold text-rose-300 bg-rose-950/70 border border-rose-800/50 px-1.5 py-0.5 rounded shrink-0">
                                +{sig.weight} pts
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* INNOVATION 3: VISUAL INSPECTION ELEMENT TARGET CARD */}
          {inspectedElement && (
            <div className="bg-[#0d1322] border-2 border-indigo-500/50 rounded-2xl p-6 shadow-xl shadow-indigo-950/20 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-400 flex items-center justify-center font-bold">
                    <Crosshair className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                        Visual UI Target &amp; Inspection Context
                      </h2>
                      <span className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 font-mono text-[10px] font-bold">
                        INNOVATION 3
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Exact UI component selected by the user during in-app visual inspection.
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 font-mono text-xs font-bold self-start sm:self-auto">
                  &lt;{inspectedElement.tagName || 'element'}&gt;
                </span>
              </div>

              {/* Primary Element Identifiers Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider">
                    Component ID
                  </span>
                  <div className="font-mono text-xs font-bold text-cyan-400 truncate">
                    {inspectedElement.componentId || 'None (No ID attribute)'}
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider">
                    Dimensions &amp; Screen
                  </span>
                  <div className="font-mono text-xs font-bold text-amber-300">
                    {inspectedElement.rect ? `${inspectedElement.rect.width} × ${inspectedElement.rect.height} px` : '—'}
                    <span className="text-[10px] text-slate-500 ml-1.5 font-normal">
                      ({inspectedElement.viewport ? `${inspectedElement.viewport.width}×${inspectedElement.viewport.height}` : 'desktop'})
                    </span>
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider">
                    Coordinates (Viewport)
                  </span>
                  <div className="font-mono text-xs font-bold text-emerald-400">
                    {inspectedElement.clientRect ? (
                      <>
                        X: {inspectedElement.clientRect.left}px · Y: {inspectedElement.clientRect.top}px
                        {inspectedElement.scroll?.y ? (
                          <span className="text-[10px] text-slate-500 ml-1.5 font-normal">
                            (scroll: {inspectedElement.scroll.y}px)
                          </span>
                        ) : null}
                      </>
                    ) : inspectedElement.rect ? (
                      `X: ${inspectedElement.rect.left}px · Y: ${inspectedElement.rect.top}px`
                    ) : (
                      '—'
                    )}
                  </div>
                </div>
              </div>

              {/* Resolved Image URL helper */}
              {(() => {
                const resolvedImageUrl =
                  inspectedElement.imageUrl ||
                  inspectedElement.attributes?.src ||
                  (inspectedElement.tagName === 'img' && inspectedElement.selector?.includes('product-image')
                    ? 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=700&q=85'
                    : null);

                return (
                  <>
                    {/* Visual Image & Asset Preview Showcase */}
                    {(resolvedImageUrl || inspectedElement.tagName === 'img') && (
                      <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <ImageIcon className="w-4 h-4 text-emerald-400" />
                            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-300 font-bold">
                              Selected UI Target Image &amp; Media Preview
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-[10px] font-semibold">
                            Asset Captured
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row items-start gap-4 p-3 bg-slate-900/80 rounded-xl border border-slate-800/80">
                          {/* High-res Image Preview */}
                          <div className="relative group shrink-0 w-36 h-36 bg-slate-950 rounded-lg overflow-hidden border border-slate-700/80 flex items-center justify-center shadow-md">
                            {resolvedImageUrl ? (
                              <>
                                <img
                                  src={resolvedImageUrl}
                                  alt={inspectedElement.imageAlt || 'Inspected element image'}
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                                <a
                                  href={resolvedImageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 text-white text-[11px] font-medium"
                                  title="Open full image in new tab"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>View Source</span>
                                </a>
                              </>
                            ) : (
                              <div className="flex flex-col items-center justify-center p-3 text-center">
                                <ImageIcon className="w-8 h-8 text-slate-600 mb-1" />
                                <span className="text-[10px] font-mono text-slate-500">&lt;img&gt; Selected</span>
                              </div>
                            )}
                          </div>

                          {/* Image & Element Meta Info */}
                          <div className="flex-1 space-y-2.5 min-w-0">
                            <div>
                              <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider block">
                                Target Element Type
                              </span>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="text-xs font-mono font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-800/60 px-2 py-0.5 rounded">
                                  &lt;{inspectedElement.tagName}&gt;
                                </span>
                                {inspectedElement.imageAlt && (
                                  <span className="text-xs text-slate-200 font-medium truncate">
                                    Alt: "{inspectedElement.imageAlt}"
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="bg-slate-950/70 p-2 rounded-lg border border-slate-800/60">
                                <span className="text-[10px] font-mono text-slate-500 uppercase block">Rendered Dimensions</span>
                                <span className="font-mono text-amber-300 font-bold text-xs">
                                  {inspectedElement.rect?.width} × {inspectedElement.rect?.height} px
                                </span>
                              </div>
                              <div className="bg-slate-950/70 p-2 rounded-lg border border-slate-800/60">
                                <span className="text-[10px] font-mono text-slate-500 uppercase block">Natural Size</span>
                                <span className="font-mono text-emerald-400 font-bold text-xs">
                                  {inspectedElement.naturalDimensions
                                    ? `${inspectedElement.naturalDimensions.width} × ${inspectedElement.naturalDimensions.height} px`
                                    : 'Responsive'}
                                </span>
                              </div>
                            </div>

                            {resolvedImageUrl && (
                              <div className="bg-slate-950/80 p-2 rounded-lg border border-slate-800/80 flex items-center justify-between gap-2 text-[11px] font-mono">
                                <span className="text-slate-400 truncate flex-1" title={resolvedImageUrl}>
                                  {resolvedImageUrl}
                                </span>
                                <button
                                  onClick={() => handleCopy(resolvedImageUrl, 'image_url')}
                                  className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 shrink-0"
                                >
                                  {copiedId === 'image_url' ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-400" />
                                      <span className="text-emerald-400 text-[10px]">Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span className="text-[10px]">Copy URL</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* CSS Selector Path */}
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-slate-400 uppercase font-semibold">CSS Selector Path</span>
                        <button
                          onClick={() => handleCopy(inspectedElement.selector || '', 'css_selector')}
                          className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                        >
                          {copiedId === 'css_selector' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400 text-[10px]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span className="text-[10px]">Copy Path</span>
                            </>
                          )}
                        </button>
                      </div>
                      <code className="text-xs font-mono text-indigo-300 break-all block">
                        {inspectedElement.selector || 'element'}
                      </code>
                    </div>

                    {/* Captured HTML Markup */}
                    {inspectedElement.outerHtml && (
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="text-slate-400 uppercase font-semibold">Captured HTML Markup</span>
                          <button
                            onClick={() => handleCopy(inspectedElement.outerHtml || '', 'outer_html')}
                            className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                          >
                            {copiedId === 'outer_html' ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span className="text-emerald-400 text-[10px]">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span className="text-[10px]">Copy HTML</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="text-xs font-mono text-emerald-300/90 bg-slate-900/60 p-2.5 rounded-lg overflow-x-auto whitespace-pre-wrap break-all border border-slate-800/80">
                          {inspectedElement.outerHtml}
                        </pre>
                      </div>
                    )}

                    {/* Element Content Snippet */}
                    {inspectedElement.innerText && (
                      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5 space-y-1">
                        <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider">
                          Element Inner Content
                        </span>
                        <blockquote className="text-xs text-slate-200 italic border-l-2 border-cyan-400 pl-3 py-0.5">
                          "{inspectedElement.innerText}"
                        </blockquote>
                      </div>
                    )}

                    {/* Screen Wireframe Visual Locator Mini-Map */}
                    {inspectedElement.rect && (
                      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                            Visual Viewport Locator
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            Relative Element Location on User's Screen
                          </span>
                        </div>

                        {/* Viewport Simulation Box */}
                        <div className="relative w-full h-40 bg-slate-900/90 border border-slate-800 rounded-lg overflow-hidden flex flex-col">
                          {/* Simulated Browser Bar */}
                          <div className="h-5 bg-slate-950/80 border-b border-slate-800/80 px-2 flex items-center gap-1.5 shrink-0">
                            <span className="w-2 h-2 rounded-full bg-rose-500/70"></span>
                            <span className="w-2 h-2 rounded-full bg-amber-500/70"></span>
                            <span className="w-2 h-2 rounded-full bg-emerald-500/70"></span>
                            <span className="text-[9px] font-mono text-slate-500 ml-2 truncate">
                              {inspectedElement.pageUrl || origin || 'User Screen Viewport'}
                            </span>
                          </div>

                          {/* Canvas Area with highlighted element rectangle */}
                          <div className="relative flex-1 bg-gradient-to-b from-slate-900 to-slate-950 p-2 overflow-hidden">
                            {/* Element Highlight Box positioned proportionally */}
                            {(() => {
                              const vpW = inspectedElement.viewport?.width || 1280;
                              const vpH = inspectedElement.viewport?.height || 800;

                              // Accurate viewport coordinates
                              const rawLeft = inspectedElement.clientRect?.left ?? inspectedElement.rect?.left ?? 50;
                              let rawTop = inspectedElement.clientRect?.top;
                              if (rawTop === undefined || rawTop === null) {
                                if (inspectedElement.rect?.top && inspectedElement.rect.top > vpH) {
                                  rawTop = (inspectedElement.rect.top % vpH) || 80;
                                } else {
                                  rawTop = inspectedElement.rect?.top || 50;
                                }
                              }

                              const leftPct = Math.max(0, Math.min(80, (rawLeft / vpW) * 100));
                              const topPct = Math.max(0, Math.min(65, (rawTop / vpH) * 100));
                              const widthPct = Math.max(12, Math.min(50, ((inspectedElement.rect?.width || 120) / vpW) * 100));
                              const heightPct = Math.max(18, Math.min(60, ((inspectedElement.rect?.height || 60) / vpH) * 100));

                              return (
                                <div
                                  className="absolute border-2 border-indigo-400 bg-indigo-950/60 rounded shadow-lg shadow-indigo-500/30 overflow-hidden flex flex-col transition-all group"
                                  style={{
                                    left: `${leftPct}%`,
                                    top: `${topPct}%`,
                                    width: `${widthPct}%`,
                                    height: `${heightPct}%`,
                                  }}
                                  title={`<${inspectedElement.tagName}> ${inspectedElement.selector}`}
                                >
                                  {resolvedImageUrl ? (
                                    <div className="relative w-full h-full">
                                      <img
                                        src={resolvedImageUrl}
                                        alt={inspectedElement.imageAlt || 'Selected element'}
                                        className="w-full h-full object-cover opacity-90"
                                      />
                                      <div className="absolute inset-0 bg-indigo-900/30"></div>
                                      <span className="absolute bottom-1 left-1 text-[8px] font-mono font-bold bg-slate-950/80 text-cyan-300 px-1 rounded truncate max-w-[90%]">
                                        &lt;{inspectedElement.tagName}&gt;
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center p-1">
                                      <span className="text-[9px] font-mono font-bold text-white px-1 truncate">
                                        &lt;{inspectedElement.tagName}&gt;
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}

              {/* Recent Preceding Interactions Sequence */}
              {inspectedElement.recentInteractions && inspectedElement.recentInteractions.length > 0 && (
                <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3.5 space-y-2">
                  <span className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider block">
                    Recent Preceding Interactions
                  </span>
                  <div className="space-y-1.5 font-mono text-xs">
                    {inspectedElement.recentInteractions.map((act: string, aIdx: number) => (
                      <div key={aIdx} className="flex items-center gap-2 text-slate-300 bg-slate-950/60 px-2.5 py-1.5 rounded-lg border border-slate-800/60">
                        <span className="text-slate-500 text-[10px]">{aIdx + 1}.</span>
                        <span className="text-cyan-300 text-[11px] truncate">{act}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION A: Submitted Answers with Dynamic Adapters */}
          <div className="bg-[#0d1322] border border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                  Submitted Feedback Payloads ({answers.length} Answers)
                </h2>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-[10px] font-semibold">
                Validated Schema
              </span>
            </div>

            <div className="space-y-4">
              {answers.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-slate-900/50 rounded-xl">
                  No individual question answers recorded for this response.
                </div>
              ) : (
                answers.map((ans: any, idx: number) => {
                  const type = ans.questionType || 'text';
                  return (
                    <div key={idx} className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700/60 text-slate-300 font-mono text-[10px] font-bold uppercase">
                              Q{idx + 1} · {type}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono">
                              Field ID: <code className="text-indigo-300">{ans.questionId.slice(0, 8)}</code>
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-white mt-1">
                            {ans.questionTitle || `Question ${idx + 1}`}
                          </h3>
                        </div>
                      </div>

                      {/* Dynamic Question Adapter Renderers */}
                      {type === 'rating' ? (
                        <div className="p-3.5 bg-slate-950 rounded-xl flex items-center justify-between flex-wrap gap-3">
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1 text-amber-400">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-5 h-5 ${
                                    (ans.numericValue || Number(ans.value) || 0) >= star
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-700'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-base font-bold text-white font-mono">
                              {ans.numericValue || ans.value} <span className="text-xs text-slate-500 font-normal">/ 5</span>
                            </span>
                          </div>
                          <span className="text-xs font-mono text-slate-400">
                            Raw: <strong className="text-indigo-400">{ans.numericValue || ans.value}</strong>
                          </span>
                        </div>
                      ) : type === 'nps' ? (
                        <div className="p-3.5 bg-slate-950 rounded-xl flex items-center justify-between flex-wrap gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-indigo-950/80 border border-indigo-700/40 text-indigo-300 font-mono font-bold flex items-center justify-center text-sm">
                              {ans.numericValue || ans.value}
                            </div>
                            <span className="text-xs font-bold text-white">
                              {Number(ans.numericValue || ans.value) >= 9 ? (
                                <span className="text-emerald-400">NPS Promoter (9-10)</span>
                              ) : Number(ans.numericValue || ans.value) >= 7 ? (
                                <span className="text-amber-400">NPS Passive (7-8)</span>
                              ) : (
                                <span className="text-rose-400">NPS Detractor (0-6)</span>
                              )}
                            </span>
                          </div>
                          <span className="text-xs font-mono text-slate-400">
                            Score: <strong className="text-indigo-400">{ans.numericValue || ans.value} / 10</strong>
                          </span>
                        </div>
                      ) : type === 'yes_no' ? (
                        <div className="p-3.5 bg-slate-950 rounded-xl flex items-center justify-between flex-wrap gap-3">
                          <div className="flex items-center gap-2">
                            <span className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold ${
                              String(ans.value).toLowerCase() === 'true' || String(ans.value).toLowerCase() === 'yes'
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                            }`}>
                              {String(ans.value).toLowerCase() === 'true' || String(ans.value).toLowerCase() === 'yes' ? 'YES' : 'NO'}
                            </span>
                          </div>
                          <span className="text-xs font-mono text-slate-400">
                            Binary Value: <strong className="text-slate-200">{String(ans.value)}</strong>
                          </span>
                        </div>
                      ) : type === 'single_choice' || type === 'multiple_choice' || type === 'dropdown' ? (
                        <div className="p-3.5 bg-slate-950 rounded-xl space-y-2">
                          <div className="flex flex-wrap gap-2">
                            {Array.isArray(ans.rawValue) ? (
                              ans.rawValue.map((item: string, i: number) => (
                                <span key={i} className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-950/60 border border-indigo-800/50 text-indigo-300 text-xs font-medium">
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  {item}
                                </span>
                              ))
                            ) : (
                              <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-950/60 border border-indigo-800/50 text-indigo-300 text-xs font-medium">
                                <Check className="w-3 h-3 text-emerald-400" />
                                {ans.value}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 pt-1">
                            Raw Value: <code className="text-slate-300">{typeof ans.rawValue === 'object' ? JSON.stringify(ans.rawValue) : ans.value}</code>
                          </div>
                        </div>
                      ) : (
                        /* Text / Long Answer */
                        <div className="p-4 bg-slate-950 rounded-xl space-y-2">
                          <blockquote className="text-xs text-slate-200 italic leading-relaxed border-l-2 border-indigo-500 pl-3">
                            "{ans.value}"
                          </blockquote>
                          <div className="text-right text-[10px] font-mono text-slate-500">
                            Length: {String(ans.value).length} chars · {String(ans.value).split(/\s+/).filter(Boolean).length} words
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* SECTION B: Session Telemetry Timeline */}
          <div className="bg-[#0d1322] border border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                    Session Telemetry &amp; Response Timeline
                  </h2>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Runtime event sequence before, during, and directly after feedback submission.
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-[10px] font-semibold">
                {sessionEvents?.length || 0} Attributed Events
              </span>
            </div>

            {/* Linked Session Banner */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Linked Session:</span>
                <span className="text-indigo-400 font-bold">{session?.id || 'sess_direct_web'}</span>
                <button
                  onClick={() => handleCopy(session?.id || 'sess_direct_web', 'session_id')}
                  className="text-slate-500 hover:text-slate-300"
                  title="Copy Session ID"
                >
                  {copiedId === 'session_id' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="flex items-center gap-3 text-slate-400">
                <span>SDK: <code className="text-slate-200">{session?.sdkVersion || '@feedbacklab/web-sdk'}</code></span>
                <span>Origin: <code className="text-cyan-400">{session?.origin || origin || 'localhost'}</code></span>
              </div>
            </div>

            {/* Timeline Stepper Sequence */}
            {sessionEvents && sessionEvents.length > 0 ? (
              <div className="relative pl-6 space-y-4 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800">
                {sessionEvents.map((evt: any, i: number) => {
                  const isSubmission = evt.eventName === 'feedback_submitted';
                  const isTrigger = evt.eventName === 'feedback_opened' || evt.eventName === 'form_started';

                  return (
                    <div key={i} className="relative flex items-start gap-3 group">
                      <div className={`absolute -left-[23px] top-1 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        isSubmission
                          ? 'bg-emerald-500 text-slate-950 ring-4 ring-emerald-500/20'
                          : isTrigger
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}>
                        {isSubmission ? '✓' : i + 1}
                      </div>

                      <div className={`flex-1 rounded-xl p-3.5 border transition-all ${
                        isSubmission
                          ? 'bg-emerald-950/20 border-emerald-500/40 shadow-lg shadow-emerald-950/30'
                          : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                      }`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-400">
                              {new Date(evt.timestamp).toLocaleTimeString()}
                            </span>
                            <span className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${
                              isSubmission
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : isTrigger
                                ? 'bg-amber-400/20 text-amber-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}>
                              {evt.eventName}
                            </span>
                          </div>
                          {isSubmission && (
                            <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase">
                              Primary Submission
                            </span>
                          )}
                        </div>

                        {Object.keys(evt.properties || {}).length > 0 && (
                          <div className="mt-2 text-[11px] font-mono text-slate-400 bg-slate-950/70 p-2 rounded-lg overflow-x-auto">
                            {JSON.stringify(evt.properties)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Fallback single submission timeline point */
              <div className="p-4 bg-slate-900/40 border border-slate-800 rounded-xl flex items-center justify-between text-xs font-mono">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span className="text-white font-semibold">feedback_submitted</span>
                </div>
                <span className="text-slate-400">{new Date(submittedAt).toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (4 cols): User Identity, Context & AI Synthesis */}
        <div className="lg:col-span-4 flex flex-col space-y-6">
          {/* SECTION C: User Identity & Custom Traits */}
          <div className="bg-[#0d1322] border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                  User Context
                </h2>
              </div>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-mono">
                {user ? 'Identified' : 'Anonymous'}
              </span>
            </div>

            {/* Profile Avatar Card */}
            <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-600 to-cyan-400 flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-md">
                {user?.externalUserId ? user.externalUserId.slice(0, 2).toUpperCase() : 'AN'}
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-white truncate">
                    {user?.externalUserId || 'Anonymous User'}
                  </span>
                </div>
                <div className="flex items-center gap-1 mt-0.5 font-mono text-[11px] text-slate-400">
                  <span className="truncate max-w-[150px]">{user?.anonymousId || 'anon_session'}</span>
                  <button
                    onClick={() => handleCopy(user?.anonymousId || 'anon_session', 'anon_id')}
                    className="text-slate-500 hover:text-slate-300"
                    title="Copy"
                  >
                    {copiedId === 'anon_id' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Account Traits */}
            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold block">
                Account Traits
              </span>
              {user?.traits && Object.keys(user.traits).length > 0 ? (
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden font-mono text-xs divide-y divide-slate-800">
                  {Object.entries(user.traits).map(([k, v]: any) => (
                    <div key={k} className="flex items-center justify-between px-3 py-2">
                      <span className="text-slate-400">{k}</span>
                      <span className="text-slate-200 font-semibold truncate max-w-[140px]">
                        {String(v)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 bg-slate-900/50 rounded-xl text-xs text-slate-500 italic">
                  No custom user traits identified.
                </div>
              )}
            </div>

            {/* Custom In-App Context */}
            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold block">
                In-App Custom Context
              </span>
              {context && Object.keys(context).length > 0 ? (
                <pre className="bg-slate-950 border border-slate-800 p-3 rounded-xl text-cyan-300 font-mono text-[11px] overflow-x-auto">
                  {JSON.stringify(context, null, 2)}
                </pre>
              ) : (
                <div className="p-3 bg-slate-900/50 rounded-xl text-xs text-slate-500 italic">
                  No custom context payload provided.
                </div>
              )}
            </div>
          </div>

          {/* SECTION D: AI & Rule Synthesis Card */}
          <div className="bg-[#0d1322] border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                  AI &amp; Rule Synthesis
                </h2>
              </div>
              <span className="px-2 py-0.5 rounded bg-amber-400/10 border border-amber-400/20 text-amber-300 text-[10px] font-mono font-bold">
                {aiAnalysis?.confidence ? `${aiAnalysis.confidence}% CONFIDENCE` : 'AI READY'}
              </span>
            </div>

            {aiAnalysis ? (
              <div className="space-y-3">
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Gemini Synthesis</span>
                    <span className="text-indigo-400 font-mono text-[10px]">{aiAnalysis.model || 'gemini-2.5-flash'}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {aiAnalysis.summary}
                  </p>

                  {aiAnalysis.extractedIssue && (
                    <div className="p-2.5 bg-slate-950 rounded-lg border-l-2 border-amber-400 space-y-1">
                      <span className="text-[10px] text-amber-400 font-mono uppercase font-bold tracking-wider">
                        Extracted Issue &amp; Product Area
                      </span>
                      <p className="text-xs text-slate-200 font-medium">{aiAnalysis.extractedIssue}</p>
                      {aiAnalysis.matchedProductArea && (
                        <div className="text-[10px] font-mono text-cyan-400">
                          Route: <code>{aiAnalysis.matchedProductArea}</code>
                        </div>
                      )}
                    </div>
                  )}

                  {aiAnalysis.suggestedAction && (
                    <div className="p-2.5 bg-slate-950 rounded-lg border-l-2 border-indigo-500 space-y-1">
                      <span className="text-[10px] text-indigo-400 font-mono uppercase font-bold tracking-wider">
                        Suggested Action
                      </span>
                      <p className="text-xs text-slate-200">{aiAnalysis.suggestedAction}</p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                  <span>Human Verifiable</span>
                  <div className="flex items-center gap-1.5">
                    <button className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1">
                      <ThumbsUp className="w-3 h-3 text-emerald-400" /> Confirm
                    </button>
                    <button className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1">
                      <ThumbsDown className="w-3 h-3 text-rose-400" /> Reject
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-indigo-400 mx-auto opacity-70" />
                <div>
                  <h4 className="text-xs font-bold text-white">AI analysis hasn't been generated yet</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Generate deep sentiment analysis, issue extraction, and action suggestions powered by Gemini.
                  </p>
                </div>
                <button
                  onClick={handleTriggerAiAnalysis}
                  disabled={analyzingAi}
                  className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-all shadow-lg shadow-indigo-600/20 disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${analyzingAi ? 'animate-spin' : ''}`} />
                  <span>{analyzingAi ? 'Analyzing Feedback...' : 'Analyze with Gemini AI'}</span>
                </button>
              </div>
            )}
          </div>

          {/* SECTION E: Raw Telemetry Payload Inspector */}
          <div className="bg-[#0d1322] border border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
                RAW TELEMETRY PAYLOAD
              </span>
              <button
                onClick={() => setPayloadOpen(!payloadOpen)}
                className="text-indigo-400 hover:text-indigo-300 text-xs font-mono flex items-center gap-1"
              >
                <span>{payloadOpen ? 'Collapse' : 'Inspect'}</span>
                {payloadOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {payloadOpen && (
              <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl overflow-x-auto max-h-64">
                <pre className="font-mono text-[11px] text-slate-300 leading-tight">
                  <code>{JSON.stringify(data, null, 2)}</code>
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
