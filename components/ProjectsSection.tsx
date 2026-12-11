'use client';

import { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Database,
  ExternalLink,
  FolderGit2,
  Heart,
  HeartCrack,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  EnvironmentItem,
  HealthCheckResult,
  ProjectItem,
  ProjectSubService,
  ServiceEnvConfig,
} from '@/lib/types';
import {
  buildHealthCheckUrl,
  filterProjects,
  generateId,
  getHealthKey,
  isSafeDisplayUrl,
  sortEnvironments,
} from '@/lib/team-logic';
import ModalShell from './ModalShell';

interface ProjectsSectionProps {
  projects: ProjectItem[];
  environments: EnvironmentItem[];
  defaultHealthPath: string;
  healthMap: Record<string, HealthCheckResult>;
  checkingProjectIds: Record<string, boolean>;
  isCheckingAll: boolean;
  onRefreshProjectHealth: (projectId: string) => void;
  onRefreshAllHealth: () => void;
  onRefreshSingleHealth: (
    projectId: string,
    service: ProjectSubService,
    envId: string
  ) => void;
  onSaveProject: (project: ProjectItem) => void;
  onDeleteProject: (projectId: string) => void;
  onSaveService: (projectId: string, service: ProjectSubService) => void;
  onDeleteService: (projectId: string, serviceId: string) => void;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
  onOpenCreateModal: () => void;
  onNotify: (msg: string) => void;
}

export default function ProjectsSection({
  projects,
  environments,
  defaultHealthPath,
  healthMap,
  checkingProjectIds,
  isCheckingAll,
  onRefreshProjectHealth,
  onRefreshAllHealth,
  onRefreshSingleHealth,
  onSaveProject,
  onDeleteProject,
  onSaveService,
  onDeleteService,
  createModalOpen,
  onCloseCreateModal,
  onOpenCreateModal,
  onNotify,
}: ProjectsSectionProps) {
  const orderedEnvs = useMemo(() => sortEnvironments(environments), [environments]);
  const [searchQuery, setSearchQuery] = useState('');
  const [envFilter, setEnvFilter] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedProjectIds, setExpandedProjectIds] = useState<
    Record<string, boolean>
  >({});

  // Project create/edit modal state
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);

  // Service create/edit modal state
  const [serviceModalProject, setServiceModalProject] = useState<ProjectItem | null>(
    null
  );
  const [editingService, setEditingService] = useState<ProjectSubService | null>(
    null
  );
  const [svcName, setSvcName] = useState('');
  const [svcKind, setSvcKind] = useState('REST Service');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcHealthOverride, setSvcHealthOverride] = useState('');
  const [svcEnvConfigs, setSvcEnvConfigs] = useState<
    Record<string, ServiceEnvConfig>
  >({});
  const [svcError, setSvcError] = useState('');

  // Confirm delete state
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'project'; project: ProjectItem }
    | { type: 'service'; project: ProjectItem; service: ProjectSubService }
    | null
  >(null);

  const filteredProjects = useMemo(
    () => filterProjects(projects, searchQuery, envFilter),
    [projects, searchQuery, envFilter]
  );

  // Compute global live health summary counts
  const stats = useMemo(() => {
    let totalServices = 0;
    let healthyChecks = 0;
    let failingChecks = 0;
    let checkedCount = 0;
    let totalChecks = 0;

    for (const p of projects) {
      totalServices += p.services.length;
      for (const s of p.services) {
        for (const envId of p.environmentIds) {
          const cfg = s.envConfigs[envId];
          if (!cfg?.baseUrl?.trim()) continue;
          totalChecks += 1;
          const res = healthMap[getHealthKey(p.id, s.id, envId)];
          if (res?.status === 'ok') {
            healthyChecks += 1;
            checkedCount += 1;
          } else if (res?.status === 'error') {
            failingChecks += 1;
            checkedCount += 1;
          }
        }
      }
    }
    return {
      totalProjects: projects.length,
      totalServices,
      totalChecks,
      checkedCount,
      healthyChecks,
      failingChecks,
    };
  }, [projects, healthMap]);

  const toggleProjectExpand = (project: ProjectItem) => {
    const currentlyExpanded = Boolean(expandedProjectIds[project.id]);
    const nextExpanded = !currentlyExpanded;
    setExpandedProjectIds((prev) => ({ ...prev, [project.id]: nextExpanded }));
    if (nextExpanded) {
      onRefreshProjectHealth(project.id);
    }
  };

  const allExpanded =
    filteredProjects.length > 0 &&
    filteredProjects.every((p) => Boolean(expandedProjectIds[p.id]));

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedProjectIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const p of filteredProjects) {
        next[p.id] = true;
      }
      setExpandedProjectIds(next);
      onRefreshAllHealth();
    }
  };

  const isProjectModalOpen = createModalOpen || editingProject !== null;

  const openEditProject = (project: ProjectItem) => {
    setEditingProject(project);
  };

  const openFreshProject = () => {
    setEditingProject(null);
    onOpenCreateModal();
  };

  const closeProjectModal = () => {
    setEditingProject(null);
    onCloseCreateModal();
  };

  const openServiceModal = (
    project: ProjectItem,
    existing?: ProjectSubService
  ) => {
    setServiceModalProject(project);
    setEditingService(existing || null);
    setSvcName(existing?.name || '');
    setSvcKind(existing?.kind || 'REST Service');
    setSvcDesc(existing?.description || '');
    setSvcHealthOverride(existing?.healthPathOverride || '');
    const initialConfigs: Record<string, ServiceEnvConfig> = {};
    for (const env of orderedEnvs) {
      if (!project.environmentIds.includes(env.id)) continue;
      initialConfigs[env.id] = existing?.envConfigs[env.id]
        ? { ...existing.envConfigs[env.id] }
        : { envId: env.id, baseUrl: '', databaseName: '' };
    }
    setSvcEnvConfigs(initialConfigs);
    setSvcError('');
  };

  const closeServiceModal = () => {
    setServiceModalProject(null);
    setEditingService(null);
    setSvcError('');
  };

  const handleServiceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceModalProject) return;
    if (!svcName.trim()) {
      setSvcError('Service / repository name is required.');
      return;
    }

    const cleanedConfigs: Record<string, ServiceEnvConfig> = {};
    for (const [envId, cfg] of Object.entries(svcEnvConfigs)) {
      cleanedConfigs[envId] = {
        envId,
        baseUrl: cfg.baseUrl.trim(),
        databaseName: cfg.databaseName.trim(),
        healthPathOverride: cfg.healthPathOverride?.trim() || undefined,
      };
    }

    const nextService: ProjectSubService = {
      id: editingService?.id || generateId('svc'),
      name: svcName.trim(),
      kind: svcKind.trim() || 'Service',
      description: svcDesc.trim(),
      healthPathOverride: svcHealthOverride.trim() || undefined,
      envConfigs: cleanedConfigs,
    };

    onSaveService(serviceModalProject.id, nextService);
    setExpandedProjectIds((prev) => ({
      ...prev,
      [serviceModalProject.id]: true,
    }));
    closeServiceModal();
  };

  const handleCopy = async (text: string, id: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify('Copied to clipboard');
      window.setTimeout(
        () => setCopiedId((prev) => (prev === id ? null : prev)),
        1500
      );
    } catch {
      onNotify('Could not copy automatically');
    }
  };

  return (
    <div className="space-y-3">
      {/* Ultra-compact single-row toolbar: Search + Env Filter + Quiet Summary + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-800/75">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects, services, URLs, DB..."
              aria-label="Search projects"
              className="w-full h-8 rounded-md bg-[#050812]/52 border border-slate-700/65 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-400/80 focus:border-sky-400/80 focus:outline-none transition-colors"
            />
          </div>

          <div
            className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#050812]/52 border border-slate-700/65 overflow-x-auto"
            role="group"
            aria-label="Filter by environment"
          >
            <button
              type="button"
              onClick={() => setEnvFilter('all')}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                envFilter === 'all'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All
            </button>
            {orderedEnvs.map((env) => (
              <button
                key={env.id}
                type="button"
                onClick={() => setEnvFilter(env.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  envFilter === env.id
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {env.nameEn || env.nameFa}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Inline unboxed workspace metrics */}
          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 tabular-nums">
            <span>
              <strong className="font-semibold text-slate-100">
                {stats.totalProjects}
              </strong>{' '}
              projects
            </span>
            <span className="text-slate-700" aria-hidden="true">
              ·
            </span>
            <span>
              <strong className="font-semibold text-slate-100">
                {stats.totalServices}
              </strong>{' '}
              services
            </span>
            {stats.checkedCount > 0 && (
              <>
                <span className="text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="text-emerald-400 font-medium">
                  {stats.healthyChecks}/{stats.totalChecks} healthy
                </span>
              </>
            )}
            {stats.failingChecks > 0 && (
              <>
                <span className="text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="text-rose-400 font-medium">
                  {stats.failingChecks} {stats.failingChecks === 1 ? 'issue' : 'issues'}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {filteredProjects.length > 0 && (
              <button
                type="button"
                onClick={toggleExpandAll}
                className="h-8 rounded-md border border-slate-700/65 bg-[#050812]/52 px-2.5 text-[11px] font-medium text-slate-200 hover:border-slate-600 hover:text-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {allExpanded ? 'Collapse All' : 'Expand All'}
              </button>
            )}
            <button
              type="button"
              onClick={onRefreshAllHealth}
              disabled={isCheckingAll}
              className="h-8 inline-flex items-center gap-1.5 rounded-md border border-slate-700/65 bg-[#050812]/52 px-2.5 text-[11px] font-medium text-slate-200 hover:border-sky-500/60 hover:text-sky-200 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <RefreshCw
                className={`h-3 w-3 ${isCheckingAll ? 'animate-spin text-sky-400' : ''}`}
              />
              <span>{isCheckingAll ? 'Checking...' : 'Check All'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty state */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-lg border border-slate-700/60 bg-[#050812]/48 px-6 py-12 text-center">
          <FolderGit2 className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
          <h3 className="mt-3 text-sm font-semibold text-slate-200">
            {projects.length === 0
              ? 'No projects added yet'
              : 'No matching projects found'}
          </h3>
          <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
            {projects.length === 0
              ? 'Create your first project, select its environments, and register sub-services and databases.'
              : 'Try adjusting your search query or environment filter.'}
          </p>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={openFreshProject}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create First Project</span>
            </button>
          )}
        </div>
      ) : (
        /* Unified compact expandable project list */
        <div className="rounded-lg border border-slate-700/60 bg-[#050812]/46 divide-y divide-slate-800/70 overflow-hidden">
          {filteredProjects.map((project) => {
            const displayName = project.nameEn || project.nameFa;
            const hasLocalAlias =
              Boolean(project.nameFa) && project.nameFa !== project.nameEn;
            const isExpanded = Boolean(expandedProjectIds[project.id]);
            const isCheckingProject = Boolean(checkingProjectIds[project.id]);

            const projectEnvs = orderedEnvs.filter((env) => {
              if (!project.environmentIds.includes(env.id)) return false;
              if (envFilter !== 'all' && env.id !== envFilter) return false;
              return true;
            });

            // Compute per-project live health summary
            let projTotalEndpoints = 0;
            let projOk = 0;
            let projErr = 0;
            let projChecking = isCheckingProject;
            for (const svc of project.services) {
              for (const envId of project.environmentIds) {
                const cfg = svc.envConfigs[envId];
                if (!cfg?.baseUrl?.trim()) continue;
                projTotalEndpoints += 1;
                const res = healthMap[getHealthKey(project.id, svc.id, envId)];
                if (res?.status === 'checking') projChecking = true;
                else if (res?.status === 'ok') projOk += 1;
                else if (res?.status === 'error') projErr += 1;
              }
            }
            const projCheckedCount = projOk + projErr;

            return (
              <section
                key={project.id}
                aria-label={`Project ${displayName}`}
                className="transition-colors"
              >
                {/* Compact clickable project row */}
                <div
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                    isExpanded
                      ? 'bg-sky-500/[0.06]'
                      : 'hover:bg-slate-800/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleProjectExpand(project)}
                    aria-expanded={isExpanded}
                    aria-controls={`project-panel-${project.id}`}
                    className="flex-1 min-w-0 flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-sky-400 rounded-sm"
                  >
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                        isExpanded
                          ? 'rotate-90 text-sky-400'
                          : 'text-slate-500'
                      }`}
                      aria-hidden="true"
                    />

                    <div className="min-w-0 flex items-baseline gap-2 flex-1">
                      <h2 className="text-sm font-semibold text-slate-50 truncate shrink-0">
                        {displayName}
                      </h2>
                      {hasLocalAlias && (
                        <span className="hidden sm:inline text-xs text-slate-500 truncate">
                          {project.nameFa}
                        </span>
                      )}
                      <span className="font-mono text-[11px] font-semibold text-sky-400 shrink-0">
                        {project.shortCode}
                      </span>
                      {project.description && (
                        <span className="hidden xl:inline text-xs text-slate-500 truncate">
                          — {project.description}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Right compact metadata + live per-project health + quick actions */}
                  <div className="flex items-center gap-3 shrink-0">
                    {/* Active environments (unboxed mono) */}
                    <div className="hidden md:flex items-center gap-1 font-mono text-[11px] text-slate-500">
                      {orderedEnvs
                        .filter((env) => project.environmentIds.includes(env.id))
                        .map((env, idx, arr) => (
                          <span key={env.id} className="inline-flex items-center gap-1">
                            <span>{env.code}</span>
                            {idx < arr.length - 1 && (
                              <span className="text-slate-700" aria-hidden="true">
                                ·
                              </span>
                            )}
                          </span>
                        ))}
                    </div>

                    <span className="hidden sm:inline text-slate-800" aria-hidden="true">
                      |
                    </span>

                    {/* Service count */}
                    <span className="hidden sm:inline text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                      {project.services.length}{' '}
                      {project.services.length === 1 ? 'svc' : 'svcs'}
                    </span>

                    {/* Per-project health status summary */}
                    <div className="hidden sm:flex min-w-[92px] items-center justify-end gap-1.5 text-[11px] tabular-nums whitespace-nowrap">
                      {projTotalEndpoints === 0 ? (
                        <span className="text-slate-600">No URLs</span>
                      ) : projChecking ? (
                        <span className="inline-flex items-center gap-1 text-sky-300">
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          <span>Checking...</span>
                        </span>
                      ) : projCheckedCount > 0 ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                            <Heart
                              className="h-3.5 w-3.5 fill-emerald-400 text-emerald-400"
                              aria-hidden="true"
                            />
                            <span>
                              {projOk}/{projTotalEndpoints}
                            </span>
                          </span>
                          {projErr > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-medium text-rose-400">
                              <HeartCrack
                                className="h-3.5 w-3.5 text-rose-500"
                                aria-hidden="true"
                              />
                              <span>{projErr}</span>
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          {projTotalEndpoints} checks
                        </span>
                      )}
                    </div>

                    {/* Row quick icon actions */}
                    <div className="flex items-center gap-0.5 pl-1 border-l border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isExpanded) {
                            setExpandedProjectIds((prev) => ({
                              ...prev,
                              [project.id]: true,
                            }));
                          }
                          onRefreshProjectHealth(project.id);
                        }}
                        aria-label={`Refresh health for ${displayName}`}
                        title="Refresh health checks"
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800/80 hover:text-sky-300 transition-colors"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${projChecking ? 'animate-spin text-sky-400' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => openServiceModal(project)}
                        aria-label={`Add sub-service to ${displayName}`}
                        title="Add sub-service"
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-sky-500/15 hover:text-sky-300 transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditProject(project)}
                        aria-label={`Edit project ${displayName}`}
                        title="Edit project"
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800/80 hover:text-slate-100 transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ type: 'project', project })
                        }
                        aria-label={`Delete project ${displayName}`}
                        title="Delete project"
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expanded ultra-compact sub-services panel */}
                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      id={`project-panel-${project.id}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      className="border-t border-slate-800/70 bg-[#02040a]/28"
                    >
                      {project.services.length === 0 ? (
                        <div className="px-4 py-4 flex items-center justify-between gap-3 text-xs text-slate-400">
                          <span>
                            No sub-services configured for {displayName} yet.
                          </span>
                          <button
                            type="button"
                            onClick={() => openServiceModal(project)}
                            className="inline-flex items-center gap-1 font-medium text-sky-400 hover:text-sky-300"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Add Sub-Service</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          {/* Mobile compact view (< md) */}
                          <div className="md:hidden divide-y divide-slate-800/65">
                            {project.services.map((service) => (
                              <div key={service.id} className="px-3.5 py-2.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <Server
                                      className="h-3.5 w-3.5 text-sky-400 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="font-semibold text-xs text-slate-100 truncate">
                                      {service.name}
                                    </span>
                                    <span className="text-[11px] text-slate-500 truncate">
                                      · {service.kind}
                                    </span>
                                  </div>
                                  <div className="inline-flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => openServiceModal(project, service)}
                                      aria-label={`Edit service ${service.name} in ${displayName}`}
                                      className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDeleteTarget({
                                          type: 'service',
                                          project,
                                          service,
                                        })
                                      }
                                      aria-label={`Delete service ${service.name} from ${displayName}`}
                                      className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>

                                <div className="divide-y divide-slate-800/50 border-t border-slate-800/50">
                                  {projectEnvs.map((env) => {
                                    const cfg = service.envConfigs[env.id];
                                    const baseUrl = cfg?.baseUrl || '';
                                    const dbName = cfg?.databaseName || '';
                                    const healthKey = getHealthKey(
                                      project.id,
                                      service.id,
                                      env.id
                                    );
                                    const health = healthMap[healthKey];
                                    const resolvedHealthUrl = buildHealthCheckUrl(
                                      baseUrl,
                                      defaultHealthPath,
                                      cfg?.healthPathOverride ||
                                        service.healthPathOverride
                                    );
                                    const envLabel = env.nameEn || env.nameFa;

                                    return (
                                      <div
                                        key={env.id}
                                        className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <div className="w-5 flex items-center justify-center shrink-0">
                                            {!baseUrl ? null : health?.status === 'checking' ||
                                              !health ? (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onRefreshSingleHealth(
                                                    project.id,
                                                    service,
                                                    env.id
                                                  )
                                                }
                                                title={`Checking ${resolvedHealthUrl || baseUrl}`}
                                                aria-label={`Checking health of ${service.name} in ${envLabel}`}
                                                className="inline-flex h-5 w-5 items-center justify-center rounded text-sky-400/80"
                                              >
                                                <Heart className="h-3.5 w-3.5 animate-pulse" />
                                              </button>
                                            ) : health.status === 'ok' ? (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onRefreshSingleHealth(
                                                    project.id,
                                                    service,
                                                    env.id
                                                  )
                                                }
                                                title={`Healthy${typeof health.latencyMs === 'number' ? ` · ${health.latencyMs}ms` : ''} — Click to recheck`}
                                                aria-label={`Healthy heart for ${service.name} in ${envLabel}, click to recheck`}
                                                className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-emerald-500/10 transition-colors"
                                              >
                                                <Heart className="h-3.5 w-3.5 text-emerald-400 fill-emerald-400" />
                                              </button>
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onRefreshSingleHealth(
                                                    project.id,
                                                    service,
                                                    env.id
                                                  )
                                                }
                                                title={`${health.httpStatus ? `Error (${health.httpStatus})` : 'Error'}${health.message ? ` · ${health.message}` : ''} — Click to recheck`}
                                                aria-label={`Error broken heart for ${service.name} in ${envLabel}, click to recheck`}
                                                className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-rose-500/10 transition-colors"
                                              >
                                                <HeartCrack className="h-3.5 w-3.5 text-rose-500 fill-rose-500/25" />
                                              </button>
                                            )}
                                          </div>
                                          <span className="font-mono text-slate-400 shrink-0">
                                            {env.code}
                                          </span>
                                          <span className="font-mono text-slate-300 truncate max-w-[160px]">
                                            {baseUrl || '—'}
                                          </span>
                                        </div>

                                        {dbName && (
                                          <span className="font-mono text-[10px] text-slate-500 truncate max-w-[120px] shrink-0">
                                            {dbName}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Desktop ultra-dense data table (>= md) */}
                          <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="border-b border-slate-800/65 text-[11px] font-medium text-slate-400 bg-[#02040a]/42">
                                  <th className="py-1.5 px-3 font-medium whitespace-nowrap">
                                    Service / Repo
                                  </th>
                                  <th
                                    className="py-1.5 px-2.5 w-11 text-center font-medium whitespace-nowrap"
                                    title="Health check status"
                                  >
                                    <span className="sr-only">Health</span>
                                    <Heart
                                      className="h-3.5 w-3.5 mx-auto text-slate-600"
                                      aria-hidden="true"
                                    />
                                  </th>
                                  <th className="py-1.5 px-3 font-medium whitespace-nowrap">
                                    Env
                                  </th>
                                  <th className="py-1.5 px-3 font-medium whitespace-nowrap">
                                    Base URL
                                  </th>
                                  <th className="py-1.5 px-3 font-medium whitespace-nowrap">
                                    Database
                                  </th>
                                  <th className="py-1.5 px-3 font-medium text-right whitespace-nowrap">
                                    Actions
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/50">
                                {project.services.map((service) =>
                                  projectEnvs.map((env, envIdx) => {
                                    const cfg = service.envConfigs[env.id];
                                    const baseUrl = cfg?.baseUrl || '';
                                    const dbName = cfg?.databaseName || '';
                                    const healthKey = getHealthKey(
                                      project.id,
                                      service.id,
                                      env.id
                                    );
                                    const health = healthMap[healthKey];
                                    const resolvedHealthUrl = buildHealthCheckUrl(
                                      baseUrl,
                                      defaultHealthPath,
                                      cfg?.healthPathOverride ||
                                        service.healthPathOverride
                                    );
                                    const isFirstRowOfService = envIdx === 0;
                                    const urlCopyId = `${healthKey}-url`;
                                    const dbCopyId = `${healthKey}-db`;
                                    const envLabel = env.nameEn || env.nameFa;

                                    return (
                                      <tr
                                        key={`${service.id}-${env.id}`}
                                        className="hover:bg-slate-800/20 transition-colors"
                                      >
                                        {/* Service / Repo (first column, spanned per service) */}
                                        {isFirstRowOfService ? (
                                          <td
                                            rowSpan={projectEnvs.length}
                                            title={service.description || undefined}
                                            className="py-1.5 px-3 align-middle border-r border-slate-800/60 min-w-[180px] max-w-[260px]"
                                          >
                                            <div className="flex items-center gap-1.5">
                                              <Server
                                                className="h-3.5 w-3.5 text-sky-400 shrink-0"
                                                aria-hidden="true"
                                              />
                                              <span className="font-semibold text-slate-100 truncate">
                                                {service.name}
                                              </span>
                                              <span className="text-[11px] text-slate-500 truncate">
                                                · {service.kind}
                                              </span>
                                            </div>
                                            {service.description && (
                                              <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                                                {service.description}
                                              </p>
                                            )}
                                          </td>
                                        ) : null}

                                        {/* Health Check Heart Icon (second column, right after Service) */}
                                        <td
                                          data-testid={`health-cell-${service.id}-${env.id}`}
                                          className="py-1.5 px-2.5 w-11 text-center align-middle whitespace-nowrap"
                                        >
                                          {!baseUrl ? null : health?.status === 'checking' ||
                                            !health ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onRefreshSingleHealth(
                                                  project.id,
                                                  service,
                                                  env.id
                                                )
                                              }
                                              title={`Checking ${resolvedHealthUrl || baseUrl}...`}
                                              aria-label={`Checking health of ${service.name} in ${envLabel}`}
                                              className="inline-flex h-6 w-6 items-center justify-center rounded text-sky-400/80 hover:bg-slate-800/70 transition-colors"
                                            >
                                              <Heart
                                                className="h-4 w-4 animate-pulse"
                                                aria-hidden="true"
                                              />
                                            </button>
                                          ) : health.status === 'ok' ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onRefreshSingleHealth(
                                                  project.id,
                                                  service,
                                                  env.id
                                                )
                                              }
                                              title={`Healthy${typeof health.latencyMs === 'number' ? ` · ${health.latencyMs}ms` : ''} · ${health.targetUrl || resolvedHealthUrl} (click to recheck)`}
                                              aria-label={`Healthy heart for ${service.name} in ${envLabel}${typeof health.latencyMs === 'number' ? ` (${health.latencyMs}ms)` : ''}, click to recheck`}
                                              className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-emerald-500/12 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-400"
                                            >
                                              <Heart
                                                className="h-4 w-4 text-emerald-400 fill-emerald-400"
                                                aria-hidden="true"
                                              />
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onRefreshSingleHealth(
                                                  project.id,
                                                  service,
                                                  env.id
                                                )
                                              }
                                              title={`${health.httpStatus ? `Error (${health.httpStatus})` : 'Down / Error'}${health.message ? ` · ${health.message}` : ''} · ${health.targetUrl || resolvedHealthUrl} (click to recheck)`}
                                              aria-label={`Broken red heart error for ${service.name} in ${envLabel}${health.httpStatus ? ` (HTTP ${health.httpStatus})` : ''}, click to recheck`}
                                              className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-rose-500/15 transition-colors focus-visible:outline-2 focus-visible:outline-rose-400"
                                            >
                                              <HeartCrack
                                                className="h-4 w-4 text-rose-500 fill-rose-500/25"
                                                aria-hidden="true"
                                              />
                                            </button>
                                          )}
                                        </td>

                                        {/* Environment */}
                                        <td className="py-1.5 px-3 whitespace-nowrap">
                                          <span className="text-slate-200 font-medium">
                                            {envLabel}
                                          </span>
                                          <span className="ml-1.5 font-mono text-[10px] text-slate-500">
                                            {env.code}
                                          </span>
                                        </td>

                                        {/* Base URL */}
                                        <td className="py-1.5 px-3 max-w-[360px]">
                                          {baseUrl ? (
                                            <div className="flex items-center gap-1 min-w-0">
                                              <span
                                                title={resolvedHealthUrl || baseUrl}
                                                className="font-mono text-[11px] text-slate-300 truncate"
                                              >
                                                {baseUrl}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleCopy(baseUrl, urlCopyId)
                                                }
                                                aria-label={`Copy URL for ${service.name} in ${envLabel}`}
                                                className="shrink-0 p-0.5 rounded text-slate-500 hover:text-sky-300 transition-colors"
                                              >
                                                {copiedId === urlCopyId ? (
                                                  <Check className="h-3 w-3 text-emerald-400" />
                                                ) : (
                                                  <Copy className="h-3 w-3" />
                                                )}
                                              </button>
                                              {isSafeDisplayUrl(
                                                resolvedHealthUrl || baseUrl
                                              ) && (
                                                <a
                                                  href={resolvedHealthUrl || baseUrl}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  aria-label={`Open health URL for ${service.name} in ${envLabel}`}
                                                  className="shrink-0 p-0.5 rounded text-slate-500 hover:text-sky-300 transition-colors"
                                                >
                                                  <ExternalLink className="h-3 w-3" />
                                                </a>
                                              )}
                                            </div>
                                          ) : (
                                            <span className="text-[11px] text-slate-600">
                                              Not set
                                            </span>
                                          )}
                                        </td>

                                        {/* Database */}
                                        <td className="py-1.5 px-3 whitespace-nowrap">
                                          {dbName ? (
                                            <div className="flex items-center gap-1">
                                              <Database
                                                className="h-3 w-3 text-slate-500 shrink-0"
                                                aria-hidden="true"
                                              />
                                              <span className="font-mono text-[11px] text-slate-300">
                                                {dbName}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleCopy(dbName, dbCopyId)
                                                }
                                                aria-label={`Copy database name ${dbName}`}
                                                className="p-0.5 rounded text-slate-500 hover:text-sky-300 transition-colors"
                                              >
                                                {copiedId === dbCopyId ? (
                                                  <Check className="h-3 w-3 text-emerald-400" />
                                                ) : (
                                                  <Copy className="h-3 w-3" />
                                                )}
                                              </button>
                                            </div>
                                          ) : (
                                            <span className="text-slate-600">—</span>
                                          )}
                                        </td>

                                        {/* Actions (last column, spanned per service) */}
                                        {isFirstRowOfService ? (
                                          <td
                                            rowSpan={projectEnvs.length}
                                            className="py-1.5 px-3 align-middle text-right whitespace-nowrap border-l border-slate-800/50"
                                          >
                                            <div className="inline-flex items-center gap-0.5">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  openServiceModal(project, service)
                                                }
                                                aria-label={`Edit service ${service.name} in ${displayName}`}
                                                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-800/80 hover:text-slate-100 transition-colors"
                                              >
                                                <Pencil className="h-3 w-3" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setDeleteTarget({
                                                    type: 'service',
                                                    project,
                                                    service,
                                                  })
                                                }
                                                aria-label={`Delete service ${service.name} from ${displayName}`}
                                                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                                              >
                                                <Trash2 className="h-3 w-3" />
                                              </button>
                                            </div>
                                          </td>
                                        ) : null}
                                      </tr>
                                    );
                                  })
                                )}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            );
          })}
        </div>
      )}

      {/* Create / Edit Project Modal */}
      <ModalShell
        open={isProjectModalOpen}
        title={
          editingProject
            ? `Edit Project: ${editingProject.nameEn || editingProject.nameFa}`
            : 'New Project'
        }
        subtitle="Set project metadata and choose which deployment environments it runs in."
        onClose={closeProjectModal}
      >
        <ProjectForm
          key={editingProject?.id ?? 'new-project'}
          editingProject={editingProject}
          orderedEnvs={orderedEnvs}
          onCancel={closeProjectModal}
          onSave={(project) => {
            onSaveProject(project);
            closeProjectModal();
          }}
        />
      </ModalShell>

      {/* Create / Edit Sub-Service Modal */}
      <ModalShell
        open={serviceModalProject !== null}
        title={
          editingService
            ? `Edit Sub-Service: ${editingService.name}`
            : `Add Sub-Service to ${serviceModalProject?.nameEn || serviceModalProject?.nameFa || ''}`
        }
        subtitle={`Default team health check path: ${defaultHealthPath} (can be overridden per service)`}
        onClose={closeServiceModal}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleServiceSubmit} className="space-y-5">
          {svcError && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
              {svcError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="svc-name"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Service / Repo Name *
              </label>
              <input
                id="svc-name"
                type="text"
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                placeholder="API"
                className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="svc-kind"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Service Type
              </label>
              <input
                id="svc-kind"
                type="text"
                value={svcKind}
                onChange={(e) => setSvcKind(e.target.value)}
                placeholder="REST Service / Worker / Web"
                className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="svc-health-override"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Custom Health Path (Optional)
              </label>
              <input
                id="svc-health-override"
                type="text"
                value={svcHealthOverride}
                onChange={(e) => setSvcHealthOverride(e.target.value)}
                placeholder={`Default: ${defaultHealthPath}`}
                className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="svc-desc"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Description
            </label>
            <input
              id="svc-desc"
              type="text"
              value={svcDesc}
              onChange={(e) => setSvcDesc(e.target.value)}
              placeholder="Role of this repository or service in the project"
              className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
            />
          </div>

          {/* Per-environment config rows */}
          <div className="space-y-3 pt-2 border-t border-slate-800/80">
            <h3 className="text-xs font-semibold text-slate-200">
              Environment Endpoints & Databases
            </h3>
            <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800/80 bg-[#040710]/85">
              {orderedEnvs
                .filter((env) =>
                  serviceModalProject?.environmentIds.includes(env.id)
                )
                .map((env) => {
                  const cfg = svcEnvConfigs[env.id] || {
                    envId: env.id,
                    baseUrl: '',
                    databaseName: '',
                  };
                  return (
                    <div
                      key={env.id}
                      className="p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                    >
                      <div className="sm:col-span-2">
                        <p className="text-xs font-semibold text-slate-100">
                          {env.nameEn || env.nameFa}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {env.code}
                        </p>
                      </div>
                      <div className="sm:col-span-6">
                        <label
                          htmlFor={`env-url-${env.id}`}
                          className="block text-[11px] text-slate-400 mb-1"
                        >
                          Base URL
                        </label>
                        <input
                          id={`env-url-${env.id}`}
                          type="text"
                          value={cfg.baseUrl}
                          onChange={(e) =>
                            setSvcEnvConfigs((prev) => ({
                              ...prev,
                              [env.id]: { ...cfg, baseUrl: e.target.value },
                            }))
                          }
                          placeholder="https://dev-api.example.com"
                          className="w-full h-9 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label
                          htmlFor={`env-db-${env.id}`}
                          className="block text-[11px] text-slate-400 mb-1"
                        >
                          Database Name
                        </label>
                        <input
                          id={`env-db-${env.id}`}
                          type="text"
                          value={cfg.databaseName}
                          onChange={(e) =>
                            setSvcEnvConfigs((prev) => ({
                              ...prev,
                              [env.id]: { ...cfg, databaseName: e.target.value },
                            }))
                          }
                          placeholder="CRS_Dev_DB"
                          className="w-full h-9 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-800/80">
            <button
              type="button"
              onClick={closeServiceModal}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-sky-500 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
            >
              {editingService ? 'Save Service' : 'Add Service'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Delete Confirmation Modal */}
      <ModalShell
        open={deleteTarget !== null}
        title="Confirm Deletion"
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-5">
            <p className="text-sm text-slate-300 leading-relaxed">
              {deleteTarget.type === 'project'
                ? `Are you sure you want to delete project "${deleteTarget.project.nameEn || deleteTarget.project.nameFa}" and all of its sub-services?`
                : `Are you sure you want to delete service "${deleteTarget.service.name}" from "${deleteTarget.project.nameEn || deleteTarget.project.nameFa}"?`}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteTarget.type === 'project') {
                    onDeleteProject(deleteTarget.project.id);
                  } else {
                    onDeleteService(
                      deleteTarget.project.id,
                      deleteTarget.service.id
                    );
                  }
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-500 text-xs font-semibold text-white hover:bg-rose-400 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

function ProjectForm({
  editingProject,
  orderedEnvs,
  onCancel,
  onSave,
}: {
  editingProject: ProjectItem | null;
  orderedEnvs: EnvironmentItem[];
  onCancel: () => void;
  onSave: (project: ProjectItem) => void;
}) {
  const [projNameEn, setProjNameEn] = useState(editingProject?.nameEn ?? '');
  const [projNameFa, setProjNameFa] = useState(
    editingProject && editingProject.nameFa !== editingProject.nameEn
      ? editingProject.nameFa
      : ''
  );
  const [projShortCode, setProjShortCode] = useState(
    editingProject?.shortCode ?? ''
  );
  const [projDesc, setProjDesc] = useState(editingProject?.description ?? '');
  const [projEnvIds, setProjEnvIds] = useState<string[]>(
    editingProject ? [...editingProject.environmentIds] : orderedEnvs.map((e) => e.id)
  );
  const [projError, setProjError] = useState('');

  const toggleProjEnv = (envId: string) => {
    setProjEnvIds((prev) =>
      prev.includes(envId)
        ? prev.filter((id) => id !== envId)
        : [...prev, envId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projNameEn.trim()) {
      setProjError('Project name is required.');
      return;
    }
    if (!projShortCode.trim()) {
      setProjError('Short code is required.');
      return;
    }
    const chosenEnvs = projEnvIds.filter((id) =>
      orderedEnvs.some((env) => env.id === id)
    );
    if (chosenEnvs.length === 0) {
      setProjError('Select at least one active environment.');
      return;
    }

    const cleanNameEn = projNameEn.trim();
    const cleanNameFa = projNameFa.trim() || cleanNameEn;

    onSave({
      id: editingProject?.id || generateId('proj'),
      nameEn: cleanNameEn,
      nameFa: cleanNameFa,
      shortCode: projShortCode.trim().toUpperCase(),
      description: projDesc.trim(),
      environmentIds: chosenEnvs,
      services: editingProject?.services || [],
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {projError && (
        <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
          {projError}
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="proj-name-en"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Project Name *
          </label>
          <input
            id="proj-name-en"
            type="text"
            value={projNameEn}
            onChange={(e) => setProjNameEn(e.target.value)}
            placeholder="e.g. Credit Scoring"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="proj-name-fa"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Local / Alternate Name (Optional)
          </label>
          <input
            id="proj-name-fa"
            type="text"
            value={projNameFa}
            onChange={(e) => setProjNameFa(e.target.value)}
            placeholder="Optional alternate label"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label
            htmlFor="proj-short-code"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Short Code *
          </label>
          <input
            id="proj-short-code"
            type="text"
            maxLength={12}
            value={projShortCode}
            onChange={(e) => setProjShortCode(e.target.value)}
            placeholder="CRS"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-sm uppercase text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <label
            htmlFor="proj-desc"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Description
          </label>
          <input
            id="proj-desc"
            type="text"
            value={projDesc}
            onChange={(e) => setProjDesc(e.target.value)}
            placeholder="Brief overview of what this project does"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <p className="text-xs font-medium text-slate-300 mb-2">
          Active Environments *
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {orderedEnvs.map((env) => {
            const checked = projEnvIds.includes(env.id);
            return (
              <label
                key={env.id}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                  checked
                    ? 'border-sky-500/60 bg-sky-500/12 text-slate-100'
                    : 'border-slate-800 bg-[#03050c] text-slate-400 hover:border-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleProjEnv(env.id)}
                  className="h-4 w-4 rounded accent-sky-400"
                />
                <span className="text-xs font-medium">
                  {env.nameEn || env.nameFa}
                </span>
                <span className="font-mono text-[11px] text-slate-500 ml-auto">
                  {env.code}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-800/80">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-lg bg-sky-500 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
        >
          {editingProject ? 'Save Changes' : 'Create Project'}
        </button>
      </div>
    </form>
  );
}
