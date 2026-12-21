import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../lib/api';

export interface Environment {
  id: string;
  projectId: string;
  name: string;
  slug: string;
  sdkKeys?: any[];
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  description?: string;
  environments: Environment[];
  organization?: { id: string; name: string };
}

interface AppContextType {
  projects: Project[];
  currentProject: Project | null;
  currentEnvironment: Environment | null;
  isLoading: boolean;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  selectedResponseId: string | null;
  setSelectedResponseId: (id: string | null) => void;
  selectedFormId: string | null;
  setSelectedFormId: (id: string | null) => void;
  selectProject: (projectId: string) => void;
  selectEnvironment: (environmentSlug: string) => void;
  refreshProjects: () => Promise<void>;
  createProjectModalOpen: boolean;
  setCreateProjectModalOpen: (open: boolean) => void;
  pendingTargetingHint: {
    segmentKey?: string;
    segmentLabel?: string;
    triggerEvent?: string;
    pagePattern?: string;
    deviceTarget?: 'all' | 'desktop' | 'mobile' | 'tablet';
    suggestedQuestion?: string;
    suggestedOptions?: string[];
  } | null;
  setPendingTargetingHint: (
    hint: {
      segmentKey?: string;
      segmentLabel?: string;
      triggerEvent?: string;
      pagePattern?: string;
      deviceTarget?: 'all' | 'desktop' | 'mobile' | 'tablet';
      suggestedQuestion?: string;
      suggestedOptions?: string[];
    } | null
  ) => void;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [currentEnvironment, setCurrentEnvironment] = useState<Environment | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeTab, setActiveTabState] = useState<string>('overview');
  const [selectedResponseId, setSelectedResponseIdState] = useState<string | null>(null);
  const [selectedFormId, setSelectedFormIdState] = useState<string | null>(null);
  const [createProjectModalOpen, setCreateProjectModalOpen] = useState(false);
  const [pendingTargetingHint, setPendingTargetingHint] = useState<AppContextType['pendingTargetingHint']>(null);

  // Sync route on initial mount
  useEffect(() => {
    const path = window.location.pathname;
    if (path.includes('/responses/')) {
      const parts = path.split('/responses/');
      const respId = parts[1]?.split('/')[0];
      if (respId) {
        setSelectedResponseIdState(respId);
        setActiveTabState('responses');
      }
    } else if (path.includes('/forms/') && path.includes('/analytics')) {
      const parts = path.split('/forms/')[1]?.split('/analytics')[0];
      if (parts) {
        setSelectedFormIdState(parts);
        setActiveTabState('forms');
      }
    }
  }, []);

  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    setSelectedResponseIdState(null);
    setSelectedFormIdState(null);
  };

  const setSelectedResponseId = (id: string | null) => {
    setSelectedResponseIdState(id);
    if (id && currentProject) {
      window.history.pushState({}, '', `/projects/${currentProject.id}/responses/${id}`);
    } else if (currentProject) {
      window.history.pushState({}, '', `/projects/${currentProject.id}/responses`);
    }
  };

  const setSelectedFormId = (id: string | null) => {
    setSelectedFormIdState(id);
    if (id && currentProject) {
      window.history.pushState({}, '', `/projects/${currentProject.id}/forms/${id}/analytics`);
    } else if (currentProject) {
      window.history.pushState({}, '', `/projects/${currentProject.id}/forms`);
    }
  };

  const fetchProjects = async () => {
    try {
      setIsLoading(true);
      const data = await api.getProjects();
      setProjects(data);

      if (data.length > 0) {
        // Keep existing selected or pick first
        const proj = currentProject ? data.find((p: any) => p.id === currentProject.id) || data[0] : data[0];
        setCurrentProject(proj);

        // Find environment (prefer development, or current selection, or first)
        const env = currentEnvironment
          ? proj.environments.find((e: any) => e.id === currentEnvironment.id) || proj.environments[0]
          : proj.environments.find((e: any) => e.slug === 'development') || proj.environments[0];
        setCurrentEnvironment(env || null);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const selectProject = (projectId: string) => {
    const proj = projects.find((p) => p.id === projectId);
    if (proj) {
      setCurrentProject(proj);
      const devEnv = proj.environments.find((e) => e.slug === 'development') || proj.environments[0];
      setCurrentEnvironment(devEnv || null);
    }
  };

  const selectEnvironment = (environmentSlug: string) => {
    if (!currentProject) return;
    const env = currentProject.environments.find((e) => e.slug === environmentSlug);
    if (env) {
      setCurrentEnvironment(env);
    }
  };

  return (
    <AppContext.Provider
      value={{
        projects,
        currentProject,
        currentEnvironment,
        isLoading,
        activeTab,
        setActiveTab,
        selectedResponseId,
        setSelectedResponseId,
        selectedFormId,
        setSelectedFormId,
        selectProject,
        selectEnvironment,
        refreshProjects: fetchProjects,
        createProjectModalOpen,
        setCreateProjectModalOpen,
        pendingTargetingHint,
        setPendingTargetingHint,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
}
