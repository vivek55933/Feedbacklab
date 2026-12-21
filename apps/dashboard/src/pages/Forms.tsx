import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  FileText,
  Plus,
  Copy,
  ExternalLink,
  Code,
  Trash2,
  Edit3,
  Check,
  Eye,
  Layers,
  Sparkles,
  RefreshCw,
  BarChart3,
  Target,
  Globe,
  X,
} from 'lucide-react';
import { FormBuilder } from './FormBuilder';
import { FormAnalytics } from './FormAnalytics';
import FeedbackLab from '@feedbacklab/web-sdk';

export const Forms: React.FC = () => {
  const {
    currentProject,
    currentEnvironment,
    selectedFormId,
    setSelectedFormId,
    setSelectedResponseId,
    pendingTargetingHint,
    setPendingTargetingHint,
  } = useApp();
  const [forms, setForms] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isBuilderOpen, setIsBuilderOpen] = useState<boolean>(false);
  const [editingForm, setEditingForm] = useState<any | null>(null);
  const [openTargetingOnEdit, setOpenTargetingOnEdit] = useState<boolean>(false);

  const fetchForms = async () => {
    if (!currentProject || !currentEnvironment) return;
    try {
      setLoading(true);
      const data = await api.getForms(currentProject.id, currentEnvironment.id);
      setForms(data);
    } catch (err) {
      console.error('Failed to load forms:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchForms();
  }, [currentProject?.id, currentEnvironment?.id]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDelete = async (formId: string, formName: string) => {
    if (!window.confirm(`Are you sure you want to delete form "${formName}"? This will also remove its collected responses.`)) return;
    try {
      await api.deleteForm(formId);
      await fetchForms();
    } catch (err: any) {
      alert(`Error deleting form: ${err.message}`);
    }
  };

  const handlePreviewSdkWidget = (form: any) => {
    FeedbackLab.showForm(form.id, {
      previewMode: true,
      testedAt: new Date().toISOString(),
    });
  };

  // If a form is selected for analytics, render FormAnalytics view
  if (selectedFormId) {
    return (
      <FormAnalytics
        formId={selectedFormId}
        onBack={() => setSelectedFormId(null)}
        onSelectResponse={(respId) => {
          setSelectedFormId(null);
          setSelectedResponseId(respId);
        }}
      />
    );
  }

  if (isBuilderOpen) {
    return (
      <FormBuilder
        initialForm={editingForm}
        defaultExpandTargeting={openTargetingOnEdit}
        targetingHint={pendingTargetingHint}
        onClearTargetingHint={() => setPendingTargetingHint(null)}
        onClose={() => {
          setIsBuilderOpen(false);
          setEditingForm(null);
          setOpenTargetingOnEdit(false);
          fetchForms();
        }}
      />
    );
  }

  return (
    <div className="space-y-8 animate-fadeIn text-slate-100">
      {pendingTargetingHint && (
        <div className="rounded-2xl bg-teal-950/40 border border-teal-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/20 shrink-0">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Silent Users Targeting Context: {pendingTargetingHint.segmentLabel || pendingTargetingHint.segmentKey}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Select an existing form below using <span className="text-teal-300 font-semibold">Website Integration &amp; Targeting</span>, or create a new targeted form pre-filled with this segment&apos;s trigger rules.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setEditingForm(null);
                setOpenTargetingOnEdit(true);
                setIsBuilderOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors"
            >
              Create Targeted Form
            </button>
            <button
              onClick={() => setPendingTargetingHint(null)}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80"
              title="Dismiss hint"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Feedback Forms</h2>
          <p className="text-sm text-slate-400 mt-1">
            Create forms, configure website targeting campaigns, and trigger them in-app via SDK or public links.
          </p>
        </div>
        <button
          onClick={() => {
            setEditingForm(null);
            setOpenTargetingOnEdit(false);
            setIsBuilderOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-lg shadow-indigo-500/25 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Create Form</span>
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64 text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mr-2 text-indigo-400" />
          <span className="text-xs">Loading forms...</span>
        </div>
      ) : forms.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center max-w-lg mx-auto bg-[#0d1322] border border-slate-800">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center mx-auto mb-4 border border-indigo-500/20">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white">No forms created yet</h3>
          <p className="text-sm text-slate-400 mt-1">
            Create your first feedback form to begin collecting real user satisfaction, NPS, and issue reports.
          </p>
          <button
            onClick={() => {
              setEditingForm(null);
              setIsBuilderOpen(true);
            }}
            className="mt-6 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-all shadow-lg shadow-indigo-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Create Form Now</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {forms.map((form) => {
            const publicUrl = `${window.location.origin}/s/${form.shareId}`;
            const sdkSnippet = `FeedbackLab.showForm("${form.slug}");`;

            return (
              <div key={form.id} className="bg-[#0d1322] border border-slate-800 hover:border-slate-700/80 rounded-2xl p-6 flex flex-col justify-between shadow-sm transition-all">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-white">{form.name}</h3>
                        <span
                          className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                            form.status === 'active'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {form.status}
                        </span>
                        {form.settings?.aiFollowUpEnabled && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                            <Sparkles className="w-2.5 h-2.5" />
                            AI Follow-Up
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 font-mono mt-1">
                        slug: <span className="text-slate-300 font-semibold">{form.slug}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setSelectedFormId(form.id)}
                        className="p-1.5 text-indigo-400 hover:text-indigo-300 rounded-lg hover:bg-slate-800 transition-colors"
                        title="View Form Analytics"
                      >
                        <BarChart3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          setEditingForm(form);
                          setIsBuilderOpen(true);
                        }}
                        className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                        title="Edit Form"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(form.id, form.name)}
                        className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                        title="Delete Form"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {form.description && (
                    <p className="text-xs text-slate-400 mt-2 line-clamp-2">{form.description}</p>
                  )}

                  {form.settings?.targeting?.enabled && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-300 border border-teal-500/30 font-semibold">
                        <Globe className="w-3 h-3" />
                        Campaign {form.settings.targeting.campaignStatus || 'active'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-slate-300 border border-slate-800 font-mono">
                        {form.settings.targeting.triggerEvent || 'page_viewed'}
                      </span>
                      {form.settings.targeting.websiteDomain && form.settings.targeting.websiteDomain !== '*' && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-slate-400 border border-slate-800 truncate max-w-[180px]">
                          {form.settings.targeting.websiteDomain}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Form Metadata Stats */}
                  <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-800/80">
                    <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
                      <div className="text-[11px] text-slate-400 uppercase font-semibold">Questions</div>
                      <div className="text-base font-bold text-white mt-0.5">
                        {form.questions?.length || 0}
                      </div>
                    </div>
                    <div
                      onClick={() => setSelectedFormId(form.id)}
                      className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800 cursor-pointer hover:border-indigo-500/50 transition-colors group"
                    >
                      <div className="text-[11px] text-slate-400 uppercase font-semibold flex items-center justify-between">
                        <span>Total Responses</span>
                        <BarChart3 className="w-3.5 h-3.5 text-indigo-400 group-hover:scale-110 transition-transform" />
                      </div>
                      <div className="text-base font-bold text-indigo-400 mt-0.5">
                        {form.responseCount || 0}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Integrations & Links Actions */}
                <div className="mt-6 space-y-2 pt-4 border-t border-slate-800/80">
                  {/* Website Integration & Targeting */}
                  <button
                    onClick={() => {
                      setEditingForm(form);
                      setOpenTargetingOnEdit(true);
                      setIsBuilderOpen(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 text-xs font-semibold text-teal-300 transition-colors"
                  >
                    <Target className="w-3.5 h-3.5" />
                    <span>Website Integration &amp; Targeting</span>
                  </button>

                  {/* View Analytics Button */}
                  <button
                    onClick={() => setSelectedFormId(form.id)}
                    className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/30 text-xs font-semibold text-indigo-300 transition-colors"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>View Form Analytics &amp; Funnel</span>
                  </button>

                  {/* Public Link */}
                  <div className="flex items-center justify-between bg-slate-900/80 px-3 py-2 rounded-xl border border-slate-800 text-xs">
                    <span className="text-slate-400 truncate max-w-[220px] font-mono">{publicUrl}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => copyToClipboard(publicUrl, `link_${form.id}`)}
                        className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                        title="Copy Public Link"
                      >
                        {copiedId === `link_${form.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <a
                        href={publicUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                        title="Open Public Form"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* SDK Trigger Snippet */}
                  <div className="flex items-center justify-between bg-slate-900/80 px-3 py-2 rounded-xl border border-slate-800 text-xs font-mono">
                    <span className="text-indigo-300 truncate">{sdkSnippet}</span>
                    <button
                      onClick={() => copyToClipboard(sdkSnippet, `sdk_${form.id}`)}
                      className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 shrink-0"
                      title="Copy SDK snippet"
                    >
                      {copiedId === `sdk_${form.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <button
                    onClick={() => handlePreviewSdkWidget(form)}
                    className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-800 hover:bg-slate-700/80 text-xs font-semibold text-slate-200 transition-colors border border-slate-700/60"
                  >
                    <Eye className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Trigger SDK Widget Preview</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
