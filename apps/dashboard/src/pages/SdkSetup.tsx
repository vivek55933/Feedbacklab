import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  Code2,
  Key,
  Copy,
  Check,
  ShieldCheck,
  Plus,
  Terminal,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { Modal } from '../components/Modal';

export const SdkSetup: React.FC = () => {
  const { currentProject, currentEnvironment, setActiveTab } = useApp();
  const [keys, setKeys] = useState<any[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<'html' | 'react' | 'vue' | 'nextjs'>('react');
  const [isKeyModalOpen, setIsKeyModalOpen] = useState<boolean>(false);
  const [newKeyType, setNewKeyType] = useState<'publishable' | 'secret'>('publishable');
  const [newKeyName, setNewKeyName] = useState<string>('');
  const [creatingKey, setCreatingKey] = useState<boolean>(false);

  const fetchKeys = async () => {
    if (!currentProject || !currentEnvironment) return;
    try {
      const data = await api.getKeys(currentProject.id, currentEnvironment.id);
      setKeys(data);
    } catch (err) {
      console.error('Failed to load SDK keys:', err);
    }
  };

  useEffect(() => {
    fetchKeys();
  }, [currentProject?.id, currentEnvironment?.id]);

  const activePublishableKey =
    keys.find((k) => k.keyType === 'publishable')?.key || `pk_${currentEnvironment?.slug || 'dev'}_example_key`;

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCreateKey = async () => {
    if (!currentProject || !currentEnvironment) return;
    try {
      setCreatingKey(true);
      await api.createKey(currentProject.id, {
        environmentId: currentEnvironment.id,
        keyType: newKeyType,
        name: newKeyName || `${currentEnvironment.name} ${newKeyType} key`,
      });
      setIsKeyModalOpen(false);
      setNewKeyName('');
      await fetchKeys();
    } catch (err: any) {
      alert(`Error creating key: ${err.message}`);
    } finally {
      setCreatingKey(false);
    }
  };

  const codeSnippets = {
    react: `// 1. Install local or npm package
// npm install @feedbacklab/web-sdk

import React, { useEffect } from "react";
import FeedbackLab from "@feedbacklab/web-sdk";

export function App() {
  useEffect(() => {
    // Initialize SDK with your Environment Publishable Key
    FeedbackLab.init("${activePublishableKey}", {
      debug: true, // Output debug logs in development
    });

    // Start user session
    FeedbackLab.startSession();

    // Optionally identify logged-in user
    FeedbackLab.identify("user_123", {
      plan: "pro",
      role: "admin",
    });

    // Track initial page view event
    FeedbackLab.track("page_viewed", {
      path: window.location.pathname,
    });
  }, []);

  const openFeedback = () => {
    // Show in-app feedback form with custom metadata context
    FeedbackLab.showForm("website-feedback", {
      feature: "dashboard_v2",
      page: "analytics",
    });
  };

  return (
    <div>
      <button onClick={openFeedback}>
        Give Feedback
      </button>
    </div>
  );
}`,
    html: `<!-- Include SDK via script module -->
<script type="module">
  import FeedbackLab from "https://unpkg.com/@feedbacklab/web-sdk@1.0.0/dist/feedbacklab.global.js";

  // Initialize
  await FeedbackLab.init("${activePublishableKey}");

  // Track session and event
  FeedbackLab.startSession();
  FeedbackLab.track("landing_page_viewed");

  // Trigger form on button click
  document.getElementById("feedback-btn").addEventListener("click", () => {
    FeedbackLab.showForm("website-feedback");
  });
</script>`,
    nextjs: `// app/layout.tsx or components/FeedbackProvider.tsx
"use client";

import { useEffect } from "react";
import FeedbackLab from "@feedbacklab/web-sdk";

export default function FeedbackProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    FeedbackLab.init(process.env.NEXT_PUBLIC_FEEDBACKLAB_KEY || "${activePublishableKey}");
    FeedbackLab.startSession();
  }, []);

  return <>{children}</>;
}`,
    vue: `<script setup>
import { onMounted } from 'vue';
import FeedbackLab from '@feedbacklab/web-sdk';

onMounted(async () => {
  await FeedbackLab.init('${activePublishableKey}');
  FeedbackLab.startSession();
  FeedbackLab.track('vue_app_mounted');
});

const openFeedback = () => {
  FeedbackLab.showForm('website-feedback');
};
</script>

<template>
  <button @click="openFeedback">Feedback</button>
</template>`,
  };

  return (
    <div className="space-y-8 animate-fadeIn max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight">SDK Integration &amp; API Keys</h2>
        <p className="text-sm text-slate-400 mt-1">
          Connect any web application, SaaS frontend, or mobile web experience using `@feedbacklab/web-sdk`.
        </p>
      </div>

      {/* Quick Setup Wizard Steps */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { step: '01', title: 'Install SDK', desc: 'npm install @feedbacklab/web-sdk' },
          { step: '02', title: 'Add Domain', desc: 'Whitelist website in Allowed Domains' },
          { step: '03', title: 'Initialize', desc: 'FeedbackLab.init("pk_...")' },
          { step: '04', title: 'Collect Feedback', desc: 'FeedbackLab.showForm("form_id")' },
        ].map((s, idx) => (
          <div key={idx} className="glass-panel rounded-2xl p-4 border border-slate-800">
            <div className="text-indigo-400 font-mono text-xs font-bold">{s.step}</div>
            <div className="text-sm font-bold text-white mt-1">{s.title}</div>
            <div className="text-xs text-slate-400 mt-0.5">{s.desc}</div>
          </div>
        ))}
      </div>

      {/* Code Snippets Section */}
      <div className="glass-panel rounded-2xl overflow-hidden border border-slate-800">
        <div className="p-4 bg-slate-950 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-indigo-400" />
            <span className="text-xs font-bold text-slate-200">Integration Examples</span>
          </div>

          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            {(['react', 'nextjs', 'vue', 'html'] as const).map((lang) => (
              <button
                key={lang}
                onClick={() => setSelectedLanguage(lang)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  selectedLanguage === lang
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {lang === 'nextjs' ? 'Next.js' : lang.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="relative p-5 bg-[#0b0f19]">
          <button
            onClick={() => copyToClipboard(codeSnippets[selectedLanguage], 'code_snippet')}
            className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition-colors"
          >
            {copiedKey === 'code_snippet' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Code</span>
              </>
            )}
          </button>
          <pre className="font-mono text-xs text-indigo-200 overflow-x-auto leading-relaxed pt-2">
            {codeSnippets[selectedLanguage]}
          </pre>
        </div>
      </div>

      {/* API Keys Table */}
      <div className="glass-panel rounded-2xl overflow-hidden border border-slate-800">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Key className="w-4 h-4 text-amber-400" />
              <span>Project SDK Keys ({currentEnvironment?.name})</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Publishable keys are safe for client-side JavaScript. Secret keys are strictly server-side.
            </p>
          </div>
          <button
            onClick={() => setIsKeyModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-indigo-400" />
            <span>Generate New Key</span>
          </button>
        </div>

        <div className="divide-y divide-slate-800/60">
          {keys.map((k) => (
            <div key={k.id} className="p-4 flex items-center justify-between hover:bg-slate-800/20">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white text-sm">{k.name}</span>
                  <span
                    className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                      k.keyType === 'publishable'
                        ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                        : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                    }`}
                  >
                    {k.keyType}
                  </span>
                </div>
                <div className="text-xs font-mono text-slate-400">
                  {k.key}
                </div>
              </div>

              <button
                onClick={() => copyToClipboard(k.key, k.id)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors"
              >
                {copiedKey === k.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* New Key Modal */}
      <Modal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        title="Generate New SDK Key"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Key Name</label>
            <input
              type="text"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="e.g. Staging Browser Key"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Key Type</label>
            <select
              value={newKeyType}
              onChange={(e: any) => setNewKeyType(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="publishable">Publishable Key (Browser / Client-side)</option>
              <option value="secret">Secret Key (Backend server only)</option>
            </select>
          </div>

          <button
            onClick={handleCreateKey}
            disabled={creatingKey}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-colors"
          >
            {creatingKey ? 'Generating...' : 'Generate Key'}
          </button>
        </div>
      </Modal>
    </div>
  );
};
