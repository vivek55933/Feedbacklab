import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  Globe,
  Plus,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Search,
} from 'lucide-react';

export const AllowedDomains: React.FC = () => {
  const { currentProject, currentEnvironment } = useApp();
  const [domains, setDomains] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [newDomain, setNewDomain] = useState<string>('');
  const [adding, setAdding] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Test origin validator state
  const [testOrigin, setTestOrigin] = useState<string>('http://localhost:3000');
  const [testResult, setTestResult] = useState<{ allowed: boolean; matchedDomain?: string } | null>(null);

  const fetchDomains = async () => {
    if (!currentProject || !currentEnvironment) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await api.getDomains(currentProject.id, currentEnvironment.id);
      setDomains(data);
    } catch (err) {
      console.error('Failed to load domains:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDomains();
  }, [currentProject?.id, currentEnvironment?.id]);

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomain.trim() || !currentProject || !currentEnvironment) return;

    try {
      setAdding(true);
      setError(null);
      await api.addDomain(currentProject.id, {
        environmentId: currentEnvironment.id,
        domain: newDomain.trim(),
      });
      setNewDomain('');
      await fetchDomains();
    } catch (err: any) {
      setError(err.message || 'Failed to add domain');
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (domainId: string, domainName: string) => {
    if (!window.confirm(`Delete domain "${domainName}" from whitelist? Requests from this origin will be rejected.`)) return;
    try {
      await api.deleteDomain(domainId);
      await fetchDomains();
    } catch (err: any) {
      alert(`Error deleting domain: ${err.message}`);
    }
  };

  const handleTestOrigin = () => {
    const origin = testOrigin.trim().toLowerCase();
    if (!origin) return;

    // Direct in-browser test based on loaded allowed domains
    const matched = domains.find((d) => {
      const conf = d.domain.trim().toLowerCase();
      if (conf === origin) return true;
      if (conf.includes('*')) {
        const base = conf.replace('*', '').replace('://.', '://');
        return origin.includes(base);
      }
      return false;
    });

    setTestResult({
      allowed: Boolean(matched) || domains.length === 0,
      matchedDomain: matched ? matched.domain : undefined,
    });
  };

  return (
    <div className="space-y-8 animate-fadeIn max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight">Allowed Domains Security</h2>
        <p className="text-sm text-slate-400 mt-1">
          Restrict browser SDK initialization to authorized domains for{' '}
          <strong className="text-slate-200">{currentProject?.name}</strong> (
          <span className="text-indigo-400 font-semibold">{currentEnvironment?.name}</span>).
        </p>
      </div>

      {/* Origin Security Explanation Alert */}
      <div className="bg-indigo-950/40 border border-indigo-500/30 rounded-2xl p-5 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
        <div className="text-xs text-indigo-200 leading-relaxed">
          <strong className="text-white block mb-1">Origin Whitelisting Active</strong>
          When an external website initializes `@feedbacklab/web-sdk`, the SDK transmits the current browser
          origin (e.g. <code>http://localhost:3000</code> or <code>https://app.example.com</code>). If the origin
          is not in the whitelist below, the backend safely returns{' '}
          <code className="text-rose-300 font-bold">SDK_ORIGIN_NOT_ALLOWED</code>.
        </div>
      </div>

      {/* Add Domain Form */}
      <div className="glass-panel rounded-2xl p-6 border border-slate-800 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-indigo-400" />
          <span>Add Allowed Domain</span>
        </h3>

        <form onSubmit={handleAddDomain} className="flex gap-3">
          <input
            type="text"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
            placeholder="e.g. http://localhost:3000, https://myapp.com, https://*.example.com"
            className="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 font-mono"
          />
          <button
            type="submit"
            disabled={adding || !newDomain.trim()}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all disabled:opacity-50"
          >
            {adding ? 'Adding...' : 'Add Domain'}
          </button>
        </form>

        {error && (
          <div className="text-rose-400 text-xs flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Allowed Domains List */}
      <div className="glass-panel rounded-2xl overflow-hidden border border-slate-800">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Configured Allowed Domains ({domains.length})
          </h3>
          <button onClick={fetchDomains} className="p-1.5 text-slate-400 hover:text-white rounded-lg">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {domains.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            No domains whitelisted yet. All incoming origins will be permitted until you add specific domains.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {domains.map((d) => (
              <div key={d.id} className="p-4 flex items-center justify-between hover:bg-slate-800/20">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-mono text-sm font-bold text-white">{d.domain}</div>
                    <div className="text-[11px] text-slate-400">
                      Environment: <span className="text-slate-300 font-semibold">{d.environmentName}</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => handleDelete(d.id, d.domain)}
                  className="p-2 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                  title="Remove domain"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Domain Validator Test */}
      <div className="glass-panel rounded-2xl p-6 border border-slate-800 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Search className="w-4 h-4 text-cyan-400" />
          <span>Test Domain Origin Matcher</span>
        </h3>
        <p className="text-xs text-slate-400">
          Enter an origin URL to simulate how the FeedbackLab API will evaluate it.
        </p>

        <div className="flex gap-3">
          <input
            type="text"
            value={testOrigin}
            onChange={(e) => setTestOrigin(e.target.value)}
            placeholder="http://localhost:3000"
            className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
          />
          <button
            onClick={handleTestOrigin}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700"
          >
            Check Origin
          </button>
        </div>

        {testResult !== null && (
          <div
            className={`p-4 rounded-xl border text-xs flex items-center gap-2.5 ${
              testResult.allowed
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {testResult.allowed ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  <strong>ALLOW:</strong> Origin "{testOrigin}" is authorized to initialize SDK.
                </span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  <strong>DENY [SDK_ORIGIN_NOT_ALLOWED]:</strong> Origin "{testOrigin}" is not in the whitelist.
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
