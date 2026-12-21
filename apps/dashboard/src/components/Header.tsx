import React from 'react';
import { useApp } from '../context/AppContext';
import { Layers, ChevronDown, Radio, ExternalLink } from 'lucide-react';

export const Header: React.FC = () => {
  const {
    projects,
    currentProject,
    currentEnvironment,
    selectProject,
    selectEnvironment,
    setCreateProjectModalOpen,
  } = useApp();

  const envColors: Record<string, string> = {
    development: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    testing: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    production: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  };

  return (
    <header className="min-h-16 py-2 border-b border-slate-800/80 bg-[#0d1322]/80 backdrop-blur-md px-4 md:px-6 flex flex-wrap items-center justify-between gap-3 shrink-0 select-none z-10">
      {/* Project & Environment Selectors */}
      <div className="flex items-center gap-4">
        {/* Project Selector */}
        <div className="relative flex items-center">
          <Layers className="w-4 h-4 text-indigo-400 mr-2" />
          <select
            value={currentProject?.id || ''}
            onChange={(e) => {
              if (e.target.value === '__new__') {
                setCreateProjectModalOpen(true);
              } else {
                selectProject(e.target.value);
              }
            }}
            className="bg-slate-800/80 text-white font-semibold text-sm rounded-xl pl-3 pr-8 py-1.5 border border-slate-700/60 focus:outline-none focus:border-indigo-500 appearance-none cursor-pointer"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="__new__">+ Create New Project...</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
        </div>

        {/* Divider */}
        <div className="h-5 w-px bg-slate-800"></div>

        {/* Environment Tabs */}
        <div className="flex items-center bg-slate-900/90 p-1 rounded-xl border border-slate-800">
          {currentProject?.environments.map((env) => {
            const isSelected = currentEnvironment?.slug === env.slug;
            return (
              <button
                key={env.id}
                onClick={() => selectEnvironment(env.slug)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  isSelected
                    ? envColors[env.slug] || 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {env.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Side: Live Telemetry Indicator & Org Details */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot"></span>
          <span>SDK Ingestion Active</span>
        </div>

        <div className="text-right">
          <div className="text-xs font-bold text-slate-200">
            {currentProject?.organization?.name || 'Acme Technologies'}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Org: {currentProject?.organization?.id ? currentProject.organization.id.slice(0, 8) : 'org_main'}
          </div>
        </div>
      </div>
    </header>
  );
};
