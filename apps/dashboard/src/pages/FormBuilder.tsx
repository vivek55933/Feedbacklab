import React, { useState } from 'react';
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
} from 'lucide-react';
import { QuestionTypes, QuestionType } from '@feedbacklab/shared';
import { AiFormGeneratorModal } from '../components/AiFormGeneratorModal';

interface FormBuilderProps {
  initialForm?: any;
  onClose: () => void;
}

export const FormBuilder: React.FC<FormBuilderProps> = ({ initialForm, onClose }) => {
  const { currentProject, currentEnvironment } = useApp();

  const [name, setName] = useState(initialForm?.name || '');
  const [slug, setSlug] = useState(initialForm?.slug || '');
  const [description, setDescription] = useState(initialForm?.description || '');
  const [status, setStatus] = useState<'active' | 'draft' | 'archived'>(initialForm?.status || 'active');
  const [primaryColor, setPrimaryColor] = useState(initialForm?.theme?.primaryColor || '#6366f1');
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

  const [questions, setQuestions] = useState<any[]>(
    initialForm?.questions?.length
      ? initialForm.questions.map((q: any) => ({
          ...q,
          isAiGenerated: false,
          optionsString: Array.isArray(q.options) ? q.options.join('\n') : '',
        }))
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

      const payload = {
        projectId: currentProject.id,
        environmentId: currentEnvironment.id,
        name,
        slug: slug.trim() || undefined,
        description,
        status,
        theme: { primaryColor, position: 'bottom-right' },
        settings: {
          ...(initialForm?.settings || {}),
          thankYouTitle,
          thankYouMessage,
          allowMultipleResponses: true,
          showBranding: true,
          aiFollowUpEnabled,
          aiMaxFollowUps: Math.min(Math.max(aiMaxFollowUps, 1), 3),
          aiFollowUpBehavior,
          aiLanguage,
          aiObjective: aiObjective.trim() || undefined,
        },
        questions: formattedQuestions,
      };

      if (initialForm?.id) {
        await api.updateForm(initialForm.id, payload);
      } else {
        await api.createForm(payload);
      }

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
                  Automatically analyze submissions (ratings, NPS, CSAT, choices, text) and ask one contextual clarification question inside this widget when useful details are missing.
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
