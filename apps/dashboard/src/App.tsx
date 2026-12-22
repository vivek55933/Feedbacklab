import React, { useState } from 'react';
import { useApp, AppProvider } from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Overview } from './pages/Overview';
import { Forms } from './pages/Forms';
import { Responses } from './pages/Responses';
import { LiveEvents } from './pages/LiveEvents';
import { SdkSetup } from './pages/SdkSetup';
import { AllowedDomains } from './pages/AllowedDomains';
import { Webhooks } from './pages/Webhooks';
import { SdkPlayground } from './pages/SdkPlayground';
import { PublicFormView } from './pages/PublicFormView';
import { Modal } from './components/Modal';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { api } from './lib/api';

function DashboardContent() {
  const {
    activeTab,
    createProjectModalOpen,
    setCreateProjectModalOpen,
    refreshProjects,
    selectProject,
    loadError,
  } = useApp();

  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // Check if current URL path is a public share URL (e.g. /s/:shareId)
  const path = window.location.pathname;
  if (path.startsWith('/s/')) {
    const shareId = path.replace('/s/', '').split('/')[0];
    return <PublicFormView shareId={shareId} />;
  }

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;

    try {
      setCreating(true);
      const created = await api.createProject({
        name: newProjectName.trim(),
        description: newProjectDesc.trim() || undefined,
      });
      setCreateProjectModalOpen(false);
      setNewProjectName('');
      setNewProjectDesc('');
      await refreshProjects();
      if (created?.id) {
        selectProject(created.id);
      }
    } catch (err: any) {
      alert(`Failed to create project: ${err.message}`);
    } finally {
      setCreating(false);
    }
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'overview':
        return <Overview />;
      case 'forms':
        return <Forms />;
      case 'responses':
        return <Responses />;
      case 'live-events':
        return <LiveEvents />;
      case 'sdk-setup':
        return <SdkSetup />;
      case 'allowed-domains':
        return <AllowedDomains />;
      case 'webhooks':
        return <Webhooks />;
      case 'sdk-playground':
        return <SdkPlayground />;
      default:
        return <Overview />;
    }
  };

  return (
    <div className="flex h-screen bg-[#090d16] text-slate-100 overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-8">
          {loadError && (
            <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start justify-between gap-4 animate-fadeIn">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-amber-200">Backend API Disconnected</h4>
                  <p className="text-xs text-amber-300/90 mt-0.5">
                    {loadError}
                  </p>
                  <p className="text-xs text-slate-300 mt-2 font-mono bg-slate-900/90 px-3 py-1.5 rounded-lg border border-slate-800">
                    To start API & Dashboard together: <span className="text-emerald-400 font-semibold">npm run dev</span> (or start API alone: <span className="text-emerald-400 font-semibold">npm run dev:api</span>)
                  </p>
                </div>
              </div>
              <button
                onClick={() => refreshProjects()}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition-all shrink-0 border border-amber-500/30"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Connection</span>
              </button>
            </div>
          )}
          {renderActiveTab()}
        </main>
      </div>

      {/* Global Create Project Modal */}
      <Modal
        isOpen={createProjectModalOpen}
        onClose={() => setCreateProjectModalOpen(false)}
        title="Create New Feedback Project"
      >
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
              Project Name *
            </label>
            <input
              type="text"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="e.g. Acme Mobile App, Acme Customer Portal"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 font-medium"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
              Description (optional)
            </label>
            <textarea
              value={newProjectDesc}
              onChange={(e) => setNewProjectDesc(e.target.value)}
              rows={2}
              placeholder="Brief description of this application or website..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="bg-slate-900/50 p-3 rounded-xl border border-slate-800 text-xs text-slate-400">
            Automatically provisions <strong>Development</strong>, <strong>Testing</strong>, and{' '}
            <strong>Production</strong> environments with unique SDK keys and localhost whitelists.
          </div>

          <button
            type="submit"
            disabled={creating || !newProjectName.trim()}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all shadow-lg shadow-indigo-500/25 disabled:opacity-50"
          >
            {creating ? 'Creating Project...' : 'Create Project'}
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <DashboardContent />
    </AppProvider>
  );
}
