'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FolderGit2,
  MoonStar,
  Plus,
  Settings,
  Users,
  Wrench,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  DatabaseMeta,
  EnvironmentItem,
  HealthCheckResult,
  ProjectItem,
  ProjectSubService,
  TeamMember,
  TeamSettings,
  TeamTool,
  WorkspaceData,
  WorkspaceTab,
} from '@/lib/types';
import { INITIAL_WORKSPACE_DATA } from '@/lib/seed-data';
import {
  buildHealthCheckUrl,
  getHealthCheckStatus,
  getHealthKey,
  isHealthCheckEnabled,
  resolveServiceUrl,
} from '@/lib/team-logic';
import ProjectsSection from './ProjectsSection';
import ToolsSection from './ToolsSection';
import TeamSection from './TeamSection';
import SettingsSection from './SettingsSection';

const NAV_ITEMS: {
  id: WorkspaceTab;
  label: string;
  icon: typeof FolderGit2;
}[] = [
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'team', label: 'Team', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface ServiceHealthReference {
  projectId: string;
  serviceId: string;
  serviceKind: string;
  envId: string;
}

interface ServiceHealthTarget extends ServiceHealthReference {
  key: string;
  url: string;
}

async function probeHealthEndpoint(
  targetUrl: string,
  { projectId, serviceId, serviceKind, envId }: ServiceHealthReference
): Promise<HealthCheckResult> {
  if (!targetUrl.trim()) {
    return { status: 'unconfigured' };
  }

  // Same-origin sample/local endpoints can be probed directly from browser
  if (targetUrl.startsWith('/api/')) {
    const start = performance.now();
    try {
      const separator = targetUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${targetUrl}${separator}probe=1`, {
        cache: 'no-store',
      });
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      let payload: { ok?: boolean; httpStatus?: number; reason?: string } | null = null;
      try {
        payload = (await res.json()) as {
          ok?: boolean;
          httpStatus?: number;
          reason?: string;
        };
      } catch {
        payload = null;
      }
      const effectiveStatus = res.ok ? (payload?.httpStatus ?? res.status) : res.status;
      const isOk =
        res.ok && (typeof payload?.ok === 'boolean'
          ? payload.ok
          : effectiveStatus >= 200 && effectiveStatus < 300);
      return {
        status: getHealthCheckStatus(isOk, effectiveStatus, serviceKind),
        httpStatus: effectiveStatus,
        latencyMs,
        message: isOk
          ? 'Healthy'
          : payload?.reason || `HTTP Error ${effectiveStatus}`,
        checkedAt: new Date().toISOString(),
        targetUrl,
      };
    } catch {
      return {
        status: 'error',
        httpStatus: 0,
        message: 'Failed to reach service',
        checkedAt: new Date().toISOString(),
        targetUrl,
      };
    }
  }

  // The server resolves this service's saved HTTP or HTTPS endpoint.
  try {
    const res = await fetch('/api/health-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId, serviceId, envId }),
    });
    const payload = (await res.json()) as {
      ok?: boolean;
      httpStatus?: number;
      latencyMs?: number;
      message?: string;
      checkedAt?: string;
      skipped?: boolean;
      targetUrl?: string;
    };
    const httpStatus = payload.httpStatus ?? res.status;
    return {
      status: getHealthCheckStatus(res.ok && payload.ok === true, httpStatus, serviceKind, payload.skipped),
      httpStatus,
      latencyMs: payload.latencyMs,
      message: payload.message || (payload.ok ? 'Healthy' : 'Connection error'),
      checkedAt: payload.checkedAt || new Date().toISOString(),
      targetUrl: payload.targetUrl ?? targetUrl,
    };
  } catch {
    return {
      status: 'error',
      httpStatus: 0,
      message: 'Health check failed',
      checkedAt: new Date().toISOString(),
      targetUrl,
    };
  }
}

function buildTargetsForProject(
  project: ProjectItem,
  environments: EnvironmentItem[],
  defaultHealthPath: string
): ServiceHealthTarget[] {
  const envBaseById = new Map<string, string>();
  for (const env of environments) {
    if (env.baseUrl) envBaseById.set(env.id, env.baseUrl);
  }

  const items: ServiceHealthTarget[] = [];
  for (const service of project.services) {
    if (!isHealthCheckEnabled(service)) continue;
    for (const envId of project.environmentIds) {
      const cfg = service.envConfigs[envId];
      if (!isHealthCheckEnabled(service, cfg)) continue;
      const effectiveUrl = resolveServiceUrl(envBaseById.get(envId), cfg);
      if (!effectiveUrl) continue;
      const url = buildHealthCheckUrl(
        effectiveUrl,
        defaultHealthPath,
        cfg?.healthPathOverride || service.healthPathOverride
      );
      if (url) {
        items.push({
          key: getHealthKey(project.id, service.id, envId),
          projectId: project.id,
          serviceId: service.id,
          serviceKind: service.kind,
          envId,
          url,
        });
      }
    }
  }
  return items;
}

export default function TeamWorkspace() {
  const [data, setData] = useState<WorkspaceData>(INITIAL_WORKSPACE_DATA);
  const [dbMeta, setDbMeta] = useState<DatabaseMeta | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('projects');

  // Modal triggers from header primary CTA
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createToolOpen, setCreateToolOpen] = useState(false);
  const [createMemberOpen, setCreateMemberOpen] = useState(false);

  // Health check map & scoped loading states
  const [healthMap, setHealthMap] = useState<Record<string, HealthCheckResult>>(
    {}
  );
  const [checkingProjectIds, setCheckingProjectIds] = useState<
    Record<string, boolean>
  >({});
  const [isCheckingAll, setIsCheckingAll] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2600);
  }, []);

  const [settingsVersion, setSettingsVersion] = useState(0);
  const dataRef = useRef<WorkspaceData>(INITIAL_WORKSPACE_DATA);
  const saveChainRef = useRef<Promise<boolean>>(Promise.resolve(true));

  // Keep browser tab title synced live with the team name
  useEffect(() => {
    const teamTitle = data.settings.teamName.trim() || 'Team Workspace';
    document.title = teamTitle;
  }, [data.settings.teamName]);

  // Load workspace from SQLite backend on mount
  useEffect(() => {
    let cancelled = false;
    async function loadFromSqlite() {
      try {
        const res = await fetch('/api/workspace', { cache: 'no-store' });
        if (!res.ok) throw new Error('Failed to load');
        const payload = (await res.json()) as {
          data?: WorkspaceData;
          meta?: DatabaseMeta;
        };
        if (!cancelled && payload.data) {
          dataRef.current = payload.data;
          setData(payload.data);
          if (payload.meta) setDbMeta(payload.meta);
          setSettingsVersion((v) => v + 1);
        }
      } catch {
        if (!cancelled) {
          notify('Failed to load data from SQLite database');
        }
      }
    }
    void loadFromSqlite();
    return () => {
      cancelled = true;
    };
  }, [notify]);

  const commitWorkspaceChange = useCallback(
    (updater: (prev: WorkspaceData) => WorkspaceData, successMessage?: string) => {
      const next = updater(dataRef.current);
      dataRef.current = next;
      setData(next);
      if (successMessage) {
        notify(successMessage);
      }

      saveChainRef.current = saveChainRef.current.then(async () => {
        try {
          const res = await fetch('/api/workspace', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(next),
          });
          const payload = (await res.json()) as {
            ok?: boolean;
            meta?: DatabaseMeta;
            error?: string;
          };
          if (!res.ok || !payload.ok) {
            notify(payload.error || 'Failed to save changes to SQLite');
            return false;
          }
          if (payload.meta) {
            setDbMeta(payload.meta);
          }
          return true;
        } catch {
          notify('Failed to reach database while saving changes');
          return false;
        }
      });
      return saveChainRef.current;
    },
    [notify]
  );

  // Scoped automatic refresh for a single project's sub-services when expanded or manually refreshed
  const refreshProjectHealth = useCallback(async (projectId: string) => {
    await saveChainRef.current;
    const currentData = dataRef.current;
    const project = currentData.projects.find((p) => p.id === projectId);
    if (!project) return;

    const targets = buildTargetsForProject(
      project,
      currentData.settings.environments,
      currentData.settings.defaultHealthPath
    );
    if (targets.length === 0) return;

    setCheckingProjectIds((prev) => ({ ...prev, [projectId]: true }));
    setHealthMap((prev) => {
      const next = { ...prev };
      for (const t of targets) {
        next[t.key] = { ...next[t.key], status: 'checking', targetUrl: t.url };
      }
      return next;
    });

    await Promise.all(
      targets.map(async (t) => {
        const result = await probeHealthEndpoint(t.url, t);
        setHealthMap((prev) => ({ ...prev, [t.key]: result }));
      })
    );

    setCheckingProjectIds((prev) => ({ ...prev, [projectId]: false }));
  }, []);

  const runAllHealthChecks = useCallback(async () => {
    await saveChainRef.current;
    const { projects, settings } = dataRef.current;
    const targets = projects.flatMap((project) =>
      buildTargetsForProject(
        project,
        settings.environments,
        settings.defaultHealthPath
      )
    );
    if (targets.length === 0) return;

    const projectIds = Array.from(new Set(targets.map((t) => t.projectId)));
    setIsCheckingAll(true);
    setCheckingProjectIds((prev) => {
      const next = { ...prev };
      for (const pid of projectIds) next[pid] = true;
      return next;
    });
    setHealthMap((prev) => {
      const next = { ...prev };
      for (const t of targets) {
        next[t.key] = { ...next[t.key], status: 'checking', targetUrl: t.url };
      }
      return next;
    });

    await Promise.all(
      targets.map(async (t) => {
        const result = await probeHealthEndpoint(t.url, t);
        setHealthMap((prev) => ({ ...prev, [t.key]: result }));
      })
    );

    setCheckingProjectIds((prev) => {
      const next = { ...prev };
      for (const pid of projectIds) next[pid] = false;
      return next;
    });
    setIsCheckingAll(false);
  }, []);

  const handleRefreshSingleHealth = useCallback(
    async (projectId: string, service: ProjectSubService, envId: string) => {
      await saveChainRef.current;
      const cfg = service.envConfigs[envId];
      if (!isHealthCheckEnabled(service, cfg)) return;
      const env = dataRef.current.settings.environments.find(
        (e) => e.id === envId
      );
      const effectiveUrl = resolveServiceUrl(env?.baseUrl, cfg);
      if (!effectiveUrl) return;
      const targetUrl = buildHealthCheckUrl(
        effectiveUrl,
        dataRef.current.settings.defaultHealthPath,
        cfg?.healthPathOverride || service.healthPathOverride
      );
      if (!targetUrl) return;
      const key = getHealthKey(projectId, service.id, envId);
      setHealthMap((prev) => ({
        ...prev,
        [key]: { ...prev[key], status: 'checking', targetUrl },
      }));
      const result = await probeHealthEndpoint(targetUrl, {
        projectId,
        serviceId: service.id,
        serviceKind: service.kind,
        envId,
      });
      setHealthMap((prev) => ({ ...prev, [key]: result }));
    },
    []
  );

  // Mutations persisted to SQLite
  const handleSaveProject = (project: ProjectItem) => {
    commitWorkspaceChange((prev) => {
      const exists = prev.projects.some((p) => p.id === project.id);
      return {
        ...prev,
        projects: exists
          ? prev.projects.map((p) => (p.id === project.id ? project : p))
          : [project, ...prev.projects],
      };
    }, `Project "${project.nameEn || project.nameFa}" saved`);
  };

  const handleDeleteProject = (projectId: string) => {
    commitWorkspaceChange(
      (prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== projectId),
      }),
      'Project deleted'
    );
  };

  const handleReorderProjects = (nextProjects: ProjectItem[]) => {
    commitWorkspaceChange((prev) => ({
      ...prev,
      projects: nextProjects,
    }));
  };

  const handleSaveService = (projectId: string, service: ProjectSubService) => {
    setHealthMap((prev) => {
      const next = { ...prev };
      const prefix = `${projectId}::${service.id}::`;
      for (const key of Object.keys(next)) {
        if (key.startsWith(prefix)) {
          delete next[key];
        }
      }
      return next;
    });

    commitWorkspaceChange(
      (prev) => ({
        ...prev,
        projects: prev.projects.map((project) => {
          if (project.id !== projectId) return project;
          const exists = project.services.some((s) => s.id === service.id);
          return {
            ...project,
            services: exists
              ? project.services.map((s) => (s.id === service.id ? service : s))
              : [...project.services, service],
          };
        }),
      }),
      `Service "${service.name}" saved`
    ).then((saved) => {
      if (saved && isHealthCheckEnabled(service)) {
        void refreshProjectHealth(projectId);
      }
    });
  };

  const handleDeleteService = (projectId: string, serviceId: string) => {
    commitWorkspaceChange(
      (prev) => ({
        ...prev,
        projects: prev.projects.map((project) =>
          project.id === projectId
            ? {
                ...project,
                services: project.services.filter((s) => s.id !== serviceId),
              }
            : project
        ),
      }),
      'Sub-service deleted'
    );
  };

  const handleReorderServices = (
    projectId: string,
    nextServices: ProjectSubService[]
  ) => {
    commitWorkspaceChange((prev) => ({
      ...prev,
      projects: prev.projects.map((project) =>
        project.id === projectId
          ? {
              ...project,
              services: nextServices,
            }
          : project
      ),
    }));
  };

  const handleSaveTool = (tool: TeamTool) => {
    commitWorkspaceChange((prev) => {
      const exists = prev.tools.some((t) => t.id === tool.id);
      return {
        ...prev,
        tools: exists
          ? prev.tools.map((t) => (t.id === tool.id ? tool : t))
          : [tool, ...prev.tools],
      };
    }, `Tool "${tool.name}" saved`);
  };

  const handleDeleteTool = (toolId: string) => {
    commitWorkspaceChange(
      (prev) => ({
        ...prev,
        tools: prev.tools.filter((t) => t.id !== toolId),
      }),
      'Tool deleted'
    );
  };

  const handleReorderTools = (nextTools: TeamTool[]) => {
    commitWorkspaceChange((prev) => ({
      ...prev,
      tools: nextTools,
    }));
  };

  const handleSaveMember = (member: TeamMember) => {
    commitWorkspaceChange((prev) => {
      const exists = prev.members.some((m) => m.id === member.id);
      return {
        ...prev,
        members: exists
          ? prev.members.map((m) => (m.id === member.id ? member : m))
          : [member, ...prev.members],
      };
    }, `${member.firstName} ${member.lastName} saved`);
  };

  const handleDeleteMember = (memberId: string) => {
    commitWorkspaceChange(
      (prev) => ({
        ...prev,
        members: prev.members.filter((m) => m.id !== memberId),
      }),
      'Team member removed'
    );
  };

  const handleReorderMembers = (nextMembers: TeamMember[]) => {
    commitWorkspaceChange((prev) => ({
      ...prev,
      members: nextMembers,
    }));
  };

  const handleUpdateSettings = (nextSettings: TeamSettings) => {
    commitWorkspaceChange((prev) => ({
      ...prev,
      settings: nextSettings,
    }));
  };

  const handleImportBackupFile = async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/workspace/restore', {
        method: 'POST',
        body: formData,
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        format?: 'sqlite' | 'json';
        data?: WorkspaceData;
        meta?: DatabaseMeta;
        error?: string;
      };

      if (!res.ok || !payload.ok || !payload.data) {
        notify(payload.error || 'Failed to restore backup file');
        return;
      }

      dataRef.current = payload.data;
      setData(payload.data);
      setHealthMap({});
      if (payload.meta) setDbMeta(payload.meta);
      setSettingsVersion((v) => v + 1);
      notify(
        payload.format === 'sqlite'
          ? 'SQLite database restored successfully'
          : 'JSON backup restored successfully'
      );
    } catch {
      notify('Failed to upload backup file to server');
    }
  };

  const handleResetDefaults = async () => {
    try {
      const res = await fetch('/api/workspace/reset', {
        method: 'POST',
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        data?: WorkspaceData;
        meta?: DatabaseMeta;
        error?: string;
      };
      if (!res.ok || !payload.ok || !payload.data) {
        notify(payload.error || 'Failed to reset database');
        return;
      }
      dataRef.current = payload.data;
      setData(payload.data);
      setHealthMap({});
      if (payload.meta) setDbMeta(payload.meta);
      setSettingsVersion((v) => v + 1);
      notify('Database reset to sample data');
    } catch {
      notify('Failed to reach server for database reset');
    }
  };

  const getTabCount = (tab: WorkspaceTab): number | null => {
    if (tab === 'projects') return data.projects.length;
    if (tab === 'tools') return data.tools.length;
    if (tab === 'team') return data.members.length;
    return null;
  };

  const renderPrimaryHeaderAction = () => {
    if (activeTab === 'projects') {
      return (
        <button
          type="button"
          onClick={() => setCreateProjectOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-300"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Project</span>
        </button>
      );
    }
    if (activeTab === 'tools') {
      return (
        <button
          type="button"
          onClick={() => setCreateToolOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-300"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Tool</span>
        </button>
      );
    }
    if (activeTab === 'team') {
      return (
        <button
          type="button"
          onClick={() => setCreateMemberOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-300"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Member</span>
        </button>
      );
    }
    return <div className="w-[104px] hidden sm:block" aria-hidden="true" />;
  };

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Compact Top Header with 3-Zone Contract: Brand — Nav Links — Primary CTA */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#090e1c]/95">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-13 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <MoonStar
              className="h-4.5 w-4.5 text-sky-400 shrink-0"
              aria-hidden="true"
            />
            <span
              data-testid="team-brand-name"
              className="text-sm font-bold text-slate-50 truncate tracking-tight max-w-[150px] sm:max-w-[210px] whitespace-nowrap"
            >
              {data.settings.teamName}
            </span>
          </div>

          {/* Zone 2: Horizontal Primary Navigation (Desktop) */}
          <nav
            aria-label="Workspace navigation"
            className="hidden md:flex items-center gap-1 h-full"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const count = getTabCount(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative h-full inline-flex items-center gap-1.5 px-3 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    isActive
                      ? 'text-sky-300'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-sky-400' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  {count !== null && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isActive ? 'text-sky-300' : 'text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                  {isActive && (
                    <span
                      className="absolute inset-x-2 bottom-0 h-0.5 bg-sky-400"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">{renderPrimaryHeaderAction()}</div>
        </div>

        {/* Compact Mobile Navigation Bar (< md) */}
        <nav
          aria-label="Mobile workspace navigation"
          className="md:hidden border-t border-slate-800/65 px-2 h-10 flex items-center justify-around gap-1 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const count = getTabCount(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative h-full inline-flex items-center gap-1 px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? 'text-sky-400' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
                {count !== null && (
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                    {count}
                  </span>
                )}
                {isActive && (
                  <span
                    className="absolute inset-x-1.5 bottom-0 h-0.5 bg-sky-400"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Area — Full Width & Compact */}
      <main className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
          >
            {activeTab === 'projects' && (
              <ProjectsSection
                projects={data.projects}
                environments={data.settings.environments}
                defaultHealthPath={data.settings.defaultHealthPath}
                healthMap={healthMap}
                checkingProjectIds={checkingProjectIds}
                isCheckingAll={isCheckingAll}
                onRefreshProjectHealth={(pId) => void refreshProjectHealth(pId)}
                onRefreshAllHealth={() => void runAllHealthChecks()}
                onRefreshSingleHealth={(pId, svc, envId) =>
                  void handleRefreshSingleHealth(pId, svc, envId)
                }
                onSaveProject={handleSaveProject}
                onDeleteProject={handleDeleteProject}
                onReorderProjects={handleReorderProjects}
                onSaveService={handleSaveService}
                onDeleteService={handleDeleteService}
                onReorderServices={handleReorderServices}
                createModalOpen={createProjectOpen}
                onCloseCreateModal={() => setCreateProjectOpen(false)}
                onOpenCreateModal={() => setCreateProjectOpen(true)}
                onNotify={notify}
              />
            )}

            {activeTab === 'tools' && (
              <ToolsSection
                tools={data.tools}
                onSaveTool={handleSaveTool}
                onDeleteTool={handleDeleteTool}
                onReorderTools={handleReorderTools}
                createModalOpen={createToolOpen}
                onCloseCreateModal={() => setCreateToolOpen(false)}
                onOpenCreateModal={() => setCreateToolOpen(true)}
                onNotify={notify}
              />
            )}

            {activeTab === 'team' && (
              <TeamSection
                members={data.members}
                onSaveMember={handleSaveMember}
                onDeleteMember={handleDeleteMember}
                onReorderMembers={handleReorderMembers}
                createModalOpen={createMemberOpen}
                onCloseCreateModal={() => setCreateMemberOpen(false)}
                onOpenCreateModal={() => setCreateMemberOpen(true)}
                onNotify={notify}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsSection
                key={settingsVersion}
                settings={data.settings}
                dbMeta={dbMeta}
                onUpdateSettings={handleUpdateSettings}
                onImportBackupFile={handleImportBackupFile}
                onResetDefaults={() => void handleResetDefaults()}
                onNotify={notify}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Subtle floating toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.14 }}
            className="fixed top-14 right-5 z-50 rounded-md border border-slate-700/80 bg-[#070b15]/95 px-3.5 py-2 text-xs font-medium text-slate-100 shadow-2xl backdrop-blur-md"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
