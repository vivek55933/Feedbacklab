import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  Settings,
  Sparkles,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  Globe,
  Target,
  Eye,
  CheckCircle2,
  Zap,
} from 'lucide-react';
import { QuestionTypes, QuestionType, FormTargetingConfig } from '@feedbacklab/shared';
import { AiFormGeneratorModal } from '../components/AiFormGeneratorModal';
import FeedbackLab from '@feedbacklab/web-sdk';

export interface TargetingHint {
  segmentKey?: string;
  segmentLabel?: string;
  triggerEvent?: string;
  pagePattern?: string;
  deviceTarget?: 'all' | 'desktop' | 'mobile' | 'tablet';
  suggestedQuestion?: string;
  suggestedOptions?: string[];
}

interface FormBuilderProps {
  initialForm?: any;
  defaultExpandTargeting?: boolean;
  targetingHint?: TargetingHint | null;
  onClearTargetingHint?: () => void;
  onClose: () => void;
}

const SEGMENT_OPTIONS = [
  { key: 'all', label: 'All Visitors' },
  { key: 'new_visitors', label: 'New Visitors' },
  { key: 'returning_visitors', label: 'Returning Visitors' },
  { key: 'view_only_visitors', label: 'View-Only Visitors' },
  { key: 'engaged_non_respondents', label: 'Engaged Non-Respondents' },
  { key: 'product_browsers', label: 'Product Browsers' },
  { key: 'search_users', label: 'Search Users' },
  { key: 'cart_abandoners', label: 'Cart Abandoners' },
  { key: 'checkout_abandoners', label: 'Checkout Abandoners' },
  { key: 'prompt_viewers_non_respondents', label: 'Prompt Viewers (No Reply)' },
];

const TRIGGER_EVENT_OPTIONS = [
  { value: 'page_viewed', label: 'Page Viewed (Delay / Depth)' },
  { value: 'checkout_started', label: 'Checkout Started' },
  { value: 'checkout_abandoned', label: 'Checkout Abandoned' },
  { value: 'product_added_to_cart', label: 'Product Added to Cart' },
  { value: 'search_performed', label: 'Search Performed' },
  { value: 'error_occurred', label: 'Repeated Error Occurred' },
  { value: 'exit_intent', label: 'Page Exit Intent' },
  { value: 'feedback_button_clicked', label: 'Feedback Button Clicked' },
];

export const FormBuilder: React.FC<FormBuilderProps> = ({
  initialForm,
  defaultExpandTargeting = false,
  targetingHint,
  onClearTargetingHint,
  onClose,
}) => {
  const { currentProject, currentEnvironment } = useApp();
  const targetingSectionRef = useRef<HTMLDivElement | null>(null);

  const initialTargeting: FormTargetingConfig = initialForm?.settings?.targeting || {};

  const [name, setName] = useState(
    initialForm?.name ||
      (targetingHint?.segmentLabel ? `${targetingHint.segmentLabel} Pulse` : '')
  );
  const [slug, setSlug] = useState(initialForm?.slug || '');
  const [description, setDescription] = useState(
    initialForm?.description ||
      (targetingHint?.segmentLabel
        ? `Targeted feedback campaign configured for ${targetingHint.segmentLabel}.`
        : '')
  );
  const [status, setStatus] = useState<'active' | 'draft' | 'archived'>(initialForm?.status || 'active');
  const [primaryColor, setPrimaryColor] = useState(initialForm?.theme?.primaryColor || '#3b82f6');
  const [thankYouTitle, setThankYouTitle] = useState(initialForm?.settings?.thankYouTitle || 'Thank You!');
  const [thankYouMessage, setThankYouMessage] = useState(
    initialForm?.settings?.thankYouMessage || 'Your feedback helps us continuously improve.'
  );
  // Campaign-level AI Conversational Follow-Up configuration
  const [aiFollowUpEnabled, setAiFollowUpEnabled] = useState<boolean>(
    Boolean(initialForm?.settings?.aiFollowUpEnabled)
  );
  const [aiMaxFollowUps, setAiMaxFollowUps] = useState<number>(
    Number(initialForm?.settings?.aiMaxFollowUps ?? 1)
  );
  const [aiFollowUpBehavior, setAiFollowUpBehavior] = useState<
    'smart' | 'low_score_and_vague' | 'always_when_vague' | 'include_positive'
  >(initialForm?.settings?.aiFollowUpBehavior || 'smart');
  const [aiLanguage, setAiLanguage] = useState<string>(
    initialForm?.settings?.aiLanguage || 'English'
  );
  const [aiObjective, setAiObjective] = useState<string>(
    initialForm?.settings?.aiObjective || ''
  );

  // Website Integration & Targeting State (moved from Silent Users Intelligence)
  const [showTargeting, setShowTargeting] = useState<boolean>(
    Boolean(defaultExpandTargeting || targetingHint || initialTargeting.enabled)
  );
  const [domains, setDomains] = useState<any[]>([]);
  const [targetingEnabled, setTargetingEnabled] = useState<boolean>(
    Boolean(initialTargeting.enabled || targetingHint)
  );
  const [websiteDomain, setWebsiteDomain] = useState<string>(initialTargeting.websiteDomain || '*');
  const [targetSegments, setTargetSegments] = useState<string[]>(
    initialTargeting.targetSegments?.length
      ? initialTargeting.targetSegments
      : targetingHint?.segmentKey
      ? [targetingHint.segmentKey]
      : ['engaged_non_respondents']
  );
  const [triggerEvent, setTriggerEvent] = useState<string>(
    initialTargeting.triggerEvent || targetingHint?.triggerEvent || 'page_viewed'
  );
  const [pagePattern, setPagePattern] = useState<string>(
    initialTargeting.pagePattern || targetingHint?.pagePattern || '*'
  );
  const [deviceTarget, setDeviceTarget] = useState<'all' | 'desktop' | 'mobile' | 'tablet'>(
    initialTargeting.deviceTarget || targetingHint?.deviceTarget || 'all'
  );
  const [frequencyDays, setFrequencyDays] = useState<number>(
    initialTargeting.frequencyDays ?? 14
  );
  const [delaySeconds, setDelaySeconds] = useState<number>(
    initialTargeting.delaySeconds ?? 10
  );
  const [minPageViews, setMinPageViews] = useState<number>(
    initialTargeting.minPageViews ?? 2
  );
  const [campaignStatus, setCampaignStatus] = useState<'active' | 'paused' | 'draft'>(
    initialTargeting.campaignStatus || 'active'
  );

  useEffect(() => {
    if (!currentProject) return;
    api
      .getDomains(currentProject.id, currentEnvironment?.id)
      .then((list) => {
        const domainRows = Array.isArray(list) ? list : [];
        setDomains(domainRows);
        const firstDomain = domainRows[0]?.domain || domainRows[0]?.origin;
        if (!initialTargeting.websiteDomain && firstDomain) {
          setWebsiteDomain(firstDomain);
        }
      })
      .catch(() => {});
  }, [currentProject?.id, currentEnvironment?.id]);

  useEffect(() => {
    if (defaultExpandTargeting && targetingSectionRef.current) {
      targetingSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [defaultExpandTargeting]);

  const toggleTargetSegment = (segKey: string) => {
    setTargetSegments((prev) =>
      prev.includes(segKey) ? prev.filter((k) => k !== segKey) : [...prev, segKey]
    );
  };

  const applySuggestedQuestion = () => {
    if (!targetingHint?.suggestedQuestion) return;
    const hasOptions = Array.isArray(targetingHint.suggestedOptions) && targetingHint.suggestedOptions.length > 0;
    setQuestions((prev) => [
      {
        type: hasOptions ? QuestionTypes.SINGLE_CHOICE : QuestionTypes.SHORT_TEXT,
        title: targetingHint.suggestedQuestion!,
        description: `Targeted at ${targetingHint.segmentLabel || 'selected visitors'}`,
        isRequired: true,
        settings: {},
        optionsString: hasOptions ? targetingHint.suggestedOptions!.join('\n') : '',
        isAiGenerated: false,
      },
      ...prev,
    ]);
  };

  const [questions, setQuestions] = useState<any[]>(
    initialForm?.questions?.length
      ? initialForm.questions.map((q: any) => ({
          ...q,
          isAiGenerated: false,
          optionsString: Array.isArray(q.options) ? q.options.join('\n') : '',
        }))
      : targetingHint?.suggestedQuestion
      ? [
          {
            type:
              Array.isArray(targetingHint.suggestedOptions) && targetingHint.suggestedOptions.length > 0
                ? QuestionTypes.SINGLE_CHOICE
                : QuestionTypes.SHORT_TEXT,
            title: targetingHint.suggestedQuestion,
            description: `Recommended for ${targetingHint.segmentLabel || 'segment'}`,
            isRequired: true,
            settings: {},
            optionsString: Array.isArray(targetingHint.suggestedOptions)
              ? targetingHint.suggestedOptions.join('\n')
              : '',
            isAiGenerated: false,
          },
          {
            type: QuestionTypes.LONG_TEXT,
            title: 'Anything else you would like us to know?',
            description: 'Optional follow-up context',
            isRequired: false,
            settings: { placeholder: 'Share brief details...' },
            optionsString: '',
            isAiGenerated: false,
          },
        ]
      : [
          {
            type: QuestionTypes.RATING,
            title: 'Overall Satisfaction',
            description: 'How would you rate your experience?',
            isRequired: true,
            settings: { max: 5 },
            optionsString: '',
            isAiGenerated: false,
          },
          {
            type: QuestionTypes.LONG_TEXT,
            title: 'Additional Feedback',
            description: 'Tell us how we can improve.',
            isRequired: false,
            settings: { placeholder: 'Type your message...' },
            optionsString: '',
            isAiGenerated: false,
          },
        ]
  );

  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [pendingAiDraft, setPendingAiDraft] = useState<any | null>(null);
  const [showReplaceConfirm, setShowReplaceConfirm] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addQuestion = (type: QuestionType) => {
    const newQ: any = {
      type,
      title: `Question ${questions.length + 1}`,
      description: '',
      isRequired: false,
      settings: {},
      optionsString: '',
      isAiGenerated: false,
    };

    if (type === QuestionTypes.RATING) {
      newQ.settings = { max: 5 };
    } else if (type === QuestionTypes.NPS) {
      newQ.settings = { minLabel: '0 - Not likely', maxLabel: '10 - Extremely likely' };
    } else if (
      type === QuestionTypes.SINGLE_CHOICE ||
      type === QuestionTypes.MULTIPLE_CHOICE ||
      type === QuestionTypes.DROPDOWN
    ) {
      newQ.optionsString = 'Option 1\nOption 2\nOption 3';
    }

    setQuestions([...questions, newQ]);
  };

  const removeQuestion = (idx: number) => {
    setQuestions(questions.filter((_, i) => i !== idx));
  };

  const moveQuestion = (idx: number, direction: 'up' | 'down') => {
    if ((direction === 'up' && idx === 0) || (direction === 'down' && idx === questions.length - 1)) {
      return;
    }
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    const copy = [...questions];
    const temp = copy[idx];
    copy[idx] = copy[targetIdx];
    copy[targetIdx] = temp;
    setQuestions(copy);
  };

  const updateQuestion = (idx: number, updates: any) => {
    const copy = [...questions];
    copy[idx] = { ...copy[idx], ...updates };
    setQuestions(copy);
  };

  const applyAiGeneratedDraft = (draft: any) => {
    if (draft.title) {
      setName(draft.title);
    }
    if (draft.description) {
      setDescription(draft.description);
    }

    const convertedQuestions = (draft.questions || []).map((q: any) => {
      let optStr = '';
      if (Array.isArray(q.options)) {
        optStr = q.options
          .map((o: any) => (typeof o === 'object' && o !== null ? o.label || o.value : String(o)))
          .filter(Boolean)
          .join('\n');
      }

      return {
        type: q.type,
        title: q.title,
        description: q.description || '',
        isRequired: Boolean(q.isRequired),
        settings: q.settings || (q.type === QuestionTypes.RATING ? { max: 5 } : {}),
        optionsString: optStr,
        isAiGenerated: true,
      };
    });

    setQuestions(convertedQuestions);
    setPendingAiDraft(null);
    setShowReplaceConfirm(false);
  };

  const handleAiGenerated = (draft: any) => {
    if (questions.length > 0) {
      setPendingAiDraft(draft);
      setShowReplaceConfirm(true);
    } else {
      applyAiGeneratedDraft(draft);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Form name is required');
      return;
    }

    if (!currentProject || !currentEnvironment) {
      setError('Please select an active project and environment');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const formattedQuestions = questions.map((q, idx) => {
        let options: string[] = [];
        if (q.optionsString) {
          options = q.optionsString
            .split('\n')
            .map((s: string) => s.trim())
            .filter(Boolean);
        }

        return {
          type: q.type,
          title: q.title || `Question ${idx + 1}`,
          description: q.description || null,
          isRequired: Boolean(q.isRequired),
          orderIndex: idx,
          options,
          settings: q.settings || {},
        };
      });

      const cleanWebsiteDomain = (websiteDomain || '').trim() || '*';
      const cleanPagePattern = (pagePattern || '').trim() || '*';
      const cleanSlug = (slug || '').trim() || undefined;

      let baselineSnapshot = initialTargeting.baselineSnapshot;
      if (targetingEnabled && !baselineSnapshot) {
        try {
          const snapshot = await api.getSilentUsersIntelligence(
            currentProject.id,
            currentEnvironment.id,
            { days: 30, website: cleanWebsiteDomain !== '*' ? cleanWebsiteDomain : undefined }
          );
          if (snapshot?.kpis) {
            baselineSnapshot = {
              capturedAt: new Date().toISOString(),
              eligibleUsers: snapshot.kpis.eligibleUsers,
              respondents: snapshot.kpis.respondents,
              silentUsers: snapshot.kpis.silentUsers,
              responseRatePct: snapshot.kpis.responseRatePct,
            };
          }
        } catch {
          // Proceed without snapshot if telemetry is unavailable
        }
      }

      const targetingConfig: FormTargetingConfig = {
        enabled: targetingEnabled,
        websiteDomain: cleanWebsiteDomain,
        targetSegments: targetSegments.length > 0 ? targetSegments : ['all'],
        triggerEvent,
        pagePattern: cleanPagePattern,
        deviceTarget,
        frequencyDays: Number(frequencyDays) || 14,
        delaySeconds: Number(delaySeconds) || 0,
        minPageViews: Number(minPageViews) || 1,
        campaignStatus,
        ...(baselineSnapshot ? { baselineSnapshot } : {}),
      };

      const payload = {
        projectId: currentProject.id,
        environmentId: currentEnvironment.id,
        name: (name || '').trim(),
        slug: cleanSlug,
        description,
        status,
        theme: { primaryColor, position: 'bottom-right' },
        settings: {
          ...(initialForm?.settings || {}),
          thankYouTitle,
          thankYouMessage,
          allowMultipleResponses: true,
          showBranding: true,
<<<<<<< HEAD
          aiFollowUpEnabled,
          aiMaxFollowUps: Math.min(Math.max(aiMaxFollowUps, 1), 3),
          aiFollowUpBehavior,
          aiLanguage,
          aiObjective: aiObjective.trim() || undefined,
=======
          targeting: targetingConfig,
>>>>>>> 99f1bd1 (silent user intelligence)
        },
        questions: formattedQuestions,
      };

      if (initialForm?.id) {
        await api.updateForm(initialForm.id, payload);
      } else {
        await api.createForm(payload);
      }

      if (onClearTargetingHint) onClearTargetingHint();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save form');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800/80 hover:bg-slate-700 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              {initialForm ? 'Edit Feedback Form' : 'New Feedback Form'}
            </h2>
            <p className="text-xs text-slate-400">
              Target: <span className="text-indigo-400 font-semibold">{currentProject?.name}</span> (
              {currentEnvironment?.name})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* ✨ Generate with AI Button */}
          <button
            type="button"
            onClick={() => setIsAiModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 text-indigo-200 font-semibold text-sm transition-all shadow-sm shadow-indigo-500/10"
          >
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <span>Generate with AI</span>
          </button>

          {/* Save Form Button */}
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-lg shadow-indigo-500/25 transition-all"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Form'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* Confirmation Modal for Replacing Existing Questions */}
      {showReplaceConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#0e1526] border border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-amber-400">
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">Replace Current Questions?</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Generating new questions will replace your current {questions.length} questions in this draft.
              Do you want to proceed with the newly generated AI questions?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowReplaceConfirm(false);
                  setPendingAiDraft(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pendingAiDraft) applyAiGeneratedDraft(pendingAiDraft);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition-colors"
              >
                Generate Again
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Form Settings Card */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Settings className="w-4 h-4 text-indigo-400" />
          <span>General Form Configuration</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
              Form Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Website Satisfaction Survey"
              className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3.5 py-2 text-white text-sm focus:outline-none focus:border-indigo-500 font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
              Custom Slug (optional)
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="e.g. website-satisfaction"
              className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3.5 py-2 text-white text-sm focus:outline-none focus:border-indigo-500 font-mono text-xs"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Help us improve our service by providing feedback..."
            className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3.5 py-2 text-white text-sm focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Status</label>
            <select
              value={status}
              onChange={(e: any) => setStatus(e.target.value)}
              className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-indigo-500"
            >
              <option value="active">Active (Accepting submissions)</option>
              <option value="draft">Draft (Private preview)</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
              Accent Theme Color
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="w-9 h-9 rounded-xl border border-slate-700 cursor-pointer bg-transparent"
              />
              <span className="font-mono text-xs text-slate-300 uppercase">{primaryColor}</span>
            </div>
          </div>
        </div>

        {/* AI Conversational Follow-Up Campaign Configuration */}
        <div className="pt-4 border-t border-slate-800/80 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-indigo-400" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">AI Conversational Follow-Up</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Automatically analyze submissions (ratings, NPS, CSAT, choices, text), skip empty or noise inputs, and ask contextual follow-up question(s) with quick-reply chips inside this widget when useful details are missing.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAiFollowUpEnabled((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                aiFollowUpEnabled ? 'bg-indigo-600' : 'bg-slate-700'
              }`}
              role="switch"
              aria-checked={aiFollowUpEnabled}
              aria-label="Toggle AI Conversational Follow-Up"
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  aiFollowUpEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {aiFollowUpEnabled && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-950/60 border border-indigo-500/20 rounded-xl p-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Max Follow-Up Questions
                </label>
                <select
                  value={aiMaxFollowUps}
                  onChange={(e) => setAiMaxFollowUps(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value={1}>1 question (recommended)</option>
                  <option value={2}>Up to 2 questions</option>
                  <option value={3}>Up to 3 questions</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Follow-Up Behavior
                </label>
                <select
                  value={aiFollowUpBehavior}
                  onChange={(e: any) => setAiFollowUpBehavior(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value="smart">Smart (scores &amp; vague text)</option>
                  <option value="low_score_and_vague">Only low scores &amp; vague feedback</option>
                  <option value="always_when_vague">Whenever feedback lacks detail</option>
                  <option value="include_positive">Include positive feedback too</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  AI Language
                </label>
                <select
                  value={aiLanguage}
                  onChange={(e) => setAiLanguage(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value="English">English</option>
                  <option value="Spanish">Spanish</option>
                  <option value="French">French</option>
                  <option value="German">German</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Portuguese">Portuguese</option>
                  <option value="Japanese">Japanese</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Campaign Objective (optional AI context)
                </label>
                <input
                  type="text"
                  value={aiObjective}
                  onChange={(e) => setAiObjective(e.target.value)}
                  placeholder="e.g. Understand why users abandon checkout or give low satisfaction scores"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Website Integration & Targeting (Campaign Configuration) */}
      <div
        ref={targetingSectionRef}
        className="glass-panel rounded-2xl p-6 space-y-4 border border-slate-800 bg-[#0d1322]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-teal-400" />
              <span>Website Integration &amp; Targeting (Campaign Rules)</span>
              {targetingEnabled && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-teal-500/15 text-teal-300 border border-teal-500/30">
                  {campaignStatus}
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Associate this form with a connected website, visitor segment, and SDK trigger rules.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTargeting(!showTargeting)}
            className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 shrink-0"
          >
            {showTargeting ? 'Collapse Targeting' : 'Configure Targeting'}
          </button>
        </div>

        {targetingHint?.segmentLabel && (
          <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-teal-100">
              <span className="font-bold">Silent Users Insight Applied:</span> Pre-configured for{' '}
              <span className="font-semibold text-teal-300">{targetingHint.segmentLabel}</span>
              {targetingHint.suggestedQuestion && (
                <span className="block text-slate-300 mt-0.5">
                  Suggested prompt: "{targetingHint.suggestedQuestion}"
                </span>
              )}
            </div>
            {initialForm?.id && targetingHint.suggestedQuestion && (
              <button
                type="button"
                onClick={applySuggestedQuestion}
                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold shrink-0 flex items-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Add Suggested Question</span>
              </button>
            )}
          </div>
        )}

        {showTargeting && (
          <div className="space-y-5 pt-2 border-t border-slate-800/80">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/70 p-3.5 rounded-xl border border-slate-800">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={targetingEnabled}
                  onChange={(e) => setTargetingEnabled(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-900 text-blue-500 focus:ring-blue-500"
                />
                <span className="text-sm font-semibold text-white">
                  Enable Website Targeting &amp; Trigger Campaign
                </span>
              </label>

              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Environment:</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-semibold">
                  {currentEnvironment?.name || 'Development'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                  Connected Website / Domain
                </label>
                <div className="space-y-1.5">
                  <select
                    value={
                      websiteDomain === '*'
                        ? '*'
                        : domains.some((d) => (d.domain || d.origin) === websiteDomain)
                        ? websiteDomain
                        : '__custom__'
                    }
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') setWebsiteDomain(e.target.value);
                    }}
                    className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-blue-500"
                  >
                    <option value="*">All Allowed Domains (*)</option>
                    {domains.map((d) => {
                      const domVal = d.domain || d.origin || '';
                      return (
                        <option key={d.id} value={domVal}>
                          {domVal}
                        </option>
                      );
                    })}
                    <option value="__custom__">Custom domain pattern</option>
                  </select>
                  {!domains.some((d) => (d.domain || d.origin) === websiteDomain) && websiteDomain !== '*' && (
                    <input
                      type="text"
                      value={websiteDomain || ''}
                      onChange={(e) => setWebsiteDomain(e.target.value)}
                      placeholder="https://example.com"
                      className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-1.5 text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                  Trigger Condition (SDK Event)
                </label>
                <select
                  value={triggerEvent}
                  onChange={(e) => setTriggerEvent(e.target.value)}
                  className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-blue-500"
                >
                  {TRIGGER_EVENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                  Campaign Activation Status
                </label>
                <select
                  value={campaignStatus}
                  onChange={(e: any) => setCampaignStatus(e.target.value)}
                  className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-blue-500"
                >
                  <option value="active">Active (Live on Website)</option>
                  <option value="paused">Paused</option>
                  <option value="draft">Draft (Not Delivered)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                  Page Targeting Pattern
                </label>
                <input
                  type="text"
                  value={pagePattern}
                  onChange={(e) => setPagePattern(e.target.value)}
                  placeholder="e.g. /checkout*, /products/*"
                  className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2 text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                  Device Targeting
                </label>
                <select
                  value={deviceTarget}
                  onChange={(e: any) => setDeviceTarget(e.target.value)}
                  className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-blue-500"
                >
                  <option value="all">All Devices</option>
                  <option value="desktop">Desktop Only</option>
                  <option value="mobile">Mobile Only</option>
                  <option value="tablet">Tablet Only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                  Frequency Cap (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={frequencyDays}
                  onChange={(e) => setFrequencyDays(Number(e.target.value) || 14)}
                  className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                  Trigger Delay (s) / Min Views
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={delaySeconds}
                    onChange={(e) => setDelaySeconds(Number(e.target.value) || 0)}
                    title="Delay seconds"
                    className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-2.5 py-2 text-white text-xs focus:outline-none focus:border-blue-500"
                  />
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={minPageViews}
                    onChange={(e) => setMinPageViews(Number(e.target.value) || 1)}
                    title="Minimum page views before showing"
                    className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-2.5 py-2 text-white text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
                Target Visitor Segments ({targetSegments.length} selected)
              </label>
              <div className="flex flex-wrap gap-2">
                {SEGMENT_OPTIONS.map((seg) => {
                  const active = targetSegments.includes(seg.key);
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      onClick={() => toggleTargetSegment(seg.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                          : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {seg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Globe className="w-4 h-4 text-slate-500" />
                <span>
                  Targeting saves with this form and integrates with Silent Users Before &amp; After Tracking.
                </span>
              </div>
              <div className="flex items-center gap-2">
                {initialForm?.id && (
                  <button
                    type="button"
                    onClick={() =>
                      FeedbackLab.showForm(initialForm.id, {
                        previewMode: true,
                        websiteDomain,
                        triggerEvent,
                        pagePattern,
                        deviceTarget,
                      })
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700"
                  >
                    <Eye className="w-3.5 h-3.5 text-blue-400" />
                    <span>Preview Trigger</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-sm"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{saving ? 'Publishing...' : 'Publish Targeting'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Questions Builder */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <span>Dynamic Form Questions</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-xs font-mono text-slate-400 font-semibold border border-slate-700/60">
              {questions.length}
            </span>
          </h3>

          {/* Add Question Button Menu */}
          <div className="flex flex-wrap gap-2">
            {[
              { type: QuestionTypes.RATING, label: 'Rating' },
              { type: QuestionTypes.NPS, label: 'NPS' },
              { type: QuestionTypes.SINGLE_CHOICE, label: 'Choice' },
              { type: QuestionTypes.MULTIPLE_CHOICE, label: 'Multi-Choice' },
              { type: QuestionTypes.YES_NO, label: 'Yes/No' },
              { type: QuestionTypes.SHORT_TEXT, label: 'Short Text' },
              { type: QuestionTypes.LONG_TEXT, label: 'Long Text' },
              { type: QuestionTypes.DROPDOWN, label: 'Dropdown' },
            ].map((btn) => (
              <button
                key={btn.type}
                type="button"
                onClick={() => addQuestion(btn.type as QuestionType)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700/80 transition-colors flex items-center gap-1"
              >
                <Plus className="w-3 h-3 text-indigo-400" />
                <span>+ {btn.label}</span>
              </button>
            ))}
          </div>
        </div>

        {questions.map((q, idx) => (
          <div key={idx} className="glass-panel rounded-2xl p-5 relative space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs font-bold flex items-center justify-center border border-indigo-500/30">
                  {idx + 1}
                </span>
                <span className="text-xs uppercase font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {q.type}
                </span>
                {q.isAiGenerated && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    <Sparkles className="w-2.5 h-2.5 text-indigo-400" />
                    AI Generated
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {/* Reorder Buttons */}
                <div className="flex items-center gap-0.5 bg-slate-900/60 border border-slate-800 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, 'up')}
                    disabled={idx === 0}
                    className="p-1 text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
                    title="Move Up"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, 'down')}
                    disabled={idx === questions.length - 1}
                    className="p-1 text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
                    title="Move Down"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={q.isRequired}
                    onChange={(e) => updateQuestion(idx, { isRequired: e.target.checked })}
                    className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Required</span>
                </label>

                <button
                  onClick={() => removeQuestion(idx)}
                  className="p-1 text-slate-400 hover:text-rose-400 transition-colors"
                  title="Remove Question"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Question Title *
                </label>
                <input
                  type="text"
                  value={q.title}
                  onChange={(e) => updateQuestion(idx, { title: e.target.value })}
                  placeholder="e.g. How easy was it to get started?"
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Help Description (optional)
                </label>
                <input
                  type="text"
                  value={q.description || ''}
                  onChange={(e) => updateQuestion(idx, { description: e.target.value })}
                  placeholder="e.g. Rate on a scale from 1 to 5"
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Options list for choice & dropdown types */}
            {(q.type === QuestionTypes.SINGLE_CHOICE ||
              q.type === QuestionTypes.MULTIPLE_CHOICE ||
              q.type === QuestionTypes.DROPDOWN) && (
              <div className="pt-2">
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Options (one per line)
                </label>
                <textarea
                  value={q.optionsString || ''}
                  onChange={(e) => updateQuestion(idx, { optionsString: e.target.value })}
                  rows={3}
                  placeholder="Option A&#10;Option B&#10;Option C"
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* AI Form Generator Modal */}
      <AiFormGeneratorModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        onGenerated={handleAiGenerated}
        projectId={currentProject?.id}
        environmentId={currentEnvironment?.id}
      />
    </div>
  );
};
