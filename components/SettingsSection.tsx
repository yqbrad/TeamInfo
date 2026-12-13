'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Database,
  Download,
  FileJson,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DatabaseMeta, EnvironmentItem, TeamSettings } from '@/lib/types';
import {
  generateId,
  isSafeDisplayUrl,
  moveEnvironment,
  normalizeEnvironmentOrders,
  sortEnvironments,
} from '@/lib/team-logic';

interface SettingsSectionProps {
  settings: TeamSettings;
  dbMeta: DatabaseMeta | null;
  onUpdateSettings: (next: TeamSettings) => void;
  onImportBackupFile: (file: File) => Promise<void>;
  onResetDefaults: () => void;
  onNotify: (msg: string) => void;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SettingsSection({
  settings,
  dbMeta,
  onUpdateSettings,
  onImportBackupFile,
  onResetDefaults,
  onNotify,
}: SettingsSectionProps) {
  const [teamName, setTeamName] = useState(settings.teamName);
  const [defaultHealthPath, setDefaultHealthPath] = useState(
    settings.defaultHealthPath
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Add / Edit Environment form
  const [editingEnvId, setEditingEnvId] = useState<string | null>(null);
  const [envNameEn, setEnvNameEn] = useState('');
  const [envNameFa, setEnvNameFa] = useState('');
  const [envCode, setEnvCode] = useState('');
  const [envBaseUrl, setEnvBaseUrl] = useState('');
  const [envError, setEnvError] = useState('');

  const orderedEnvs = useMemo(
    () => sortEnvironments(settings.environments),
    [settings.environments]
  );

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = teamName.trim() || 'Engineering Team';
    const rawPath = defaultHealthPath.trim() || '/health';
    const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

    onUpdateSettings({
      ...settings,
      teamName: trimmedName,
      defaultHealthPath: normalizedPath,
    });
    onNotify('General team settings saved');
  };

  const handleMove = (envId: string, direction: 'up' | 'down') => {
    const nextEnvs = moveEnvironment(settings.environments, envId, direction);
    onUpdateSettings({
      ...settings,
      environments: nextEnvs,
    });
    onNotify('Environment order updated');
  };

  const startEditEnv = (env: EnvironmentItem) => {
    setEditingEnvId(env.id);
    setEnvNameEn(env.nameEn);
    setEnvNameFa(env.nameFa === env.nameEn ? '' : env.nameFa);
    setEnvCode(env.code);
    setEnvBaseUrl(env.baseUrl || '');
    setEnvError('');
  };

  const cancelEditEnv = () => {
    setEditingEnvId(null);
    setEnvNameEn('');
    setEnvNameFa('');
    setEnvCode('');
    setEnvBaseUrl('');
    setEnvError('');
  };

  const handleSubmitEnv = (e: React.FormEvent) => {
    e.preventDefault();
    if (!envNameEn.trim()) {
      setEnvError('Environment name is required.');
      return;
    }

    const cleanBaseUrl = envBaseUrl.trim();
    if (
      cleanBaseUrl &&
      (!isSafeDisplayUrl(cleanBaseUrl) || cleanBaseUrl.startsWith('/'))
    ) {
      setEnvError('Base URL must be a valid http:// or https:// address.');
      return;
    }

    const cleanNameEn = envNameEn.trim();
    const cleanNameFa = envNameFa.trim() || cleanNameEn;
    const code = (envCode.trim() || cleanNameEn.slice(0, 3)).toUpperCase();

    if (editingEnvId) {
      const nextEnvs = settings.environments.map((env) =>
        env.id === editingEnvId
          ? {
              ...env,
              nameEn: cleanNameEn,
              nameFa: cleanNameFa,
              code,
              baseUrl: cleanBaseUrl || undefined,
            }
          : env
      );
      onUpdateSettings({ ...settings, environments: nextEnvs });
      onNotify('Environment updated');
    } else {
      const nextOrder = orderedEnvs.length + 1;
      const newEnv: EnvironmentItem = {
        id: generateId('env'),
        nameEn: cleanNameEn,
        nameFa: cleanNameFa,
        code,
        order: nextOrder,
        ...(cleanBaseUrl ? { baseUrl: cleanBaseUrl } : {}),
      };
      onUpdateSettings({
        ...settings,
        environments: normalizeEnvironmentOrders([...settings.environments, newEnv]),
      });
      onNotify('Environment added');
    }

    cancelEditEnv();
  };

  const handleDeleteEnv = (envId: string) => {
    if (settings.environments.length <= 1) {
      onNotify('At least one environment must remain');
      return;
    }
    const nextEnvs = normalizeEnvironmentOrders(
      settings.environments.filter((e) => e.id !== envId)
    );
    onUpdateSettings({ ...settings, environments: nextEnvs });
    onNotify('Environment deleted');
  };

  const handleDownloadBackup = async (format: 'sqlite' | 'json') => {
    setBusyAction(`export-${format}`);
    try {
      const res = await fetch(`/api/workspace/backup?format=${format}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        onNotify('Failed to generate backup from server');
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const fileMatch = /filename="([^"]+)"/i.exec(disposition);
      const fallbackName =
        format === 'sqlite'
          ? 'workspace-backup.sqlite'
          : 'workspace-backup.json';
      const downloadName = fileMatch?.[1] || fallbackName;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadName;
      a.click();
      URL.revokeObjectURL(url);
      onNotify(
        format === 'sqlite'
          ? 'SQLite backup downloaded'
          : 'JSON backup downloaded'
      );
    } catch {
      onNotify('Failed to download backup file');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyAction('import');
    try {
      await onImportBackupFile(file);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left column: General Settings + Environments */}
      <div className="lg:col-span-7 space-y-4">
        {/* General Settings */}
        <section className="rounded-lg border border-slate-700/80 bg-[#0a101d] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800/75 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-50">
              General Team Settings
            </h2>
            <p className="text-[11px] text-slate-500 hidden sm:block">
              Header team name & default health check path
            </p>
          </div>

          <form onSubmit={handleSaveGeneral} className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="settings-team-name"
                  className="block text-[11px] font-medium text-slate-400 mb-1"
                >
                  Team Name
                </label>
                <input
                  id="settings-team-name"
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Galaxy Engineering"
                  className="w-full h-8 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-health-path"
                  className="block text-[11px] font-medium text-slate-400 mb-1"
                >
                  Default Health Check Path
                </label>
                <input
                  id="settings-health-path"
                  type="text"
                  value={defaultHealthPath}
                  onChange={(e) => setDefaultHealthPath(e.target.value)}
                  placeholder="/health"
                  className="w-full h-8 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save General Settings</span>
              </button>
            </div>
          </form>
        </section>

        {/* Ordered Environments */}
        <section className="rounded-lg border border-slate-700/80 bg-[#0a101d] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800/75 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-50">
              Environments & Display Order
            </h2>
            <p className="text-[11px] text-slate-500 hidden sm:block">
              Order applied across all project tables
            </p>
          </div>

          <div className="divide-y divide-slate-800/60">
            {orderedEnvs.map((env, index) => (
              <div
                key={env.id}
                className="flex items-center justify-between gap-2 px-4 py-2 hover:bg-slate-800/20 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 text-center font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                    {env.order}.
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-medium text-slate-100 truncate">
                        {env.nameEn || env.nameFa}
                      </span>
                      {env.nameFa && env.nameFa !== env.nameEn && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[11px] text-slate-400 truncate">
                            {env.nameFa}
                          </span>
                        </>
                      )}
                      <span className="text-slate-700" aria-hidden="true">
                        /
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-sky-400 shrink-0">
                        {env.code}
                      </span>
                    </div>
                    {env.baseUrl ? (
                      <p
                        title={env.baseUrl}
                        className="font-mono text-[11px] text-slate-400 truncate mt-0.5"
                      >
                        {env.baseUrl}
                      </p>
                    ) : (
                      <p className="text-[10px] text-slate-600 mt-0.5">
                        No base URL configured
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMove(env.id, 'up')}
                    aria-label={`Move ${env.nameEn} up`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === orderedEnvs.length - 1}
                    onClick={() => handleMove(env.id, 'down')}
                    aria-label={`Move ${env.nameEn} down`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditEnv(env)}
                    aria-label={`Edit ${env.nameEn}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteEnv(env.id)}
                    aria-label={`Delete ${env.nameEn}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Add or Edit Environment form */}
          <form
            onSubmit={handleSubmitEnv}
            className="p-3.5 border-t border-slate-800/70 bg-[#03060f]/35 space-y-2.5"
          >
            <p className="text-[11px] font-semibold text-slate-300">
              {editingEnvId ? 'Edit Environment' : 'Add Environment'}
            </p>
            {envError && <p className="text-xs text-rose-400">{envError}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-5">
                <label
                  htmlFor="env-en"
                  className="block text-[11px] text-slate-500 mb-1"
                >
                  Name *
                </label>
                <input
                  id="env-en"
                  type="text"
                  value={envNameEn}
                  onChange={(e) => setEnvNameEn(e.target.value)}
                  placeholder="e.g. Staging"
                  className="w-full h-8 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="env-code"
                  className="block text-[11px] text-slate-500 mb-1"
                >
                  Code
                </label>
                <input
                  id="env-code"
                  type="text"
                  maxLength={8}
                  value={envCode}
                  onChange={(e) => setEnvCode(e.target.value)}
                  placeholder="STG"
                  className="w-full h-8 rounded-md bg-[#03050c] border border-slate-800/90 px-2 font-mono text-xs uppercase text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label
                  htmlFor="env-fa"
                  className="block text-[11px] text-slate-500 mb-1"
                >
                  Alias (Optional)
                </label>
                <input
                  id="env-fa"
                  type="text"
                  value={envNameFa}
                  onChange={(e) => setEnvNameFa(e.target.value)}
                  placeholder="Optional alternate label"
                  className="w-full h-8 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-9">
                <label
                  htmlFor="env-base-url"
                  className="block text-[11px] text-slate-500 mb-1"
                >
                  Base URL (Server Host for Port-Based Services)
                </label>
                <input
                  id="env-base-url"
                  type="text"
                  value={envBaseUrl}
                  onChange={(e) => setEnvBaseUrl(e.target.value)}
                  placeholder="e.g. http://192.168.1.10 or https://dev.company.com"
                  className="w-full h-8 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3 flex items-center gap-1">
                <button
                  type="submit"
                  className="flex-1 inline-flex h-8 items-center justify-center gap-1 rounded-md bg-sky-500/18 border border-sky-500/40 px-2.5 text-xs font-medium text-sky-200 hover:bg-sky-500/28 transition-colors whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{editingEnvId ? 'Save' : 'Add'}</span>
                </button>
                {editingEnvId && (
                  <button
                    type="button"
                    onClick={cancelEditEnv}
                    className="h-8 px-2 rounded-md text-xs text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </form>
        </section>
      </div>

      {/* Right column: SQLite Database Backup / Restore / Reset */}
      <section className="lg:col-span-5 rounded-lg border border-slate-700/80 bg-[#0a101d] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-800/75">
          <h2 className="text-sm font-semibold text-slate-50 flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span>SQLite Database, Backup & Restore</span>
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Shared server-side SQLite file. Export or restore snapshots anytime.
          </p>
        </div>

        <div className="p-4 space-y-4">
          {dbMeta && (
            <div className="grid grid-cols-2 gap-2.5 rounded-md border border-slate-800/70 bg-[#03060f]/38 p-3 text-xs">
              <div>
                <p className="text-[11px] text-slate-500">Engine</p>
                <p className="mt-0.5 font-mono font-semibold text-sky-300">
                  {dbMeta.engine}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">File Size</p>
                <p className="mt-0.5 font-medium text-slate-200 tabular-nums">
                  {formatFileSize(dbMeta.sizeBytes)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Projects & Services</p>
                <p className="mt-0.5 font-medium text-slate-200 tabular-nums">
                  {dbMeta.counts.projects} proj · {dbMeta.counts.services} svcs
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Tools & Members</p>
                <p className="mt-0.5 font-medium text-slate-200 tabular-nums">
                  {dbMeta.counts.tools} tools · {dbMeta.counts.members} members
                </p>
              </div>
            </div>
          )}

          {/* Primary SQLite Backup & Import Actions */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleDownloadBackup('sqlite')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download SQLite Backup (.sqlite)</span>
            </button>

            <label
              className={`w-full inline-flex items-center justify-center gap-2 rounded-md border border-sky-500/40 bg-sky-500/12 px-3.5 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/20 cursor-pointer transition-colors ${
                busyAction !== null ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Restore from SQLite</span>
              <input
                type="file"
                aria-label="Restore from SQLite"
                accept=".sqlite,.db,.sqlite3,application/vnd.sqlite3,application/x-sqlite3"
                onChange={(e) => void handleImportFile(e)}
                className="sr-only"
              />
            </label>
          </div>

          {/* Secondary JSON Export/Import & Reset */}
          <div className="pt-3 border-t border-slate-800/75 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleDownloadBackup('json')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#03050c] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/60 hover:text-sky-200 disabled:opacity-50 transition-colors"
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>

            <label
              className={`inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#03050c] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/60 hover:text-sky-200 cursor-pointer transition-colors ${
                busyAction !== null ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON</span>
              <input
                type="file"
                aria-label="Import JSON"
                accept="application/json,.json"
                onChange={(e) => void handleImportFile(e)}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition-colors ml-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
