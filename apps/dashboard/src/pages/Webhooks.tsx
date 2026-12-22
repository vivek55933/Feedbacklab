import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  Webhook,
  Plus,
  Trash2,
  Play,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Eye,
  Key,
  Layers,
  Copy,
  Check,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { WebhookEvents } from '@feedbacklab/shared';

export const Webhooks: React.FC = () => {
  const { currentProject, currentEnvironment } = useApp();
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [name, setName] = useState<string>('');
  const [url, setUrl] = useState<string>('');
  const [secret, setSecret] = useState<string>('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    WebhookEvents.FEEDBACK_SUBMITTED,
    WebhookEvents.SESSION_STARTED,
  ]);
  const [creating, setCreating] = useState<boolean>(false);

  // Delivery logs state
  const [selectedWebhook, setSelectedWebhook] = useState<any | null>(null);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<any | null>(null);
  const [testing, setTesting] = useState<boolean>(false);
  const [copiedSecretId, setCopiedSecretId] = useState<string | null>(null);

  const fetchWebhooks = async () => {
    if (!currentProject || !currentEnvironment) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await api.getWebhooks(currentProject.id, currentEnvironment.id);
      setWebhooks(data);
    } catch (err) {
      console.error('Failed to load webhooks:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWebhooks();
  }, [currentProject?.id, currentEnvironment?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProject || !currentEnvironment || !url.trim() || !name.trim()) return;

    try {
      setCreating(true);
      await api.createWebhook(currentProject.id, {
        environmentId: currentEnvironment.id,
        name: name.trim(),
        url: url.trim(),
        secret: secret.trim() || undefined,
        events: selectedEvents,
      });
      setIsCreateOpen(false);
      setName('');
      setUrl('');
      setSecret('');
      await fetchWebhooks();
    } catch (err: any) {
      alert(`Error creating webhook: ${err.message}`);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (webhookId: string, webhookName: string) => {
    if (!window.confirm(`Delete webhook "${webhookName}"?`)) return;
    try {
      await api.deleteWebhook(webhookId);
      await fetchWebhooks();
    } catch (err: any) {
      alert(`Error deleting webhook: ${err.message}`);
    }
  };

  const handleTestWebhook = async (webhookId: string) => {
    try {
      setTesting(true);
      const result = await api.testWebhook(webhookId);
      setTestResult(result);
      if (selectedWebhook?.id === webhookId) {
        await loadDeliveries(webhookId);
      }
    } catch (err: any) {
      alert(`Test webhook error: ${err.message}`);
    } finally {
      setTesting(false);
    }
  };

  const loadDeliveries = async (webhookId: string) => {
    try {
      setLogsLoading(true);
      const logs = await api.getWebhookDeliveries(webhookId);
      setDeliveries(logs);
    } catch (err) {
      console.error('Failed to load deliveries:', err);
    } finally {
      setLogsLoading(false);
    }
  };

  const openDeliveryModal = async (webhook: any) => {
    setSelectedWebhook(webhook);
    await loadDeliveries(webhook.id);
  };

  const copySecret = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSecretId(id);
    setTimeout(() => setCopiedSecretId(null), 2000);
  };

  return (
    <div className="space-y-8 animate-fadeIn max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Webhooks &amp; Event Delivery</h2>
          <p className="text-sm text-slate-400 mt-1">
            Dispatch HTTP POST webhooks signed with HMAC SHA-256 (<code>X-FeedbackLab-Signature</code>) whenever feedback is submitted.
          </p>
        </div>
        <button
          onClick={() => setIsCreateOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-lg shadow-indigo-500/25 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Add Webhook</span>
        </button>
      </div>

      {/* Webhooks List */}
      {loading ? (
        <div className="flex items-center justify-center h-64 text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mr-2 text-indigo-400" />
          <span>Loading webhooks...</span>
        </div>
      ) : webhooks.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center max-w-md mx-auto">
          <Webhook className="w-10 h-10 text-slate-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white">No webhooks configured</h3>
          <p className="text-xs text-slate-400 mt-1">
            Connect FeedbackLab to Slack, Zapier, Discord, or your internal API backend.
          </p>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="mt-5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Webhook</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {webhooks.map((w) => (
            <div key={w.id} className="glass-panel rounded-2xl p-5 border border-slate-800 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white">{w.name}</h3>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-bold border border-emerald-500/20">
                      ACTIVE
                    </span>
                  </div>
                  <div className="font-mono text-xs text-indigo-300 mt-1">{w.url}</div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleTestWebhook(w.id)}
                    disabled={testing}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors"
                  >
                    <Play className="w-3 h-3 text-emerald-400" />
                    <span>Test Ping</span>
                  </button>
                  <button
                    onClick={() => openDeliveryModal(w)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors"
                  >
                    <Clock className="w-3 h-3 text-indigo-400" />
                    <span>Logs ({w.deliveriesCount})</span>
                  </button>
                  <button
                    onClick={() => handleDelete(w.id, w.name)}
                    className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Secret and Subscribed events */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">HMAC Secret:</span>
                  <code className="bg-slate-900 px-2 py-0.5 rounded text-slate-300 font-mono text-[11px]">
                    {w.secret ? `${w.secret.slice(0, 10)}...` : 'whsec_...'}
                  </code>
                  <button
                    onClick={() => copySecret(w.secret, w.id)}
                    className="p-1 text-slate-400 hover:text-white"
                  >
                    {copiedSecretId === w.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Events:</span>
                  {w.events?.map((e: string) => (
                    <span key={e} className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px] text-slate-300 font-mono">
                      {e}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Webhook Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create Endpoint Webhook">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Webhook Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Production Slack Alert"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 font-medium"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Endpoint URL (HTTPS) *</label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://api.yourdomain.com/webhooks/feedback"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 font-mono text-xs"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
              Custom Secret Key (optional)
            </label>
            <input
              type="text"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Auto-generated if left blank"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
              Subscribed Event Types
            </label>
            <div className="space-y-2">
              {[
                { id: WebhookEvents.FEEDBACK_SUBMITTED, label: 'feedback.submitted (Full response payload)' },
                { id: WebhookEvents.SESSION_STARTED, label: 'session.started (New user session)' },
                { id: WebhookEvents.EVENT_RECEIVED, label: 'event.received (Telemetry events)' },
                { id: WebhookEvents.FORM_UPDATED, label: 'form.updated (Form schema change)' },
              ].map((ev) => (
                <label key={ev.id} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedEvents.includes(ev.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedEvents([...selectedEvents, ev.id]);
                      } else {
                        setSelectedEvents(selectedEvents.filter((item) => item !== ev.id));
                      }
                    }}
                    className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>{ev.label}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={creating || !name || !url}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all shadow-lg shadow-indigo-500/25"
          >
            {creating ? 'Creating...' : 'Create Webhook'}
          </button>
        </form>
      </Modal>

      {/* Delivery Logs Modal */}
      <Modal
        isOpen={Boolean(selectedWebhook)}
        onClose={() => setSelectedWebhook(null)}
        title={`Delivery Logs: ${selectedWebhook?.name || ''}`}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-2">
            <span>Target: <strong className="text-slate-200">{selectedWebhook?.url}</strong></span>
            <button
              onClick={() => loadDeliveries(selectedWebhook.id)}
              className="text-indigo-400 hover:text-indigo-300 font-semibold"
            >
              Refresh Logs
            </button>
          </div>

          {logsLoading ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin mr-2 text-indigo-400" />
              <span>Loading delivery logs...</span>
            </div>
          ) : deliveries.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400 font-mono">
              No delivery attempts recorded yet for this webhook.
            </div>
          ) : (
            <div className="divide-y divide-slate-800 max-h-96 overflow-y-auto">
              {deliveries.map((d) => (
                <div key={d.id} className="py-3 flex items-start justify-between text-xs font-mono">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          d.status === 'success' ? 'bg-emerald-400' : 'bg-rose-400'
                        }`}
                      />
                      <strong className="text-slate-200">{d.eventType}</strong>
                      <span className="text-slate-500">[{d.statusCode || 'ERR'}]</span>
                      <span className="text-slate-500">{d.durationMs}ms</span>
                    </div>
                    {d.error && <div className="text-rose-400 text-[11px] mt-1">{d.error}</div>}
                  </div>
                  <span className="text-slate-500 text-[10px]">
                    {new Date(d.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
