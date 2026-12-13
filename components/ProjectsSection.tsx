'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Database,
  ExternalLink,
  FolderGit2,
  GripVertical,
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
  isHealthCheckEnabled,
  isSafeDisplayUrl,
  moveItemInList,
  normalizeServicePort,
  reorderItemInList,
  resolveServiceUrl,
  sortEnvironments,
} from '@/lib/team-logic';
import ModalShell from './ModalShell';
import HoverTooltip from './HoverTooltip';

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
  onReorderProjects: (nextProjects: ProjectItem[]) => void;
  onSaveService: (projectId: string, service: ProjectSubService) => void;
  onDeleteService: (projectId: string, serviceId: string) => void;
  onReorderServices: (
    projectId: string,
    nextServices: ProjectSubService[]
  ) => void;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
  onOpenCreateModal: () => void;
  onNotify: (msg: string) => void;
}

function ServiceHealthIndicator({
  health,
  targetUrl,
  serviceName,
  envLabel,
  onRecheck,
  compact = false,
}: {
  health?: HealthCheckResult;
  targetUrl: string;
  serviceName: string;
  envLabel: string;
  onRecheck: () => void;
  compact?: boolean;
}) {
  if (!targetUrl || health?.status === 'unconfigured') return null;

  const status = health?.status ?? 'idle';
  const labels = {
    idle: 'Check health',
    checking: 'Checking health',
    ok: 'Healthy heart',
    error: 'Broken red heart error',
    skipped: 'Health check skipped',
  };
  const colors = {
    idle: 'text-slate-300 fill-none hover:bg-slate-800/80',
    checking: 'text-sky-400 fill-none hover:bg-slate-800/80 motion-safe:animate-pulse',
    ok: 'text-emerald-400 fill-emerald-400 hover:bg-emerald-500/15',
    error: 'text-rose-500 fill-rose-500/25 hover:bg-rose-500/18',
    skipped: 'text-slate-400 fill-none hover:bg-slate-800/80',
  };
  const tooltipAccent: Record<typeof status, 'sky' | 'emerald' | 'rose' | 'slate'> = {
    idle: 'slate',
    checking: 'sky',
    ok: 'emerald',
    error: 'rose',
    skipped: 'slate',
  };
  const Icon = status === 'error' ? HeartCrack : Heart;
  const responseCode = status === 'error' && health?.httpStatus ? ` (HTTP ${health.httpStatus})` : '';
  const latencySuffix =
    status === 'ok' && typeof health?.latencyMs === 'number'
      ? ` · ${health.latencyMs}ms`
      : '';
  const statusTitle =
    status === 'ok'
      ? `Healthy${latencySuffix}`
      : status === 'error'
        ? `${health?.message || 'Unhealthy'}${responseCode}`
        : status === 'checking'
          ? 'Checking health...'
          : status === 'skipped'
            ? health?.message || 'Health check skipped'
            : 'Not checked yet';

  return (
    <HoverTooltip
      label={statusTitle}
      value={health?.targetUrl || targetUrl}
      hint="Click to recheck"
      accent={tooltipAccent[status]}
    >
      <button
        type="button"
        onClick={onRecheck}
        aria-label={`${labels[status]} for ${serviceName} in ${envLabel}${responseCode}`}
        className={`inline-flex items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-current ${compact ? 'h-6 w-6' : 'h-7 w-7'} ${colors[status]}`}
      >
        <Icon
          className="h-4 w-4 fill-inherit"
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>
    </HoverTooltip>
  );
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
  onReorderProjects,
  onSaveService,
  onDeleteService,
  onReorderServices,
  createModalOpen,
  onCloseCreateModal,
  onOpenCreateModal,
  onNotify,
}: ProjectsSectionProps) {
  const orderedEnvs = useMemo(() => sortEnvironments(environments), [environments]);
  const envById = useMemo(() => {
    const map = new Map<string, EnvironmentItem>();
    for (const env of environments) map.set(env.id, env);
    return map;
  }, [environments]);
  const [searchQuery, setSearchQuery] = useState('');
  const [envFilter, setEnvFilter] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedProjectIds, setExpandedProjectIds] = useState<
    Record<string, boolean>
  >({});

  // Drag-and-drop reorder state for projects and sub-services
  const [dragProjectId, setDragProjectId] = useState<string | null>(null);
  const [dragOverProjectId, setDragOverProjectId] = useState<string | null>(null);
  const [dragService, setDragService] = useState<{
    projectId: string;
    serviceId: string;
  } | null>(null);
  const [dragOverService, setDragOverService] = useState<{
    projectId: string;
    serviceId: string;
  } | null>(null);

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
  const [svcDisableHealthCheck, setSvcDisableHealthCheck] = useState(false);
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
    () => filterProjects(projects, searchQuery, envFilter, environments),
    [projects, searchQuery, envFilter, environments]
  );
  const visibleProjectIds = useMemo(
    () => filteredProjects.map((p) => p.id),
    [filteredProjects]
  );

  const handleMoveProject = (projectId: string, direction: 'up' | 'down') => {
    const next = moveItemInList(projects, projectId, direction, visibleProjectIds);
    if (next !== projects) {
      onReorderProjects(next);
    }
  };

  const handleDropProject = (targetProjectId: string) => {
    if (dragProjectId && dragProjectId !== targetProjectId) {
      const next = reorderItemInList(projects, dragProjectId, targetProjectId);
      if (next !== projects) {
        onReorderProjects(next);
      }
    }
    setDragProjectId(null);
    setDragOverProjectId(null);
  };

  const handleMoveService = (
    project: ProjectItem,
    serviceId: string,
    direction: 'up' | 'down'
  ) => {
    const next = moveItemInList(project.services, serviceId, direction);
    if (next !== project.services) {
      onReorderServices(project.id, next);
    }
  };

  const handleDropService = (project: ProjectItem, targetServiceId: string) => {
    if (
      dragService &&
      dragService.projectId === project.id &&
      dragService.serviceId !== targetServiceId
    ) {
      const next = reorderItemInList(
        project.services,
        dragService.serviceId,
        targetServiceId
      );
      if (next !== project.services) {
        onReorderServices(project.id, next);
      }
    }
    setDragService(null);
    setDragOverService(null);
  };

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
        if (!isHealthCheckEnabled(s)) continue;
        for (const envId of p.environmentIds) {
          const cfg = s.envConfigs[envId];
          if (!isHealthCheckEnabled(s, cfg)) continue;
          const effectiveUrl = resolveServiceUrl(envById.get(envId)?.baseUrl, cfg);
          if (!effectiveUrl) continue;
          const res = healthMap[getHealthKey(p.id, s.id, envId)];
          if (res?.status === 'unconfigured' || res?.status === 'skipped') continue;
          totalChecks += 1;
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
  }, [projects, healthMap, envById]);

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
    setSvcDisableHealthCheck(Boolean(existing?.disableHealthCheck));
    const initialConfigs: Record<string, ServiceEnvConfig> = {};
    for (const env of orderedEnvs) {
      if (!project.environmentIds.includes(env.id)) continue;
      initialConfigs[env.id] = existing?.envConfigs[env.id]
        ? {
            ...existing.envConfigs[env.id],
            port: existing.envConfigs[env.id].port || '',
          }
        : { envId: env.id, baseUrl: '', port: '', databaseName: '' };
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
      const rawUrl = cfg.baseUrl.trim();
      const rawPort = cfg.port?.trim() || '';
      const envName =
        envById.get(envId)?.nameEn || envById.get(envId)?.code || envId;

      if (rawUrl && !isSafeDisplayUrl(rawUrl)) {
        setSvcError(
          `Custom URL for ${envName} must start with http://, https://, or /.`
        );
        return;
      }

      const normalizedPort = rawPort ? normalizeServicePort(rawPort) : '';
      if (rawPort && !normalizedPort) {
        setSvcError(`Port for ${envName} must be a valid number (1–65535).`);
        return;
      }

      cleanedConfigs[envId] = {
        envId,
        baseUrl: rawUrl,
        ...(normalizedPort ? { port: normalizedPort } : {}),
        databaseName: cfg.databaseName.trim(),
        ...(cfg.healthPathOverride?.trim()
          ? { healthPathOverride: cfg.healthPathOverride.trim() }
          : {}),
        ...(cfg.disableHealthCheck ? { disableHealthCheck: true } : {}),
      };
    }

    const nextService: ProjectSubService = {
      id: editingService?.id || generateId('svc'),
      name: svcName.trim(),
      kind: svcKind.trim() || 'Service',
      description: svcDesc.trim(),
      ...(svcHealthOverride.trim() && !svcDisableHealthCheck
        ? { healthPathOverride: svcHealthOverride.trim() }
        : {}),
      ...(svcDisableHealthCheck ? { disableHealthCheck: true } : {}),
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
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      // Fallback below handles internal HTTP origins where navigator.clipboard is restricted.
    }
    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedId(id);
      onNotify(`Copied: ${text}`);
      window.setTimeout(
        () => setCopiedId((prev) => (prev === id ? null : prev)),
        1500
      );
    } else {
      onNotify('Could not copy automatically');
    }
  };

  return (
    <div className="space-y-3">
      {/* Ultra-compact single-row toolbar: Search + Env Filter + Quiet Summary + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects, services, URLs, DB..."
              aria-label="Search projects"
              className="w-full h-9 rounded-md bg-[#0b1120] border border-slate-700/85 pl-8.5 pr-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none transition-colors"
            />
          </div>

          <div
            className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#0b1120] border border-slate-700/85 overflow-x-auto"
            role="group"
            aria-label="Filter by environment"
          >
            <button
              type="button"
              onClick={() => setEnvFilter('all')}
              className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                envFilter === 'all'
                  ? 'bg-sky-500/22 text-sky-200'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              All
            </button>
            {orderedEnvs.map((env) => (
              <button
                key={env.id}
                type="button"
                onClick={() => setEnvFilter(env.id)}
                className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  envFilter === env.id
                    ? 'bg-sky-500/22 text-sky-200'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {env.nameEn || env.nameFa}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Inline unboxed workspace metrics */}
          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-300 tabular-nums">
            <span>
              <strong className="font-semibold text-white">
                {stats.totalProjects}
              </strong>{' '}
              projects
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span>
              <strong className="font-semibold text-white">
                {stats.totalServices}
              </strong>{' '}
              services
            </span>
            {stats.checkedCount > 0 && (
              <>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-emerald-400 font-medium">
                  {stats.healthyChecks}/{stats.totalChecks} healthy
                </span>
              </>
            )}
            {stats.failingChecks > 0 && (
              <>
                <span className="text-slate-600" aria-hidden="true">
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
                className="h-9 rounded-md border border-slate-700/85 bg-[#0b1120] px-3 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {allExpanded ? 'Collapse All' : 'Expand All'}
              </button>
            )}
            <button
              type="button"
              onClick={onRefreshAllHealth}
              disabled={isCheckingAll}
              className="h-9 inline-flex items-center gap-1.5 rounded-md border border-slate-700/85 bg-[#0b1120] px-3 text-xs font-medium text-slate-200 hover:border-sky-400 hover:text-sky-200 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isCheckingAll ? 'animate-spin text-sky-400' : ''}`}
              />
              <span>{isCheckingAll ? 'Checking...' : 'Check All'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty state */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-lg border border-slate-700/80 bg-[#0a101d] px-6 py-12 text-center">
          <FolderGit2 className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <h3 className="mt-3 text-sm font-semibold text-slate-100">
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
              <Plus className="h-4 w-4" />
              <span>Create First Project</span>
            </button>
          )}
        </div>
      ) : (
        /* Unified compact expandable project list */
        <div className="rounded-lg border border-slate-700/80 bg-[#0a101d] divide-y divide-slate-800 overflow-hidden">
          {filteredProjects.map((project, projectIdx) => {
            const displayName = project.nameEn || project.nameFa;
            const hasLocalAlias =
              Boolean(project.nameFa) && project.nameFa !== project.nameEn;
            const isExpanded = Boolean(expandedProjectIds[project.id]);
            const isCheckingProject = Boolean(checkingProjectIds[project.id]);
            const canMoveProjectUp = projectIdx > 0;
            const canMoveProjectDown = projectIdx < filteredProjects.length - 1;
            const isProjectDragTarget =
              dragProjectId !== null &&
              dragProjectId !== project.id &&
              dragOverProjectId === project.id;

            const projectEnvs = orderedEnvs.filter((env) => {
              if (!project.environmentIds.includes(env.id)) return false;
              if (envFilter !== 'all' && env.id !== envFilter) return false;
              return true;
            });
            const singleSelectedEnv =
              envFilter !== 'all' && projectEnvs.length === 1
                ? projectEnvs[0]
                : null;

            // Compute per-project live health summary
            let projTotalEndpoints = 0;
            let projOk = 0;
            let projErr = 0;
            let projChecking = isCheckingProject;
            for (const svc of project.services) {
              if (!isHealthCheckEnabled(svc)) continue;
              for (const envId of project.environmentIds) {
                const cfg = svc.envConfigs[envId];
                if (!isHealthCheckEnabled(svc, cfg)) continue;
                const effectiveUrl = resolveServiceUrl(
                  envById.get(envId)?.baseUrl,
                  cfg
                );
                if (!effectiveUrl) continue;
                const res = healthMap[getHealthKey(project.id, svc.id, envId)];
                if (res?.status === 'unconfigured' || res?.status === 'skipped') continue;
                projTotalEndpoints += 1;
                if (res?.status === 'checking') projChecking = true;
                else if (res?.status === 'ok') projOk += 1;
                else if (res?.status === 'error') projErr += 1;
              }
            }
            const projCheckedCount = projOk + projErr;

            return (
              <section
                key={project.id}
                data-testid={`project-card-${project.id}`}
                aria-label={`Project ${displayName}`}
                onDragOver={(e) => {
                  if (!dragProjectId || dragProjectId === project.id) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverProjectId !== project.id) {
                    setDragOverProjectId(project.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverProjectId === project.id) {
                    setDragOverProjectId(null);
                  }
                }}
                onDrop={(e) => {
                  if (!dragProjectId) return;
                  e.preventDefault();
                  handleDropProject(project.id);
                }}
                className={`transition-colors ${
                  isProjectDragTarget
                    ? 'ring-2 ring-inset ring-sky-400/80 bg-sky-500/[0.06]'
                    : ''
                } ${dragProjectId === project.id ? 'opacity-60' : ''}`}
              >
                {/* Compact clickable project row */}
                <div
                  className={`flex items-center justify-between gap-2.5 px-3 sm:px-4 py-2.5 transition-colors ${
                    isExpanded
                      ? 'bg-sky-500/[0.08]'
                      : 'hover:bg-slate-800/35'
                  }`}
                >
                  {filteredProjects.length > 1 && (
                    <HoverTooltip label="Drag to reorder project" accent="slate">
                      <span
                        draggable
                        onDragStart={(e) => {
                          setDragProjectId(project.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', project.id);
                        }}
                        onDragEnd={() => {
                          setDragProjectId(null);
                          setDragOverProjectId(null);
                        }}
                        aria-label={`Drag to reorder project ${displayName}`}
                        className="inline-flex h-7 w-5 shrink-0 items-center justify-center rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800/80 cursor-grab active:cursor-grabbing transition-colors"
                      >
                        <GripVertical className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </HoverTooltip>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleProjectExpand(project)}
                    aria-expanded={isExpanded}
                    aria-controls={`project-panel-${project.id}`}
                    className="flex-1 min-w-0 flex items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-sky-400 rounded-sm"
                  >
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                        isExpanded
                          ? 'rotate-90 text-sky-400'
                          : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />

                    <div className="min-w-0 flex items-baseline gap-2 flex-1">
                      <h2 className="text-sm font-semibold text-white truncate shrink-0">
                        {displayName}
                      </h2>
                      {hasLocalAlias && (
                        <span className="hidden sm:inline text-xs text-slate-400 truncate">
                          {project.nameFa}
                        </span>
                      )}
                      <span className="font-mono text-xs font-semibold text-sky-400 shrink-0">
                        {project.shortCode}
                      </span>
                      {project.description && (
                        <span className="hidden xl:inline text-xs text-slate-400 truncate">
                          — {project.description}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Right compact metadata + live per-project health + quick actions */}
                  <div className="flex items-center gap-3 shrink-0">
                    {/* Active environments (unboxed mono) */}
                    <div className="hidden md:flex items-center gap-1 font-mono text-xs text-slate-400">
                      {orderedEnvs
                        .filter((env) => project.environmentIds.includes(env.id))
                        .map((env, idx, arr) => (
                          <span key={env.id} className="inline-flex items-center gap-1">
                            <span>{env.code}</span>
                            {idx < arr.length - 1 && (
                              <span className="text-slate-600" aria-hidden="true">
                                ·
                              </span>
                            )}
                          </span>
                        ))}
                    </div>

                    <span className="hidden sm:inline text-slate-700" aria-hidden="true">
                      |
                    </span>

                    {/* Service count */}
                    <span className="hidden sm:inline text-xs text-slate-300 tabular-nums whitespace-nowrap">
                      {project.services.length}{' '}
                      {project.services.length === 1 ? 'svc' : 'svcs'}
                    </span>

                    {/* Per-project health status summary */}
                    <div className="hidden sm:flex min-w-[96px] items-center justify-end gap-1.5 text-xs tabular-nums whitespace-nowrap">
                      {projTotalEndpoints === 0 ? (
                        <span className="text-slate-500">No health checks</span>
                      ) : projChecking ? (
                        <span className="inline-flex items-center gap-1 text-sky-300">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          <span>Checking...</span>
                        </span>
                      ) : projCheckedCount > 0 ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                            <Heart
                              className="h-4 w-4 fill-emerald-400 text-emerald-400"
                              aria-hidden="true"
                            />
                            <span>
                              {projOk}/{projTotalEndpoints}
                            </span>
                          </span>
                          {projErr > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-medium text-rose-400">
                              <HeartCrack
                                className="h-4 w-4 text-rose-500"
                                aria-hidden="true"
                              />
                              <span>{projErr}</span>
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          {projTotalEndpoints} checks
                        </span>
                      )}
                    </div>

                    {/* Row quick icon actions */}
                    <div className="flex items-center gap-0.5 pl-1.5 border-l border-slate-700/80">
                      {filteredProjects.length > 1 && (
                        <>
                          <HoverTooltip
                            label="Move project up"
                            accent="slate"
                            disabled={!canMoveProjectUp}
                          >
                            <button
                              type="button"
                              disabled={!canMoveProjectUp}
                              onClick={() => handleMoveProject(project.id, 'up')}
                              aria-label={`Move project ${displayName} up`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 disabled:text-slate-700 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                          </HoverTooltip>
                          <HoverTooltip
                            label="Move project down"
                            accent="slate"
                            disabled={!canMoveProjectDown}
                          >
                            <button
                              type="button"
                              disabled={!canMoveProjectDown}
                              onClick={() => handleMoveProject(project.id, 'down')}
                              aria-label={`Move project ${displayName} down`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 disabled:text-slate-700 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </HoverTooltip>
                        </>
                      )}
                      <HoverTooltip label="Refresh health checks" accent="sky">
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
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 transition-colors"
                        >
                          <RefreshCw
                            className={`h-4 w-4 ${projChecking ? 'animate-spin text-sky-400' : ''}`}
                          />
                        </button>
                      </HoverTooltip>
                      <HoverTooltip label="Add sub-service" accent="sky">
                        <button
                          type="button"
                          onClick={() => openServiceModal(project)}
                          aria-label={`Add sub-service to ${displayName}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-sky-500/15 hover:text-sky-300 transition-colors"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </HoverTooltip>
                      <HoverTooltip label="Edit project" accent="slate">
                        <button
                          type="button"
                          onClick={() => openEditProject(project)}
                          aria-label={`Edit project ${displayName}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </HoverTooltip>
                      <HoverTooltip label="Delete project" accent="rose">
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ type: 'project', project })
                          }
                          aria-label={`Delete project ${displayName}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </HoverTooltip>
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
                      transition={{ duration: 0.12 }}
                      className="border-t border-slate-800 bg-[#070b15]"
                    >
                      {project.services.length === 0 ? (
                        <div className="px-4 py-4 flex items-center justify-between gap-3 text-xs text-slate-300">
                          <span>
                            No sub-services configured for {displayName} yet.
                          </span>
                          <button
                            type="button"
                            onClick={() => openServiceModal(project)}
                            className="inline-flex items-center gap-1 font-medium text-sky-400 hover:text-sky-300"
                          >
                            <Plus className="h-4 w-4" />
                            <span>Add Sub-Service</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          {/* Mobile compact matrix view (< md) */}
                          <div className="md:hidden divide-y divide-slate-800">
                            {project.services.map((service, svcIdx) => (
                              <div key={service.id} className="px-3.5 py-2.5 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <Server
                                      className="h-4 w-4 text-sky-400 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="font-semibold text-[13px] text-white truncate">
                                      {service.name}
                                    </span>
                                    <span className="text-xs text-slate-400 truncate">
                                      · {service.kind}
                                    </span>
                                  </div>
                                  <div className="inline-flex items-center gap-0.5 shrink-0">
                                    {project.services.length > 1 && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={svcIdx === 0}
                                          onClick={() =>
                                            handleMoveService(project, service.id, 'up')
                                          }
                                          aria-label={`Move service ${service.name} up in ${displayName}`}
                                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 disabled:text-slate-700 disabled:cursor-not-allowed"
                                        >
                                          <ArrowUp className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={svcIdx === project.services.length - 1}
                                          onClick={() =>
                                            handleMoveService(project, service.id, 'down')
                                          }
                                          aria-label={`Move service ${service.name} down in ${displayName}`}
                                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 disabled:text-slate-700 disabled:cursor-not-allowed"
                                        >
                                          <ArrowDown className="h-3.5 w-3.5" />
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => openServiceModal(project, service)}
                                      aria-label={`Edit service ${service.name} in ${displayName}`}
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
                                    >
                                      <Pencil className="h-4 w-4" />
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
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-rose-500/15 hover:text-rose-400"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>

                                {singleSelectedEnv ? (
                                  (() => {
                                    const env = singleSelectedEnv;
                                    const cfg = service.envConfigs[env.id];
                                    const effectiveUrl = resolveServiceUrl(
                                      env.baseUrl,
                                      cfg
                                    );
                                    const dbName = cfg?.databaseName || '';
                                    const healthEnabled = isHealthCheckEnabled(
                                      service,
                                      cfg
                                    );
                                    const healthKey = getHealthKey(
                                      project.id,
                                      service.id,
                                      env.id
                                    );
                                    const health = healthMap[healthKey];
                                    const resolvedHealthUrl = healthEnabled
                                      ? buildHealthCheckUrl(
                                          effectiveUrl,
                                          defaultHealthPath,
                                          cfg?.healthPathOverride ||
                                            service.healthPathOverride
                                        )
                                      : '';
                                    const urlCopyId = `${healthKey}-url-mob`;
                                    const dbCopyId = `${healthKey}-db-mob`;
                                    const envLabel = env.nameEn || env.nameFa;

                                    return (
                                      <div className="space-y-1.5 rounded-md border border-slate-800 bg-[#0c1322] px-2.5 py-2 text-xs">
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                            <span className="font-mono text-xs font-semibold text-slate-300 shrink-0">
                                              {env.code}
                                            </span>
                                            {healthEnabled && resolvedHealthUrl && (
                                              <ServiceHealthIndicator
                                                health={health}
                                                targetUrl={resolvedHealthUrl}
                                                serviceName={service.name}
                                                envLabel={envLabel}
                                                onRecheck={() =>
                                                  onRefreshSingleHealth(
                                                    project.id,
                                                    service,
                                                    env.id
                                                  )
                                                }
                                                compact
                                              />
                                            )}
                                            {effectiveUrl &&
                                            isSafeDisplayUrl(effectiveUrl) ? (
                                              <a
                                                href={effectiveUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="font-mono text-xs text-sky-300 hover:text-sky-200 hover:underline underline-offset-2 break-all min-w-0"
                                              >
                                                {effectiveUrl}
                                              </a>
                                            ) : (
                                              <span className="text-slate-500">
                                                Not set
                                              </span>
                                            )}
                                          </div>
                                          {effectiveUrl &&
                                            isSafeDisplayUrl(effectiveUrl) && (
                                              <div className="inline-flex items-center gap-0.5 shrink-0">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleCopy(
                                                      effectiveUrl,
                                                      urlCopyId
                                                    )
                                                  }
                                                  aria-label={`Copy URL for ${service.name} in ${envLabel}`}
                                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 transition-colors"
                                                >
                                                  {copiedId === urlCopyId ? (
                                                    <Check
                                                      className="h-3.5 w-3.5 text-emerald-400"
                                                      aria-hidden="true"
                                                    />
                                                  ) : (
                                                    <Copy
                                                      className="h-3.5 w-3.5"
                                                      aria-hidden="true"
                                                    />
                                                  )}
                                                </button>
                                                <a
                                                  href={effectiveUrl}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  aria-label={`Open ${service.name} in ${envLabel}`}
                                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-sky-400 hover:bg-sky-500/18 hover:text-sky-300 transition-colors"
                                                >
                                                  <ExternalLink
                                                    className="h-3.5 w-3.5"
                                                    aria-hidden="true"
                                                  />
                                                </a>
                                              </div>
                                            )}
                                        </div>

                                        {dbName && (
                                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                              <Database
                                                className="h-3.5 w-3.5 text-slate-400 shrink-0"
                                                aria-hidden="true"
                                              />
                                              <span className="font-mono text-xs text-slate-200 truncate">
                                                {dbName}
                                              </span>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleCopy(dbName, dbCopyId)
                                              }
                                              aria-label={`Copy database name ${dbName}`}
                                              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 transition-colors shrink-0"
                                            >
                                              {copiedId === dbCopyId ? (
                                                <Check
                                                  className="h-3.5 w-3.5 text-emerald-400"
                                                  aria-hidden="true"
                                                />
                                              ) : (
                                                <Copy
                                                  className="h-3.5 w-3.5"
                                                  aria-hidden="true"
                                                />
                                              )}
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })()
                                ) : (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {projectEnvs.map((env) => {
                                      const cfg = service.envConfigs[env.id];
                                      const effectiveUrl = resolveServiceUrl(
                                        env.baseUrl,
                                        cfg
                                      );
                                      const dbName = cfg?.databaseName || '';
                                      const healthEnabled = isHealthCheckEnabled(
                                        service,
                                        cfg
                                      );
                                      const healthKey = getHealthKey(
                                        project.id,
                                        service.id,
                                        env.id
                                      );
                                      const health = healthMap[healthKey];
                                      const resolvedHealthUrl = healthEnabled
                                        ? buildHealthCheckUrl(
                                            effectiveUrl,
                                            defaultHealthPath,
                                            cfg?.healthPathOverride ||
                                              service.healthPathOverride
                                          )
                                        : '';
                                      const dbCopyId = `${healthKey}-db-mob`;
                                      const envLabel = env.nameEn || env.nameFa;
                                      const hasAnything = Boolean(
                                        effectiveUrl || dbName
                                      );
                                      const urlLabel =
                                        cfg?.port && !cfg.baseUrl
                                          ? `Service URL (Port ${cfg.port})`
                                          : 'Service URL';

                                      return (
                                        <div
                                          key={env.id}
                                          className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-[#0c1322] px-2 py-1 text-xs"
                                        >
                                          <span className="font-mono text-xs font-medium text-slate-300">
                                            {env.code}
                                          </span>
                                          {!hasAnything ? (
                                            <span className="text-slate-500 px-1">—</span>
                                          ) : (
                                            <>
                                              {healthEnabled && resolvedHealthUrl && (
                                                <ServiceHealthIndicator
                                                  health={health}
                                                  targetUrl={resolvedHealthUrl}
                                                  serviceName={service.name}
                                                  envLabel={envLabel}
                                                  onRecheck={() =>
                                                    onRefreshSingleHealth(
                                                      project.id,
                                                      service,
                                                      env.id
                                                    )
                                                  }
                                                  compact
                                                />
                                              )}
                                              {effectiveUrl &&
                                                isSafeDisplayUrl(effectiveUrl) && (
                                                  <HoverTooltip
                                                    label={urlLabel}
                                                    value={effectiveUrl}
                                                    hint="Click to open"
                                                    accent="sky"
                                                  >
                                                    <a
                                                      href={effectiveUrl}
                                                      target="_blank"
                                                      rel="noopener noreferrer"
                                                      aria-label={`Open ${service.name} in ${envLabel}`}
                                                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-sky-400 hover:bg-sky-500/18 hover:text-sky-300 transition-colors"
                                                    >
                                                      <ExternalLink
                                                        className="h-4 w-4"
                                                        aria-hidden="true"
                                                      />
                                                    </a>
                                                  </HoverTooltip>
                                                )}
                                              {dbName && (
                                                <HoverTooltip
                                                  label="Database"
                                                  value={dbName}
                                                  hint={
                                                    copiedId === dbCopyId
                                                      ? 'Copied!'
                                                      : 'Click to copy'
                                                  }
                                                  accent={
                                                    copiedId === dbCopyId
                                                      ? 'emerald'
                                                      : 'slate'
                                                  }
                                                >
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleCopy(dbName, dbCopyId)
                                                    }
                                                    aria-label={`Copy database name ${dbName}`}
                                                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 transition-colors"
                                                  >
                                                    {copiedId === dbCopyId ? (
                                                      <Check
                                                        className="h-4 w-4 text-emerald-400"
                                                        aria-hidden="true"
                                                      />
                                                    ) : (
                                                      <Database
                                                        className="h-4 w-4"
                                                        aria-hidden="true"
                                                      />
                                                    )}
                                                  </button>
                                                </HoverTooltip>
                                              )}
                                            </>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>

                          {/* Desktop matrix view (>= md): Full URL & DB in single-env mode, compact icon matrix in All mode */}
                          <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left border-collapse text-[13px]">
                              <thead>
                                <tr className="border-b border-slate-700/80 text-xs font-medium text-slate-300 bg-[#0d1424]">
                                  <th className="py-2 px-4 font-semibold whitespace-nowrap min-w-[210px]">
                                    Service / Repo
                                  </th>
                                  {singleSelectedEnv ? (
                                    <>
                                      <th className="py-2 px-2.5 text-center font-semibold whitespace-nowrap border-l border-slate-800 w-[68px]">
                                        Health
                                      </th>
                                      <th className="py-2 px-4 font-semibold whitespace-nowrap border-l border-slate-800">
                                        <HoverTooltip
                                          label={`${singleSelectedEnv.nameEn || singleSelectedEnv.nameFa} (${singleSelectedEnv.code}) Base URL`}
                                          value={singleSelectedEnv.baseUrl}
                                          accent="sky"
                                          disabled={!singleSelectedEnv.baseUrl}
                                        >
                                          <span className="inline-flex items-baseline gap-1.5 cursor-default">
                                            <span className="text-slate-100 font-semibold">
                                              {singleSelectedEnv.nameEn ||
                                                singleSelectedEnv.nameFa}
                                            </span>
                                            <span className="font-mono text-xs text-sky-400">
                                              {singleSelectedEnv.code}
                                            </span>
                                            <span className="text-slate-400 font-medium">
                                              · Service URL
                                            </span>
                                          </span>
                                        </HoverTooltip>
                                      </th>
                                      <th className="py-2 px-4 font-semibold whitespace-nowrap border-l border-slate-800 min-w-[200px]">
                                        Database
                                      </th>
                                    </>
                                  ) : (
                                    projectEnvs.map((env) => {
                                      const envLabel = env.nameEn || env.nameFa;
                                      return (
                                        <th
                                          key={env.id}
                                          className="py-2 px-3 text-center font-medium whitespace-nowrap border-l border-slate-800"
                                        >
                                          <HoverTooltip
                                            label={`${envLabel} (${env.code}) Base URL`}
                                            value={env.baseUrl}
                                            accent="sky"
                                            disabled={!env.baseUrl}
                                          >
                                            <span className="inline-flex items-baseline gap-1.5 cursor-default">
                                              <span className="text-slate-100 font-semibold">
                                                {envLabel}
                                              </span>
                                              <span className="font-mono text-xs text-slate-400">
                                                {env.code}
                                              </span>
                                            </span>
                                          </HoverTooltip>
                                        </th>
                                      );
                                    })
                                  )}
                                  <th className="py-2 px-3.5 font-semibold text-right whitespace-nowrap border-l border-slate-800 w-[132px]">
                                    Actions
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/90">
                                {project.services.map((service, svcIdx) => {
                                  const isSvcDragging =
                                    dragService?.projectId === project.id &&
                                    dragService?.serviceId === service.id;
                                  const isSvcDropTarget =
                                    dragService?.projectId === project.id &&
                                    dragService?.serviceId !== service.id &&
                                    dragOverService?.projectId === project.id &&
                                    dragOverService?.serviceId === service.id;

                                  return (
                                  <tr
                                    key={service.id}
                                    data-testid={`service-row-${service.id}`}
                                    onDragOver={(e) => {
                                      if (
                                        !dragService ||
                                        dragService.projectId !== project.id ||
                                        dragService.serviceId === service.id
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.stopPropagation();
                                      e.dataTransfer.dropEffect = 'move';
                                      if (
                                        dragOverService?.projectId !== project.id ||
                                        dragOverService?.serviceId !== service.id
                                      ) {
                                        setDragOverService({
                                          projectId: project.id,
                                          serviceId: service.id,
                                        });
                                      }
                                    }}
                                    onDragLeave={(e) => {
                                      e.stopPropagation();
                                      if (
                                        dragOverService?.projectId === project.id &&
                                        dragOverService?.serviceId === service.id
                                      ) {
                                        setDragOverService(null);
                                      }
                                    }}
                                    onDrop={(e) => {
                                      if (
                                        !dragService ||
                                        dragService.projectId !== project.id
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleDropService(project, service.id);
                                    }}
                                    className={`transition-colors ${
                                      isSvcDropTarget
                                        ? 'bg-sky-500/15 outline outline-1 -outline-offset-1 outline-sky-400/80'
                                        : 'hover:bg-slate-800/30'
                                    } ${isSvcDragging ? 'opacity-55' : ''}`}
                                  >
                                    {/* Service / Repo (1 compact row per service) */}
                                    <td className="py-2 px-3 align-middle max-w-[300px]">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {project.services.length > 1 && (
                                          <HoverTooltip
                                            label="Drag to reorder service"
                                            accent="slate"
                                          >
                                            <span
                                              draggable
                                              onDragStart={(e) => {
                                                e.stopPropagation();
                                                setDragService({
                                                  projectId: project.id,
                                                  serviceId: service.id,
                                                });
                                                e.dataTransfer.effectAllowed = 'move';
                                                e.dataTransfer.setData(
                                                  'text/plain',
                                                  service.id
                                                );
                                              }}
                                              onDragEnd={(e) => {
                                                e.stopPropagation();
                                                setDragService(null);
                                                setDragOverService(null);
                                              }}
                                              aria-label={`Drag to reorder service ${service.name}`}
                                              className="inline-flex h-6 w-4 shrink-0 items-center justify-center rounded text-slate-600 hover:text-slate-200 hover:bg-slate-800 cursor-grab active:cursor-grabbing transition-colors"
                                            >
                                              <GripVertical
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                              />
                                            </span>
                                          </HoverTooltip>
                                        )}
                                        <HoverTooltip
                                          label={service.name}
                                          value={service.description}
                                          accent="slate"
                                          disabled={!service.description}
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <Server
                                              className="h-4 w-4 text-sky-400 shrink-0"
                                              aria-hidden="true"
                                            />
                                            <span className="font-semibold text-white truncate">
                                              {service.name}
                                            </span>
                                            <span className="text-xs text-slate-400 truncate">
                                              · {service.kind}
                                            </span>
                                          </div>
                                        </HoverTooltip>
                                      </div>
                                    </td>

                                    {singleSelectedEnv ? (
                                      (() => {
                                        const env = singleSelectedEnv;
                                        const cfg = service.envConfigs[env.id];
                                        const effectiveUrl = resolveServiceUrl(
                                          env.baseUrl,
                                          cfg
                                        );
                                        const dbName = cfg?.databaseName || '';
                                        const healthEnabled = isHealthCheckEnabled(
                                          service,
                                          cfg
                                        );
                                        const healthKey = getHealthKey(
                                          project.id,
                                          service.id,
                                          env.id
                                        );
                                        const health = healthMap[healthKey];
                                        const resolvedHealthUrl = healthEnabled
                                          ? buildHealthCheckUrl(
                                              effectiveUrl,
                                              defaultHealthPath,
                                              cfg?.healthPathOverride ||
                                                service.healthPathOverride
                                            )
                                          : '';
                                        const urlCopyId = `${healthKey}-url`;
                                        const dbCopyId = `${healthKey}-db`;
                                        const envLabel = env.nameEn || env.nameFa;
                                        const urlLabel =
                                          cfg?.port && !cfg.baseUrl
                                            ? `Service URL (Port ${cfg.port})`
                                            : 'Service URL';

                                        return (
                                          <>
                                            {/* Health column */}
                                            <td
                                              data-testid={`health-cell-${service.id}-${env.id}`}
                                              className="py-1.5 px-2.5 text-center align-middle whitespace-nowrap border-l border-slate-800/80"
                                            >
                                              {healthEnabled && resolvedHealthUrl ? (
                                                <ServiceHealthIndicator
                                                  health={health}
                                                  targetUrl={resolvedHealthUrl}
                                                  serviceName={service.name}
                                                  envLabel={envLabel}
                                                  onRecheck={() =>
                                                    onRefreshSingleHealth(
                                                      project.id,
                                                      service,
                                                      env.id
                                                    )
                                                  }
                                                />
                                              ) : (
                                                <span className="text-slate-600">—</span>
                                              )}
                                            </td>

                                            {/* Full Service URL column */}
                                            <td
                                              data-testid={`url-cell-${service.id}-${env.id}`}
                                              className="py-1.5 px-4 align-middle border-l border-slate-800/80"
                                            >
                                              {effectiveUrl &&
                                              isSafeDisplayUrl(effectiveUrl) ? (
                                                <div className="flex items-center gap-2 min-w-0">
                                                  <HoverTooltip
                                                    label={urlLabel}
                                                    value={effectiveUrl}
                                                    hint="Click to open"
                                                    accent="sky"
                                                  >
                                                    <a
                                                      href={effectiveUrl}
                                                      target="_blank"
                                                      rel="noopener noreferrer"
                                                      aria-label={`Open site for ${service.name} in ${envLabel}`}
                                                      className="font-mono text-[13px] text-sky-300 hover:text-sky-200 hover:underline underline-offset-2 truncate max-w-[480px] inline-block align-middle"
                                                    >
                                                      {effectiveUrl}
                                                    </a>
                                                  </HoverTooltip>
                                                  <div className="inline-flex items-center gap-0.5 shrink-0">
                                                    <HoverTooltip
                                                      label="Copy URL"
                                                      value={effectiveUrl}
                                                      hint={
                                                        copiedId === urlCopyId
                                                          ? 'Copied!'
                                                          : 'Click to copy'
                                                      }
                                                      accent={
                                                        copiedId === urlCopyId
                                                          ? 'emerald'
                                                          : 'slate'
                                                      }
                                                    >
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          handleCopy(
                                                            effectiveUrl,
                                                            urlCopyId
                                                          )
                                                        }
                                                        aria-label={`Copy URL for ${service.name} in ${envLabel}`}
                                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-sky-300 transition-colors"
                                                      >
                                                        {copiedId === urlCopyId ? (
                                                          <Check
                                                            className="h-3.5 w-3.5 text-emerald-400"
                                                            strokeWidth={2}
                                                            aria-hidden="true"
                                                          />
                                                        ) : (
                                                          <Copy
                                                            className="h-3.5 w-3.5"
                                                            strokeWidth={2}
                                                            aria-hidden="true"
                                                          />
                                                        )}
                                                      </button>
                                                    </HoverTooltip>
                                                    <HoverTooltip
                                                      label={urlLabel}
                                                      value={effectiveUrl}
                                                      hint="Click to open"
                                                      accent="sky"
                                                    >
                                                      <a
                                                        href={effectiveUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        aria-label={`Open external link for ${service.name} in ${envLabel}`}
                                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-sky-400 hover:bg-sky-500/18 hover:text-sky-300 transition-colors"
                                                      >
                                                        <ExternalLink
                                                          className="h-3.5 w-3.5"
                                                          strokeWidth={2}
                                                          aria-hidden="true"
                                                        />
                                                      </a>
                                                    </HoverTooltip>
                                                  </div>
                                                </div>
                                              ) : (
                                                <span className="text-xs text-slate-500">
                                                  Not set
                                                </span>
                                              )}
                                            </td>

                                            {/* Full Database column */}
                                            <td
                                              data-testid={`db-cell-${service.id}-${env.id}`}
                                              className="py-1.5 px-4 align-middle whitespace-nowrap border-l border-slate-800/80"
                                            >
                                              {dbName ? (
                                                <HoverTooltip
                                                  label="Database"
                                                  value={dbName}
                                                  hint={
                                                    copiedId === dbCopyId
                                                      ? 'Copied!'
                                                      : 'Click to copy'
                                                  }
                                                  accent={
                                                    copiedId === dbCopyId
                                                      ? 'emerald'
                                                      : 'slate'
                                                  }
                                                >
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleCopy(dbName, dbCopyId)
                                                    }
                                                    aria-label={`Copy database name ${dbName} for ${service.name} in ${envLabel}`}
                                                    className="inline-flex items-center gap-2 rounded-md px-1.5 py-1 -mx-1.5 text-slate-200 hover:bg-slate-800 hover:text-sky-300 transition-colors"
                                                  >
                                                    <Database
                                                      className="h-4 w-4 text-slate-400 shrink-0"
                                                      strokeWidth={2}
                                                      aria-hidden="true"
                                                    />
                                                    <span className="font-mono text-[13px]">
                                                      {dbName}
                                                    </span>
                                                    {copiedId === dbCopyId ? (
                                                      <Check
                                                        className="h-3.5 w-3.5 text-emerald-400 shrink-0"
                                                        strokeWidth={2}
                                                        aria-hidden="true"
                                                      />
                                                    ) : (
                                                      <Copy
                                                        className="h-3.5 w-3.5 text-slate-500 shrink-0"
                                                        strokeWidth={2}
                                                        aria-hidden="true"
                                                      />
                                                    )}
                                                  </button>
                                                </HoverTooltip>
                                              ) : (
                                                <span className="text-slate-600">—</span>
                                              )}
                                            </td>
                                          </>
                                        );
                                      })()
                                    ) : (
                                      /* One compact column per active environment */
                                      projectEnvs.map((env) => {
                                        const cfg = service.envConfigs[env.id];
                                        const effectiveUrl = resolveServiceUrl(
                                          env.baseUrl,
                                          cfg
                                        );
                                        const dbName = cfg?.databaseName || '';
                                        const healthEnabled = isHealthCheckEnabled(
                                          service,
                                          cfg
                                        );
                                        const healthKey = getHealthKey(
                                          project.id,
                                          service.id,
                                          env.id
                                        );
                                        const health = healthMap[healthKey];
                                        const resolvedHealthUrl = healthEnabled
                                          ? buildHealthCheckUrl(
                                              effectiveUrl,
                                              defaultHealthPath,
                                              cfg?.healthPathOverride ||
                                                service.healthPathOverride
                                            )
                                          : '';
                                        const dbCopyId = `${healthKey}-db`;
                                        const envLabel = env.nameEn || env.nameFa;
                                        const hasAnything = Boolean(
                                          effectiveUrl || dbName
                                        );
                                        const urlLabel =
                                          cfg?.port && !cfg.baseUrl
                                            ? `Service URL (Port ${cfg.port})`
                                            : 'Service URL';

                                        return (
                                          <td
                                            key={env.id}
                                            data-testid={`health-cell-${service.id}-${env.id}`}
                                            className="py-1.5 px-2.5 text-center align-middle whitespace-nowrap border-l border-slate-800/80"
                                          >
                                            {!hasAnything ? (
                                              <span className="text-slate-600">—</span>
                                            ) : (
                                              <div className="inline-flex items-center justify-center gap-1">
                                                {healthEnabled && resolvedHealthUrl && (
                                                  <ServiceHealthIndicator
                                                    health={health}
                                                    targetUrl={resolvedHealthUrl}
                                                    serviceName={service.name}
                                                    envLabel={envLabel}
                                                    onRecheck={() =>
                                                      onRefreshSingleHealth(
                                                        project.id,
                                                        service,
                                                        env.id
                                                      )
                                                    }
                                                  />
                                                )}

                                                {effectiveUrl &&
                                                  isSafeDisplayUrl(effectiveUrl) && (
                                                    <HoverTooltip
                                                      label={urlLabel}
                                                      value={effectiveUrl}
                                                      hint="Click to open"
                                                      accent="sky"
                                                    >
                                                      <a
                                                        href={effectiveUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        aria-label={`Open site for ${service.name} in ${envLabel}`}
                                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-sky-400 hover:bg-sky-500/18 hover:text-sky-300 transition-colors focus-visible:outline-2 focus-visible:outline-sky-400"
                                                      >
                                                        <ExternalLink
                                                          className="h-4 w-4"
                                                          strokeWidth={2}
                                                          aria-hidden="true"
                                                        />
                                                      </a>
                                                    </HoverTooltip>
                                                  )}

                                                {dbName && (
                                                  <HoverTooltip
                                                    label="Database"
                                                    value={dbName}
                                                    hint={
                                                      copiedId === dbCopyId
                                                        ? 'Copied!'
                                                        : 'Click to copy'
                                                    }
                                                    accent={
                                                      copiedId === dbCopyId
                                                        ? 'emerald'
                                                        : 'slate'
                                                    }
                                                  >
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        handleCopy(dbName, dbCopyId)
                                                      }
                                                      aria-label={`Copy database name ${dbName} for ${service.name} in ${envLabel}`}
                                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 transition-colors focus-visible:outline-2 focus-visible:outline-sky-400"
                                                    >
                                                      {copiedId === dbCopyId ? (
                                                        <Check
                                                          className="h-4 w-4 text-emerald-400"
                                                          strokeWidth={2}
                                                          aria-hidden="true"
                                                        />
                                                      ) : (
                                                        <Database
                                                          className="h-4 w-4"
                                                          strokeWidth={2}
                                                          aria-hidden="true"
                                                        />
                                                      )}
                                                    </button>
                                                  </HoverTooltip>
                                                )}
                                              </div>
                                            )}
                                          </td>
                                        );
                                      })
                                    )}

                                    {/* Row Actions */}
                                    <td className="py-1.5 px-3 align-middle text-right whitespace-nowrap border-l border-slate-800/80">
                                      <div className="inline-flex items-center gap-0.5">
                                        {project.services.length > 1 && (
                                          <>
                                            <HoverTooltip
                                              label="Move service up"
                                              accent="slate"
                                              disabled={svcIdx === 0}
                                            >
                                              <button
                                                type="button"
                                                disabled={svcIdx === 0}
                                                onClick={() =>
                                                  handleMoveService(
                                                    project,
                                                    service.id,
                                                    'up'
                                                  )
                                                }
                                                aria-label={`Move service ${service.name} up in ${displayName}`}
                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 disabled:text-slate-700 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                                              >
                                                <ArrowUp className="h-3.5 w-3.5" />
                                              </button>
                                            </HoverTooltip>
                                            <HoverTooltip
                                              label="Move service down"
                                              accent="slate"
                                              disabled={
                                                svcIdx ===
                                                project.services.length - 1
                                              }
                                            >
                                              <button
                                                type="button"
                                                disabled={
                                                  svcIdx ===
                                                  project.services.length - 1
                                                }
                                                onClick={() =>
                                                  handleMoveService(
                                                    project,
                                                    service.id,
                                                    'down'
                                                  )
                                                }
                                                aria-label={`Move service ${service.name} down in ${displayName}`}
                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 disabled:text-slate-700 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                                              >
                                                <ArrowDown className="h-3.5 w-3.5" />
                                              </button>
                                            </HoverTooltip>
                                          </>
                                        )}
                                        <HoverTooltip label="Edit service" accent="slate">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openServiceModal(project, service)
                                            }
                                            aria-label={`Edit service ${service.name} in ${displayName}`}
                                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                                          >
                                            <Pencil className="h-4 w-4" />
                                          </button>
                                        </HoverTooltip>
                                        <HoverTooltip label="Delete service" accent="rose">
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
                                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                                          >
                                            <Trash2 className="h-4 w-4" />
                                          </button>
                                        </HoverTooltip>
                                      </div>
                                    </td>
                                  </tr>
                                  );
                                })}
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
                disabled={svcDisableHealthCheck}
                value={svcHealthOverride}
                onChange={(e) => setSvcHealthOverride(e.target.value)}
                placeholder={
                  svcDisableHealthCheck
                    ? 'Health check disabled'
                    : `Default: ${defaultHealthPath}`
                }
                className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none disabled:opacity-45 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
            <div className="sm:col-span-7">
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

            <div className="sm:col-span-5">
              <label
                htmlFor="svc-disable-health"
                className={`flex items-center gap-2.5 h-10 rounded-lg border px-3 cursor-pointer transition-colors ${
                  svcDisableHealthCheck
                    ? 'border-amber-500/50 bg-amber-500/10 text-amber-200'
                    : 'border-slate-800/90 bg-[#03050c] text-slate-300 hover:border-slate-700'
                }`}
              >
                <input
                  id="svc-disable-health"
                  type="checkbox"
                  checked={svcDisableHealthCheck}
                  onChange={(e) => setSvcDisableHealthCheck(e.target.checked)}
                  className="h-4 w-4 rounded accent-amber-400 shrink-0"
                />
                <span className="text-xs font-medium truncate">
                  No health check (hide heart & skip)
                </span>
              </label>
            </div>
          </div>

          {/* Per-environment config rows */}
          <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Environment Endpoints & Databases
              </h3>
              <p className="text-[11px] text-slate-400">
                Enter a Port to use the environment&apos;s Settings Base URL, or set a Custom URL override for exceptions.
              </p>
            </div>
            <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800/80 bg-[#040710]/85">
              {orderedEnvs
                .filter((env) =>
                  serviceModalProject?.environmentIds.includes(env.id)
                )
                .map((env) => {
                  const cfg = svcEnvConfigs[env.id] || {
                    envId: env.id,
                    baseUrl: '',
                    port: '',
                    databaseName: '',
                  };
                  const resolvedPreview = resolveServiceUrl(env.baseUrl, cfg);
                  const hasPortWithoutBase =
                    Boolean(cfg.port?.trim()) &&
                    !cfg.baseUrl.trim() &&
                    !env.baseUrl?.trim();

                  return (
                    <div key={env.id} className="p-3.5 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                        <div className="sm:col-span-2 min-w-0">
                          <p className="text-xs font-semibold text-slate-100 truncate">
                            {env.nameEn || env.nameFa}
                          </p>
                          <p className="font-mono text-[10px] text-sky-400">
                            {env.code}
                          </p>
                          {env.baseUrl && (
                            <p
                              title={env.baseUrl}
                              className="font-mono text-[10px] text-slate-500 truncate mt-0.5"
                            >
                              {env.baseUrl}
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`env-port-${env.id}`}
                            className="block text-[11px] text-slate-400 mb-1"
                          >
                            Port
                          </label>
                          <input
                            id={`env-port-${env.id}`}
                            type="text"
                            inputMode="numeric"
                            value={cfg.port || ''}
                            onChange={(e) =>
                              setSvcEnvConfigs((prev) => ({
                                ...prev,
                                [env.id]: { ...cfg, port: e.target.value },
                              }))
                            }
                            placeholder="8081"
                            className="w-full h-9 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-5">
                          <label
                            htmlFor={`env-url-${env.id}`}
                            className="block text-[11px] text-slate-400 mb-1"
                          >
                            Custom URL Override (Optional)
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
                            placeholder={
                              env.baseUrl
                                ? 'Leave empty to use Base URL + Port'
                                : 'https://dev-api.example.com'
                            }
                            className="w-full h-9 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-3">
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

                      {resolvedPreview ? (
                        <p className="text-[11px] text-slate-400 font-mono truncate pl-0.5">
                          <span className="text-slate-500 font-sans">
                            {cfg.baseUrl.trim() ? 'Override URL: ' : 'Resolved URL: '}
                          </span>
                          <span className="text-sky-300">{resolvedPreview}</span>
                        </p>
                      ) : hasPortWithoutBase ? (
                        <p className="text-[11px] text-amber-300/90 pl-0.5">
                          Set a Base URL for {env.nameEn || env.code} in Settings to combine with port {cfg.port}, or enter a Custom URL Override.
                        </p>
                      ) : null}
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
