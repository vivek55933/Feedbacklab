import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  BarChart3,
  FileText,
  MessageSquare,
  Activity,
  Code2,
  Globe,
  Webhook,
  PlayCircle,
  Plus,
  Sparkles,
  Radar,
  Menu,
  X,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { activeTab, setActiveTab, setCreateProjectModalOpen } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const coreItems = [
    { id: 'overview', label: 'Overview & Analytics', icon: BarChart3 },
    { id: 'forms', label: 'Feedback Forms', icon: FileText },
    { id: 'responses', label: 'Responses & Answers', icon: MessageSquare },
    { id: 'live-events', label: 'Live Ingestion Console', icon: Activity, badge: 'LIVE' },
  ];

  const intelligenceItems = [
    { id: 'silent-users-intelligence', label: 'Silent Users Intelligence', icon: Radar, badge: 'AI' },
  ];

  const devItems = [
    { id: 'sdk-setup', label: 'SDK Setup & Keys', icon: Code2 },
    { id: 'allowed-domains', label: 'Allowed Domains', icon: Globe },
    { id: 'webhooks', label: 'Webhooks & Logs', icon: Webhook },
    { id: 'sdk-playground', label: 'SDK Playground', icon: PlayCircle, highlight: true },
  ];

  const handleSelect = (id: string) => {
    setActiveTab(id);
    setMobileOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand Logo */}
      <div className="px-6 py-5 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-white text-base tracking-tight flex items-center gap-1.5">
              Feedback<span className="text-indigo-400">Lab</span>
            </h1>
            <p className="text-[11px] text-slate-400 uppercase tracking-widest font-semibold">
              SDK &amp; Intelligence
            </p>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <div className="px-3 py-4 flex-1 space-y-1 overflow-y-auto">
        <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Core Platform
        </div>
        {coreItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-indigo-600/15 text-indigo-300 border border-indigo-500/30 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>
              {item.badge && (
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full border flex items-center gap-1 ${
                    item.badge === 'LIVE'
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                      : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                  }`}
                >
                  {item.badge === 'LIVE' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 pulse-dot"></span>
                  )}
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-4 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          AI &amp; Intelligence
        </div>
        {intelligenceItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-[#3b82f6] text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-teal-400'}`} />
                <span className="truncate">{item.label}</span>
              </div>
              {item.badge && !isActive && (
                <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-teal-500/15 text-teal-300 border border-teal-500/30 uppercase shrink-0">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-4 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Developer &amp; Integration
        </div>
        {devItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-indigo-600/15 text-indigo-300 border border-indigo-500/30 shadow-sm'
                  : item.highlight
                  ? 'text-cyan-300 bg-cyan-950/20 hover:bg-cyan-950/40 border border-cyan-800/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-400' : item.highlight ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>
              {item.highlight && !isActive && (
                <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-cyan-500/20 text-cyan-300 uppercase">
                  Studio
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Footer / Create Project */}
      <div className="p-4 border-t border-slate-800/80 bg-slate-900/30">
        <button
          onClick={() => {
            setCreateProjectModalOpen(true);
            setMobileOpen(false);
          }}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700/80 text-slate-200 text-xs font-semibold border border-slate-700/60 transition-colors"
        >
          <Plus className="w-3.5 h-3.5 text-indigo-400" />
          <span>New Project</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile floating menu trigger */}
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed bottom-4 left-4 z-40 p-3 rounded-full bg-[#3b82f6] text-white shadow-lg shadow-blue-900/40 border border-blue-400/30"
        aria-label="Open navigation menu"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 bg-[#0d1322] border-r border-slate-800/80 h-full z-10 select-none">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#0d1322] border-r border-slate-800/80 flex-col shrink-0 h-screen select-none">
        {renderSidebarContent()}
      </aside>
    </>
  );
};
