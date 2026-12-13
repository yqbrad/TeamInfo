import type {
  EnvironmentItem,
  ProjectItem,
  ProjectSubService,
  ServiceEnvConfig,
  TeamMember,
  TeamSettings,
  TeamTool,
  ToolKeyValue,
  WorkspaceData,
} from './types';
import {
  isSafeDisplayUrl,
  normalizeEnvironmentOrders,
  normalizeServicePort,
} from './team-logic';

const SQLITE_HEADER_BYTES = new TextEncoder().encode('SQLite format 3\0');

export const MAX_JSON_RESTORE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_SQLITE_RESTORE_BYTES = 10 * 1024 * 1024; // 10 MB

const MAX_ENVS = 50;
const MAX_PROJECTS = 200;
const MAX_SERVICES_PER_PROJECT = 50;
const MAX_TOOLS = 500;
const MAX_ENTRIES_PER_TOOL = 100;
const MAX_MEMBERS = 200;
const MAX_AVATAR_DATA_URL_LENGTH = 600_000;

function asString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function asNonEmptyId(value: unknown, fallbackPrefix: string, index: number): string {
  const cleaned = asString(value, 120);
  return cleaned || `${fallbackPrefix}-${index + 1}`;
}

export function sanitizeLinkUrl(raw: unknown): string {
  const str = asString(raw, 2048);
  if (!str) return '';
  return isSafeDisplayUrl(str) ? str : '';
}

export function sanitizeAvatarUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) return '';
  if (
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return isSafeDisplayUrl(trimmed) ? trimmed.slice(0, 2048) : '';
}

export function isSqliteHeaderValid(buffer: Uint8Array): boolean {
  if (buffer.byteLength < 100) return false;
  for (let i = 0; i < SQLITE_HEADER_BYTES.length; i += 1) {
    if (buffer[i] !== SQLITE_HEADER_BYTES[i]) return false;
  }
  return true;
}

export function validateWorkspaceData(input: unknown): {
  valid: boolean;
  data?: WorkspaceData;
  error?: string;
} {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, error: 'Invalid input data structure.' };
  }

  const obj = input as Record<string, unknown>;
  if (!obj.settings || typeof obj.settings !== 'object' || Array.isArray(obj.settings)) {
    return { valid: false, error: 'Missing settings section in payload.' };
  }
  if (!Array.isArray(obj.projects) || !Array.isArray(obj.tools) || !Array.isArray(obj.members)) {
    return {
      valid: false,
      error: 'Invalid projects, tools, or team members structure.',
    };
  }

  const rawSettings = obj.settings as Record<string, unknown>;
  if (!Array.isArray(rawSettings.environments) || rawSettings.environments.length === 0) {
    return {
      valid: false,
      error: 'At least one environment must be defined in settings.',
    };
  }
  if (rawSettings.environments.length > MAX_ENVS) {
    return { valid: false, error: 'Too many environments defined.' };
  }
  if (obj.projects.length > MAX_PROJECTS) {
    return { valid: false, error: 'Too many projects defined.' };
  }
  if (obj.tools.length > MAX_TOOLS) {
    return { valid: false, error: 'Too many tools defined.' };
  }
  if (obj.members.length > MAX_MEMBERS) {
    return { valid: false, error: 'Too many team members defined.' };
  }

  const seenEnvIds = new Set<string>();
  const environments: EnvironmentItem[] = [];
  rawSettings.environments.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const raw = item as Record<string, unknown>;
    const id = asNonEmptyId(raw.id, 'env', index);
    if (seenEnvIds.has(id)) return;
    seenEnvIds.add(id);

    const nameEn = asString(raw.nameEn, 120) || `Env ${index + 1}`;
    const nameFa = asString(raw.nameFa, 120) || nameEn;
    const code = (asString(raw.code, 16) || nameEn.slice(0, 3)).toUpperCase();
    const order =
      typeof raw.order === 'number' && Number.isFinite(raw.order)
        ? Math.max(1, Math.round(raw.order))
        : index + 1;
    const baseUrl = sanitizeLinkUrl(raw.baseUrl);

    environments.push({
      id,
      nameFa,
      nameEn,
      code,
      order,
      ...(baseUrl ? { baseUrl } : {}),
    });
  });

  if (environments.length === 0) {
    return { valid: false, error: 'No valid environments were found.' };
  }

  const normalizedEnvs = normalizeEnvironmentOrders(environments);
  const rawHealthPath = asString(rawSettings.defaultHealthPath, 256) || '/health';
  const defaultHealthPath = rawHealthPath.startsWith('/')
    ? rawHealthPath
    : `/${rawHealthPath}`;

  const settings: TeamSettings = {
    teamName: asString(rawSettings.teamName, 160) || 'Engineering Team',
    defaultHealthPath,
    environments: normalizedEnvs,
  };

  const validEnvIdSet = new Set(normalizedEnvs.map((e) => e.id));

  const seenProjectIds = new Set<string>();
  const projects: ProjectItem[] = [];
  obj.projects.forEach((item, pIdx) => {
    if (!item || typeof item !== 'object') return;
    const raw = item as Record<string, unknown>;
    const id = asNonEmptyId(raw.id, 'proj', pIdx);
    if (seenProjectIds.has(id)) return;
    seenProjectIds.add(id);

    const rawEnvIds = Array.isArray(raw.environmentIds) ? raw.environmentIds : [];
    const environmentIds = Array.from(
      new Set(
        rawEnvIds
          .filter((eId): eId is string => typeof eId === 'string')
          .map((eId) => eId.trim())
          .filter((eId) => eId.length > 0 && validEnvIdSet.has(eId))
      )
    );

    const rawServices = Array.isArray(raw.services)
      ? raw.services.slice(0, MAX_SERVICES_PER_PROJECT)
      : [];

    const seenServiceIds = new Set<string>();
    const services: ProjectSubService[] = [];
    rawServices.forEach((sItem, sIdx) => {
      if (!sItem || typeof sItem !== 'object') return;
      const sRaw = sItem as Record<string, unknown>;
      const serviceId = asNonEmptyId(sRaw.id, `svc-${id}`, sIdx);
      if (seenServiceIds.has(serviceId)) return;
      seenServiceIds.add(serviceId);

      const envConfigs: Record<string, ServiceEnvConfig> = {};
      if (sRaw.envConfigs && typeof sRaw.envConfigs === 'object' && !Array.isArray(sRaw.envConfigs)) {
        for (const [key, cfgVal] of Object.entries(
          sRaw.envConfigs as Record<string, unknown>
        )) {
          if (!cfgVal || typeof cfgVal !== 'object') continue;
          const c = cfgVal as Record<string, unknown>;
          const envId = asString(c.envId, 120) || key.trim();
          if (!envId || !validEnvIdSet.has(envId)) continue;
          const baseUrl = sanitizeLinkUrl(c.baseUrl);
          const port = normalizeServicePort(asString(c.port, 16));
          const databaseName = asString(c.databaseName, 200);
          const healthPathOverride = asString(c.healthPathOverride, 256);
          const disableHealthCheck = Boolean(c.disableHealthCheck);
          envConfigs[envId] = {
            envId,
            baseUrl,
            ...(port ? { port } : {}),
            databaseName,
            ...(healthPathOverride ? { healthPathOverride } : {}),
            ...(disableHealthCheck ? { disableHealthCheck: true } : {}),
          };
        }
      }

      const healthPathOverride = asString(sRaw.healthPathOverride, 256);
      const disableHealthCheck = Boolean(sRaw.disableHealthCheck);
      services.push({
        id: serviceId,
        name: asString(sRaw.name, 160) || 'Service',
        kind: asString(sRaw.kind, 80) || 'API',
        description: asString(sRaw.description, 1000),
        ...(healthPathOverride ? { healthPathOverride } : {}),
        ...(disableHealthCheck ? { disableHealthCheck: true } : {}),
        envConfigs,
      });
    });

    projects.push({
      id,
      nameFa: asString(raw.nameFa, 160) || asString(raw.nameEn, 160) || 'Untitled Project',
      nameEn: asString(raw.nameEn, 160) || asString(raw.nameFa, 160) || 'Untitled Project',
      shortCode: asString(raw.shortCode, 24).toUpperCase(),
      description: asString(raw.description, 1500),
      environmentIds:
        environmentIds.length > 0 ? environmentIds : [normalizedEnvs[0].id],
      services,
    });
  });

  const seenToolIds = new Set<string>();
  const tools: TeamTool[] = [];
  obj.tools.forEach((item, tIdx) => {
    if (!item || typeof item !== 'object') return;
    const raw = item as Record<string, unknown>;
    const id = asNonEmptyId(raw.id, 'tool', tIdx);
    if (seenToolIds.has(id)) return;
    seenToolIds.add(id);

    const rawEntries = Array.isArray(raw.entries)
      ? raw.entries.slice(0, MAX_ENTRIES_PER_TOOL)
      : [];
    const seenEntryIds = new Set<string>();
    const entries: ToolKeyValue[] = [];
    rawEntries.forEach((eItem, eIdx) => {
      if (!eItem || typeof eItem !== 'object') return;
      const eRaw = eItem as Record<string, unknown>;
      const entryId = asNonEmptyId(eRaw.id, `kv-${id}`, eIdx);
      if (seenEntryIds.has(entryId)) return;
      seenEntryIds.add(entryId);
      const key = asString(eRaw.key, 160);
      const value = asString(eRaw.value, 2000);
      if (!key && !value) return;
      entries.push({
        id: entryId,
        key,
        value,
        isSecret: Boolean(eRaw.isSecret),
      });
    });

    tools.push({
      id,
      name: asString(raw.name, 160) || 'Untitled Tool',
      category: asString(raw.category, 100),
      url: sanitizeLinkUrl(raw.url),
      description: asString(raw.description, 1000),
      entries,
    });
  });

  const seenMemberIds = new Set<string>();
  const members: TeamMember[] = [];
  obj.members.forEach((item, mIdx) => {
    if (!item || typeof item !== 'object') return;
    const raw = item as Record<string, unknown>;
    const id = asNonEmptyId(raw.id, 'mem', mIdx);
    if (seenMemberIds.has(id)) return;
    seenMemberIds.add(id);

    members.push({
      id,
      firstName: asString(raw.firstName, 100),
      lastName: asString(raw.lastName, 100),
      role: asString(raw.role, 160),
      employeeCode: asString(raw.employeeCode, 60),
      mobile: asString(raw.mobile, 40),
      internalExt: asString(raw.internalExt, 40),
      companyEmail: asString(raw.companyEmail, 200),
      gmail: asString(raw.gmail, 200),
      birthDateJalali: asString(raw.birthDateJalali, 20),
      avatarUrl: sanitizeAvatarUrl(raw.avatarUrl),
      talkLink: sanitizeLinkUrl(raw.talkLink),
    });
  });

  return {
    valid: true,
    data: {
      settings,
      projects,
      tools,
      members,
    },
  };
}
