import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import FeedbackLab from '@feedbacklab/web-sdk';
import {
  PlayCircle,
  Terminal,
  Layers,
  Send,
  UserCheck,
  Activity,
  FileText,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';

interface ConsoleLog {
  id: string;
  time: string;
  type: 'info' | 'success' | 'warn' | 'error';
  message: string;
  data?: any;
}

export const SdkPlayground: React.FC = () => {
  const { currentProject, currentEnvironment } = useApp();
  const [keys, setKeys] = useState<any[]>([]);
  const [forms, setForms] = useState<any[]>([]);
  const [publishableKey, setPublishableKey] = useState<string>('');
  const [sdkStatus, setSdkStatus] = useState<any>(FeedbackLab.getStatus());
  const [logs, setLogs] = useState<ConsoleLog[]>([]);

  // Form trigger inputs
  const [selectedFormSlug, setSelectedFormSlug] = useState<string>('');
  const [contextInput, setContextInput] = useState<string>('{\n  "page": "/checkout",\n  "plan": "Enterprise"\n}');

  // Identify inputs
  const [identifyUserId, setIdentifyUserId] = useState<string>('usr_demo_882');
  const [traitsInput, setTraitsInput] = useState<string>('{\n  "plan": "Pro",\n  "role": "Founder"\n}');

  // Custom event inputs
  const [customEventName, setCustomEventName] = useState<string>('upgrade_clicked');
  const [eventPropsInput, setEventPropsInput] = useState<string>('{\n  "tier": "enterprise",\n  "source": "pricing_table"\n}');

  const addLog = (type: ConsoleLog['type'], message: string, data?: any) => {
    const newLog: ConsoleLog = {
      id: Math.random().toString(36).substring(2, 9),
      time: new Date().toLocaleTimeString(),
      type,
      message,
      data,
    };
    setLogs((prev) => [newLog, ...prev]);
  };

  const loadProjectData = async () => {
    if (!currentProject || !currentEnvironment) return;
    try {
      const [keysData, formsData] = await Promise.all([
        api.getKeys(currentProject.id, currentEnvironment.id),
        api.getForms(currentProject.id, currentEnvironment.id),
      ]);
      setKeys(keysData);
      setForms(formsData);

      const pubKey = keysData.find((k: any) => k.keyType === 'publishable')?.key;
      if (pubKey) {
        setPublishableKey(pubKey);
      }
      if (formsData.length > 0) {
        setSelectedFormSlug(formsData[0].slug || formsData[0].id);
      }
    } catch (err) {
      console.error('Error loading playground data:', err);
    }
  };

  useEffect(() => {
    loadProjectData();
  }, [currentProject?.id, currentEnvironment?.id]);

  const handleInitSdk = async () => {
    if (!publishableKey) {
      addLog('error', 'Please enter or select a valid Publishable Key.');
      return;
    }

    addLog('info', `FeedbackLab.init("${publishableKey.substring(0, 14)}...", { debug: true })`);
    const result = await FeedbackLab.init(publishableKey, {
      debug: true,
      apiHost: window.location.origin, // Connect through proxy
    });

    setSdkStatus(FeedbackLab.getStatus());

    if (result.connected) {
      addLog('success', 'SDK connected successfully to FeedbackLab API!', result);
    } else {
      addLog('error', `Connection failed: ${result.error}`, result);
    }
  };

  const handleStartSession = async () => {
    addLog('info', 'FeedbackLab.startSession()');
    const sessionId = await FeedbackLab.startSession();
    setSdkStatus(FeedbackLab.getStatus());

    if (sessionId) {
      addLog('success', `Session started with ID: ${sessionId}`);
    } else {
      addLog('error', 'Failed to start session. Check console/logs.');
    }
  };

  const handleIdentify = async () => {
    let traits = {};
    try {
      traits = JSON.parse(traitsInput);
    } catch {
      addLog('error', 'Invalid JSON traits format');
      return;
    }

    addLog('info', `FeedbackLab.identify("${identifyUserId}", traits)`, traits);
    const success = await FeedbackLab.identify(identifyUserId, traits);
    setSdkStatus(FeedbackLab.getStatus());

    if (success) {
      addLog('success', `User identified: ${identifyUserId}`);
    } else {
      addLog('error', 'Failed to identify user');
    }
  };

  const handleTrackEvent = async () => {
    let props = {};
    try {
      props = JSON.parse(eventPropsInput);
    } catch {
      addLog('error', 'Invalid JSON event properties');
      return;
    }

    addLog('info', `FeedbackLab.track("${customEventName}", properties)`, props);
    const success = await FeedbackLab.track(customEventName, props);
    setSdkStatus(FeedbackLab.getStatus());

    if (success) {
      addLog('success', `Event "${customEventName}" ingested into FeedbackLab`);
    } else {
      addLog('error', `Failed to track event "${customEventName}"`);
    }
  };

  const handleShowForm = async () => {
    let context = {};
    try {
      context = JSON.parse(contextInput);
    } catch {
      addLog('error', 'Invalid JSON context format');
      return;
    }

    addLog('info', `FeedbackLab.showForm("${selectedFormSlug}", context)`, context);
    const success = await FeedbackLab.showForm(selectedFormSlug, context);
    setSdkStatus(FeedbackLab.getStatus());

    if (success) {
      addLog('success', `In-App Feedback Form "${selectedFormSlug}" rendered on screen`);
    } else {
      addLog('error', `Failed to display form "${selectedFormSlug}"`);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-white tracking-tight">SDK Playground &amp; Studio</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 text-xs font-bold border border-cyan-500/20">
              v{FeedbackLab.version}
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Test the real `@feedbacklab/web-sdk` methods directly against your active database and endpoints.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
              sdkStatus.connected
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                sdkStatus.connected ? 'bg-emerald-400 pulse-dot' : 'bg-slate-500'
              }`}
            />
            <span>{sdkStatus.connected ? 'SDK Connected' : 'SDK Not Connected'}</span>
          </div>
        </div>
      </div>

      {/* Grid: Interactive Actions & Live Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: SDK Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Step 1: SDK Initialization */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span className="w-5 h-5 rounded-lg bg-indigo-500/20 text-indigo-400 text-xs font-bold flex items-center justify-center">
                  1
                </span>
                <span>Initialize SDK &amp; Connect Key</span>
              </h3>
              <span className="text-[11px] font-mono text-slate-400">FeedbackLab.init()</span>
            </div>

            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={publishableKey}
                  onChange={(e) => setPublishableKey(e.target.value)}
                  placeholder="pk_dev_..."
                  className="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-3.5 py-2 text-xs text-indigo-300 font-mono focus:outline-none focus:border-indigo-500"
                />
                <button
                  onClick={handleInitSdk}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md shadow-indigo-500/20"
                >
                  Init SDK
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono pt-1">
                <span>Origin: <strong className="text-slate-200">{window.location.origin}</strong></span>
                <span>Env: <strong className="text-indigo-300">{currentEnvironment?.name}</strong></span>
              </div>
            </div>
          </div>

          {/* Step 2: Start Session & Identify */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span className="w-5 h-5 rounded-lg bg-indigo-500/20 text-indigo-400 text-xs font-bold flex items-center justify-center">
                  2
                </span>
                <span>User Session &amp; Identity</span>
              </h3>
              <button
                onClick={handleStartSession}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700"
              >
                + Start Session
              </button>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  User ID (External Identity)
                </label>
                <input
                  type="text"
                  value={identifyUserId}
                  onChange={(e) => setIdentifyUserId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  User Traits (JSON)
                </label>
                <textarea
                  value={traitsInput}
                  onChange={(e) => setTraitsInput(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-indigo-200 font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>

              <button
                onClick={handleIdentify}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center justify-center gap-2"
              >
                <UserCheck className="w-3.5 h-3.5 text-indigo-400" />
                <span>FeedbackLab.identify()</span>
              </button>
            </div>
          </div>

          {/* Step 3: Track Custom Events */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span className="w-5 h-5 rounded-lg bg-indigo-500/20 text-indigo-400 text-xs font-bold flex items-center justify-center">
                  3
                </span>
                <span>Track Custom Events</span>
              </h3>
              <span className="text-[11px] font-mono text-slate-400">FeedbackLab.track()</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Event Name
                </label>
                <input
                  type="text"
                  value={customEventName}
                  onChange={(e) => setCustomEventName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Properties (JSON)
                </label>
                <textarea
                  value={eventPropsInput}
                  onChange={(e) => setEventPropsInput(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-indigo-200 font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              onClick={handleTrackEvent}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center justify-center gap-2"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span>Send Event Telemetry</span>
            </button>
          </div>

          {/* Step 4: Show Form Widget */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span className="w-5 h-5 rounded-lg bg-indigo-500/20 text-indigo-400 text-xs font-bold flex items-center justify-center">
                  4
                </span>
                <span>Trigger In-App Feedback Form</span>
              </h3>
              <span className="text-[11px] font-mono text-slate-400">FeedbackLab.showForm()</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Target Form
                </label>
                <select
                  value={selectedFormSlug}
                  onChange={(e) => setSelectedFormSlug(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  {forms.map((f) => (
                    <option key={f.id} value={f.slug || f.id}>
                      {f.name} ({f.slug})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase mb-1">
                  Form Context (JSON)
                </label>
                <textarea
                  value={contextInput}
                  onChange={(e) => setContextInput(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-cyan-300 font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              onClick={handleShowForm}
              className="w-full py-2.5 bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-500/20 transition-all flex items-center justify-center gap-2"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Trigger FeedbackLab.showForm()</span>
            </button>
          </div>
        </div>

        {/* Right Column: Live Diagnostic Console & State (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* SDK State Inspector */}
          <div className="glass-panel rounded-2xl p-5 space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-2">
              <span className="font-bold uppercase tracking-wider text-[11px]">SDK Internal State</span>
              <button
                onClick={() => setSdkStatus(FeedbackLab.getStatus())}
                className="hover:text-white"
                title="Refresh Status"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">initialized:</span>
                <span className={sdkStatus.initialized ? 'text-emerald-400' : 'text-slate-400'}>
                  {String(sdkStatus.initialized)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">connected:</span>
                <span className={sdkStatus.connected ? 'text-emerald-400' : 'text-rose-400'}>
                  {String(sdkStatus.connected)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">sessionId:</span>
                <span className="text-indigo-300 truncate max-w-[170px]">
                  {sdkStatus.sessionId || 'null'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">anonymousId:</span>
                <span className="text-slate-300 truncate max-w-[170px]">
                  {sdkStatus.anonymousId || 'null'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">userId:</span>
                <span className="text-slate-300 truncate max-w-[170px]">
                  {sdkStatus.userId || 'null'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">lastEvent:</span>
                <span className="text-cyan-300 font-bold">{sdkStatus.lastEvent || 'null'}</span>
              </div>
              {sdkStatus.lastError && (
                <div className="pt-1 text-rose-400 text-[10px] leading-tight">
                  error: {sdkStatus.lastError}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Console Stream */}
          <div className="glass-panel rounded-2xl overflow-hidden border border-slate-800">
            <div className="p-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs font-mono text-slate-400">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-cyan-400" />
                <span>STUDIO_CONSOLE</span>
              </div>
              <button
                onClick={() => setLogs([])}
                className="text-[10px] hover:text-white underline"
              >
                Clear
              </button>
            </div>

            <div className="p-3 bg-slate-950 font-mono text-xs max-h-[420px] overflow-y-auto space-y-2">
              {logs.length === 0 ? (
                <div className="text-slate-600 text-[11px] text-center py-12">
                  No interactions logged yet. Click any SDK action on the left to start.
                </div>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="leading-snug">
                    <div className="flex items-baseline gap-2">
                      <span className="text-slate-600 text-[10px]">{l.time}</span>
                      <span
                        className={`text-[11px] ${
                          l.type === 'success'
                            ? 'text-emerald-400'
                            : l.type === 'error'
                            ? 'text-rose-400'
                            : l.type === 'warn'
                            ? 'text-amber-400'
                            : 'text-cyan-300'
                        }`}
                      >
                        {l.message}
                      </span>
                    </div>
                    {l.data && (
                      <pre className="text-[10px] text-slate-400 pl-4 pt-0.5 overflow-x-auto">
                        {JSON.stringify(l.data, null, 2)}
                      </pre>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
