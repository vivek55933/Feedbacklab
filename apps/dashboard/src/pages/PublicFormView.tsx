import React, { useState, useEffect } from 'react';
import { api } from '../lib/api';
import {
  CheckCircle2,
  Sparkles,
  AlertCircle,
  RefreshCw,
  Star,
} from 'lucide-react';

interface PublicFormViewProps {
  shareId: string;
}

export const PublicFormView: React.FC<PublicFormViewProps> = ({ shareId }) => {
  const [form, setForm] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Map<string, any>>(new Map());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);

  useEffect(() => {
    const loadPublicForm = async () => {
      try {
        setLoading(true);
        const data = await api.getPublicForm(shareId);
        setForm(data);
      } catch (err: any) {
        setError(err.message || 'Unable to load feedback form');
      } finally {
        setLoading(false);
      }
    };

    loadPublicForm();
  }, [shareId]);

  const setAnswer = (questionId: string, val: any) => {
    setAnswers((prev) => {
      const copy = new Map(prev);
      copy.set(questionId, val);
      return copy;
    });
    if (errors[questionId]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[questionId];
        return copy;
      });
    }
  };

  const validate = (): boolean => {
    if (!form) return false;
    const errs: Record<string, string> = {};

    for (const q of form.questions) {
      const val = answers.get(q.id);
      const isMissing =
        val === undefined || val === null || val === '' || (Array.isArray(val) && val.length === 0);

      if (q.isRequired && isMissing) {
        errs[q.id] = 'This question is required';
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || !form) return;

    try {
      setSubmitting(true);
      const formattedAnswers = Array.from(answers.entries()).map(([questionId, value]) => ({
        questionId,
        value,
      }));

      await api.submitResponse({
        shareId: form.shareId || shareId,
        source: 'public_link',
        origin: window.location.origin,
        answers: formattedAnswers,
        context: {
          userAgent: navigator.userAgent,
          referrer: document.referrer || 'direct',
        },
      });

      setSubmitted(true);
    } catch (err: any) {
      alert(`Submission error: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d16] flex items-center justify-center p-4 text-slate-400">
        <RefreshCw className="w-6 h-6 animate-spin mr-2 text-indigo-400" />
        <span>Loading feedback form...</span>
      </div>
    );
  }

  if (error || !form) {
    return (
      <div className="min-h-screen bg-[#090d16] flex items-center justify-center p-4">
        <div className="glass-panel max-w-md w-full rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto border border-rose-500/20">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-white">Form Not Available</h2>
          <p className="text-xs text-slate-400">{error || 'This link may be invalid or expired.'}</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#090d16] flex items-center justify-center p-4">
        <div className="glass-panel max-w-md w-full rounded-2xl p-8 text-center space-y-4 animate-fadeIn">
          <div className="w-14 h-14 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/20">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-white">
            {form.settings?.thankYouTitle || 'Thank You!'}
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            {form.settings?.thankYouMessage || 'Your feedback has been received and directly helps improve the product.'}
          </p>
          <div className="pt-4 border-t border-slate-800 text-xs text-slate-500 flex items-center justify-center gap-1">
            <span>Powered by</span>
            <strong className="text-slate-300">FeedbackLab</strong>
          </div>
        </div>
      </div>
    );
  }

  const primaryColor = form.theme?.primaryColor || '#6366f1';

  return (
    <div className="min-h-screen bg-[#090d16] flex flex-col justify-between py-12 px-4 selection:bg-indigo-500 selection:text-white">
      <div className="max-w-xl w-full mx-auto space-y-6">
        {/* Form Container Card */}
        <div className="glass-panel rounded-2xl overflow-hidden border border-slate-800 shadow-2xl">
          {/* Header */}
          <div className="p-8 border-b border-slate-800/80 bg-slate-950/60">
            <h1 className="text-2xl font-bold text-white tracking-tight">{form.name}</h1>
            {form.description && (
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">{form.description}</p>
            )}
          </div>

          {/* Body Form */}
          <form onSubmit={handleSubmit} className="p-8 space-y-8">
            {form.questions.map((q: any, idx: number) => {
              const val = answers.get(q.id);
              const err = errors[q.id];

              return (
                <div key={q.id} className="space-y-3">
                  <label className="block text-sm font-semibold text-white">
                    {idx + 1}. {q.title}{' '}
                    {q.isRequired && <span className="text-rose-400">*</span>}
                  </label>

                  {q.description && (
                    <p className="text-xs text-slate-400 -mt-1">{q.description}</p>
                  )}

                  {/* Rating Stars */}
                  {q.type === 'rating' && (
                    <div className="flex gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setAnswer(q.id, star)}
                          className={`p-3 rounded-xl border text-xl transition-all ${
                            val >= star
                              ? 'border-amber-400 bg-amber-500/15 text-amber-400 scale-105'
                              : 'border-slate-800 bg-slate-900 text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                  )}

                  {/* NPS Scale 0-10 */}
                  {q.type === 'nps' && (
                    <div>
                      <div className="grid grid-cols-11 gap-1.5">
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setAnswer(q.id, num)}
                            className={`py-2.5 rounded-lg border font-bold text-xs transition-all text-center ${
                              val === num
                                ? 'bg-indigo-600 border-indigo-500 text-white'
                                : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-400 mt-2 font-medium">
                        <span>{q.settings?.minLabel || '0 - Not likely at all'}</span>
                        <span>{q.settings?.maxLabel || '10 - Extremely likely'}</span>
                      </div>
                    </div>
                  )}

                  {/* Single Choice */}
                  {q.type === 'single_choice' && (
                    <div className="space-y-2">
                      {q.options?.map((opt: string) => (
                        <label
                          key={opt}
                          className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                            val === opt
                              ? 'border-indigo-500/80 bg-indigo-950/40 text-white font-medium'
                              : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:bg-slate-800/40'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`public_q_${q.id}`}
                            value={opt}
                            checked={val === opt}
                            onChange={() => setAnswer(q.id, opt)}
                            className="text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="text-sm">{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {/* Multiple Choice */}
                  {q.type === 'multiple_choice' && (
                    <div className="space-y-2">
                      {q.options?.map((opt: string) => {
                        const currentVals: string[] = Array.isArray(val) ? val : [];
                        const isChecked = currentVals.includes(opt);
                        return (
                          <label
                            key={opt}
                            className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                              isChecked
                                ? 'border-indigo-500/80 bg-indigo-950/40 text-white font-medium'
                                : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:bg-slate-800/40'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setAnswer(q.id, [...currentVals, opt]);
                                } else {
                                  setAnswer(
                                    q.id,
                                    currentVals.filter((v) => v !== opt)
                                  );
                                }
                              }}
                              className="text-indigo-600 rounded focus:ring-indigo-500"
                            />
                            <span className="text-sm">{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {/* Yes / No */}
                  {q.type === 'yes_no' && (
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setAnswer(q.id, 'yes')}
                        className={`py-3 rounded-xl border font-semibold text-sm transition-all ${
                          val === 'yes'
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnswer(q.id, 'no')}
                        className={`py-3 rounded-xl border font-semibold text-sm transition-all ${
                          val === 'no'
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        No
                      </button>
                    </div>
                  )}

                  {/* Short Text */}
                  {q.type === 'short_text' && (
                    <input
                      type="text"
                      value={val || ''}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                      placeholder={q.settings?.placeholder || 'Your answer...'}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  )}

                  {/* Long Text */}
                  {q.type === 'long_text' && (
                    <textarea
                      value={val || ''}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                      rows={4}
                      placeholder={q.settings?.placeholder || 'Your detailed feedback...'}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  )}

                  {/* Dropdown */}
                  {q.type === 'dropdown' && (
                    <select
                      value={val || ''}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">Select an option...</option>
                      {q.options?.map((opt: string) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}

                  {err && <div className="text-rose-400 text-xs mt-1">{err}</div>}
                </div>
              );
            })}

            <button
              type="submit"
              disabled={submitting}
              style={{ backgroundColor: primaryColor }}
              className="w-full py-3.5 rounded-xl text-white font-bold text-sm shadow-xl hover:opacity-90 transition-all"
            >
              {submitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>
        </div>
      </div>

      {/* Footer Branding */}
      <div className="text-center text-xs text-slate-500 pt-6 flex items-center justify-center gap-1.5">
        <span>Powered by</span>
        <strong className="text-slate-300">FeedbackLab</strong>
        <span>— Universal Feedback Intelligence Platform</span>
      </div>
    </div>
  );
};
