import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  MessageSquare,
  Search,
  Filter,
  User,
  RefreshCw,
  Eye,
  CheckCircle2,
  AlertCircle,
  Tag,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { ResponseIntelligence } from './ResponseIntelligence';

export const Responses: React.FC = () => {
  const { currentProject, currentEnvironment, selectedResponseId, setSelectedResponseId, setSelectedFormId } = useApp();
  const [responses, setResponses] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterSource, setFilterSource] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterFollowUp, setFilterFollowUp] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const fetchResponses = async (isBackground = false) => {
    if (!currentProject || !currentEnvironment) return;
    try {
      if (!isBackground) setLoading(true);
      const params: any = { environmentId: currentEnvironment.id };
      if (filterSource !== 'all') params.source = filterSource;
      if (filterStatus !== 'all') params.reviewStatus = filterStatus;
      if (filterFollowUp !== 'all') params.followUpStatus = filterFollowUp;
      const data = await api.getResponses(currentProject.id, params);
      setResponses(data);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Failed to load responses:', err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    fetchResponses(false);
  }, [currentProject?.id, currentEnvironment?.id, filterSource, filterStatus, filterFollowUp]);

  // 5-second near-real-time polling
  useEffect(() => {
    const pollInterval = setInterval(() => {
      fetchResponses(true);
    }, 5000);

    return () => clearInterval(pollInterval);
  }, [currentProject?.id, currentEnvironment?.id, filterSource, filterStatus, filterFollowUp]);

  // If a response is selected, render the full Response Intelligence deep-dive page
  if (selectedResponseId) {
    return (
      <ResponseIntelligence
        responseId={selectedResponseId}
        onBack={() => setSelectedResponseId(null)}
        onNavigateToFormAnalytics={(fId) => {
          setSelectedResponseId(null);
          setSelectedFormId(fId);
        }}
      />
    );
  }

  const filteredResponses = responses.filter((r) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      r.formName?.toLowerCase().includes(query) ||
      r.user?.toLowerCase().includes(query) ||
      r.id?.toLowerCase().includes(query) ||
      r.answers?.some((a: any) => String(a.value || a.questionTitle).toLowerCase().includes(query))
    );
  });

  return (
    <div className="space-y-6 animate-fadeIn text-slate-100">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-extrabold text-white tracking-tight">Feedback Responses</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-indigo-300 font-mono text-xs font-bold border border-slate-700">
              {responses.length} total
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Browse, triage, and inspect real submitted customer feedback across SDK widgets and public form links.
          </p>
        </div>

        {/* Filter controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search responses..."
              className="bg-slate-900 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 w-44 font-medium"
            />
          </div>

          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-medium"
          >
            <option value="all">All Sources</option>
            <option value="sdk">In-App SDK</option>
            <option value="public_link">Public Link</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="unreviewed">Unreviewed</option>
            <option value="triaged">Triaged</option>
            <option value="flagged">Flagged</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={filterFollowUp}
            onChange={(e) => setFilterFollowUp(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-medium"
          >
            <option value="all">All Follow-Up States</option>
            <option value="triggered">AI Follow-Up Triggered</option>
            <option value="completed">Follow-Up Completed</option>
            <option value="awaiting_follow_up">Awaiting Reply</option>
            <option value="skipped">Follow-Up Skipped</option>
          </select>

          <button
            onClick={() => fetchResponses(false)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
            title="Refresh now"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Response Table */}
      {loading && responses.length === 0 ? (
        <div className="flex items-center justify-center h-64 text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mr-2 text-indigo-400" />
          <span className="text-xs">Loading responses from database...</span>
        </div>
      ) : filteredResponses.length === 0 ? (
        <div className="bg-[#0d1322] border border-slate-800 rounded-2xl p-12 text-center max-w-md mx-auto space-y-3 shadow-md">
          <MessageSquare className="w-10 h-10 text-slate-600 mx-auto" />
          <h3 className="text-base font-bold text-white">No responses yet</h3>
          <p className="text-xs text-slate-400">
            Responses submitted via `@feedbacklab/web-sdk` or public share URLs will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="bg-[#0d1322] border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800 font-mono text-[11px]">
                <tr>
                  <th className="px-5 py-3.5">Form</th>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Answers Preview</th>
                  <th className="px-5 py-3.5">Score / Sentiment</th>
                  <th className="px-5 py-3.5">AI Follow-Up</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Source</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-medium">
                {filteredResponses.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedResponseId(r.id)}
                    className="hover:bg-slate-800/40 transition-colors cursor-pointer group"
                  >
                    <td className="px-5 py-4">
                      <div className="font-bold text-slate-100 group-hover:text-indigo-300 transition-colors">
                        {r.formName}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        id: {r.id.slice(0, 8)}...
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 text-slate-200">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <span className="truncate max-w-[120px] font-mono">{r.user}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 max-w-xs">
                      <div className="truncate text-slate-300 text-xs">
                        {r.answers?.length > 0
                          ? r.answers.map((a: any) => `${a.questionTitle}: ${a.value}`).join(' | ')
                          : 'No text preview'}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        {r.score !== null ? (
                          <span className="font-bold text-white font-mono">{r.score}%</span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                        {r.sentiment && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded capitalize ${
                              r.sentiment === 'positive'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : r.sentiment === 'negative'
                                ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                            }`}
                          >
                            {r.sentiment}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      {r.aiFollowUpTriggered ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            r.aiFollowUpStatus === 'completed'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : r.aiFollowUpStatus === 'skipped'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                          }`}
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          {r.aiFollowUpStatus === 'completed'
                            ? 'Enriched'
                            : r.aiFollowUpStatus === 'skipped'
                            ? 'Skipped'
                            : 'Awaiting'}
                        </span>
                      ) : r.aiFollowUpStatus === 'failed' ? (
                        <span className="text-[10px] text-rose-400 font-semibold">AI Error</span>
                      ) : (
                        <span className="text-[11px] text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                        r.reviewStatus === 'triaged'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : r.reviewStatus === 'flagged'
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-slate-800 text-slate-400'
                      }`}>
                        {r.reviewStatus || 'Unreviewed'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono text-[10px] uppercase">
                        {r.source}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-400 font-mono text-[11px]">
                      {new Date(r.submittedAt).toLocaleDateString()} {new Date(r.submittedAt).toLocaleTimeString()}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedResponseId(r.id);
                        }}
                        className="p-1.5 text-indigo-400 hover:text-indigo-300 rounded-lg hover:bg-slate-800 transition-colors"
                        title="View Response Intelligence"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
