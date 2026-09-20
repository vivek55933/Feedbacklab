import React, { useState } from 'react';
import { Sparkles, X, AlertCircle, RefreshCw, Layers } from 'lucide-react';
import { api } from '../lib/api';

interface ExampleTemplate {
  name: string;
  topic: string;
  audience: string;
  goal: string;
  questionCount: number;
  style: 'balanced' | 'short' | 'detailed';
}

const EXAMPLE_TEMPLATES: ExampleTemplate[] = [
  {
    name: 'Website satisfaction',
    topic: 'Website navigation and overall content experience',
    audience: 'Active visitors across core landing and product pages',
    goal: 'Measure usability, find missing information, and improve site clarity',
    questionCount: 5,
    style: 'balanced',
  },
  {
    name: 'Checkout feedback',
    topic: 'Checkout and payment completion experience',
    audience: 'Customers who completed or abandoned checkout',
    goal: 'Identify payment friction, surprise fees, and checkout bottlenecks',
    questionCount: 7,
    style: 'balanced',
  },
  {
    name: 'Onboarding feedback',
    topic: 'New user onboarding and initial setup flow',
    audience: 'Users within their first 7 days of signing up',
    goal: 'Understand time-to-value, setup confusion, and missing tutorials',
    questionCount: 7,
    style: 'balanced',
  },
  {
    name: 'Feature feedback',
    topic: 'Recently launched dashboard feature feedback',
    audience: 'Users who interacted with the new feature in the last 14 days',
    goal: 'Evaluate usefulness, ease of discovery, and missing capabilities',
    questionCount: 5,
    style: 'short',
  },
  {
    name: 'Bug report',
    topic: 'Issue, glitch, or unexpected behavior report',
    audience: 'Users experiencing errors or unexpected behavior in the app',
    goal: 'Collect clear steps to reproduce, affected workflows, and severity',
    questionCount: 7,
    style: 'detailed',
  },
  {
    name: 'Customer satisfaction',
    topic: 'Overall relationship and service satisfaction (CSAT & NPS)',
    audience: 'Paying customers after 30+ days of usage',
    goal: 'Measure customer loyalty, likelihood to recommend, and renewal blockers',
    questionCount: 7,
    style: 'balanced',
  },
  {
    name: 'Product research',
    topic: 'Upcoming roadmap prioritization and workflow pain points',
    audience: 'Core product power users and team admins',
    goal: 'Discover unmet needs, daily workarounds, and top desired integrations',
    questionCount: 10,
    style: 'detailed',
  },
  {
    name: 'Employee feedback',
    topic: 'Internal tool usability and developer experience',
    audience: 'Engineering and product team members',
    goal: 'Measure internal tool reliability, friction points, and feature requests',
    questionCount: 5,
    style: 'balanced',
  },
];

interface AiFormGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerated: (generatedForm: any) => void;
  projectId?: string;
  environmentId?: string;
}

export const AiFormGeneratorModal: React.FC<AiFormGeneratorModalProps> = ({
  isOpen,
  onClose,
  onGenerated,
  projectId,
  environmentId,
}) => {
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState('');
  const [goal, setGoal] = useState('');
  const [questionCount, setQuestionCount] = useState<number>(7);
  const [style, setStyle] = useState<'balanced' | 'short' | 'detailed'>('balanced');

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleApplyTemplate = (tmpl: ExampleTemplate) => {
    setTopic(tmpl.topic);
    setAudience(tmpl.audience);
    setGoal(tmpl.goal);
    setQuestionCount(tmpl.questionCount);
    setStyle(tmpl.style);
    setError(null);
  };

  const handleGenerate = async () => {
    if (!topic.trim()) {
      setError('Please provide a form topic or purpose.');
      return;
    }

    try {
      setGenerating(true);
      setError(null);
      setErrorCode(null);

      const response = await api.generateFormWithAi({
        topic: topic.trim(),
        audience: audience.trim() || undefined,
        goal: goal.trim() || undefined,
        questionCount,
        style,
        projectId,
        environmentId,
      });

      const draft = response?.form || response?.data?.form || response;
      if (!draft || !draft.questions || draft.questions.length === 0) {
        throw new Error('AI returned an empty form draft.');
      }

      onGenerated(draft);
      onClose();
    } catch (err: any) {
      console.error('AI generation error:', err);
      const msg = err?.message || 'Failed to generate form with AI.';
      setError(msg);
      if (msg.includes('AI_NOT_CONFIGURED') || msg.toLowerCase().includes('not configured')) {
        setErrorCode('AI_NOT_CONFIGURED');
      } else if (msg.includes('RATE_LIMITED') || msg.toLowerCase().includes('rate limit')) {
        setErrorCode('RATE_LIMITED');
      } else {
        setErrorCode('AI_GENERATION_FAILED');
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-[#0e1526] border border-slate-800/90 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-800/80 flex items-start justify-between bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                Generate Form with AI
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-mono font-semibold border border-indigo-500/30">
                  Gemini API
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Describe what you want to learn from your users and AI will create a ready-to-edit feedback form.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={generating}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar">
          {/* Example Template Chips */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              <span>Example Use Cases</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLE_TEMPLATES.map((tmpl) => (
                <button
                  key={tmpl.name}
                  type="button"
                  onClick={() => handleApplyTemplate(tmpl)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-indigo-950/60 hover:border-indigo-500/40 border border-slate-700/60 text-xs font-medium text-slate-300 hover:text-indigo-200 transition-all text-left"
                >
                  {tmpl.name}
                </button>
              ))}
            </div>
          </div>

          {/* Form Topic / Purpose */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-200 uppercase tracking-wider">
                Form Topic / Purpose <span className="text-indigo-400">*</span>
              </label>
              <span className="text-[11px] text-slate-400">Required</span>
            </div>
            <textarea
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Understand why customers abandon checkout and what could make the experience better."
              className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500 placeholder-slate-500 resize-none font-medium leading-relaxed"
            />
          </div>

          {/* Optional: Target Audience & Goal */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Target Audience <span className="text-slate-500 font-normal lowercase">(optional)</span>
              </label>
              <input
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="e.g. Customers who recently completed checkout"
                className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none focus:border-indigo-500 placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Goal / Information to Learn <span className="text-slate-500 font-normal lowercase">(optional)</span>
              </label>
              <input
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="e.g. Understand satisfaction, problems, and improvements"
                className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none focus:border-indigo-500 placeholder-slate-500"
              />
            </div>
          </div>

          {/* Question Count & Style */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Number of Questions
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[5, 7, 10, 15].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setQuestionCount(num)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-all ${
                      questionCount === num
                        ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 shadow-sm'
                        : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
                    }`}
                  >
                    {num} Qs
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Question Style
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['balanced', 'short', 'detailed'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStyle(s)}
                    className={`py-2 rounded-xl text-xs font-semibold capitalize border transition-all ${
                      style === s
                        ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 shadow-sm'
                        : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3 text-rose-300 text-xs animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-rose-200">
                  {errorCode === 'AI_NOT_CONFIGURED'
                    ? "AI generation isn't configured yet."
                    : 'AI generation failed.'}
                </p>
                <p className="text-slate-300 leading-relaxed">{error}</p>
                {errorCode === 'AI_NOT_CONFIGURED' && (
                  <p className="text-indigo-300 font-mono text-[11px] pt-1">
                    Set GEMINI_API_KEY in your server environment (.env).
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-800/80 flex items-center justify-between bg-slate-900/60">
          <button
            type="button"
            onClick={onClose}
            disabled={generating}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || !topic.trim()}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 disabled:opacity-50 text-white font-semibold text-sm shadow-lg shadow-indigo-500/25 transition-all"
          >
            {generating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>✨ Generating your form...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-indigo-200" />
                <span>Generate Questions</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
