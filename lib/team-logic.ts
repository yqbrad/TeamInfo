import type {
  EnvironmentItem,
  HealthStatusState,
  ProjectItem,
  ProjectSubService,
  ServiceEnvConfig,
  TeamMember,
  TeamTool,
} from './types';

export const JALALI_MONTHS = [
  'Farvardin',
  'Ordibehesht',
  'Khordad',
  'Tir',
  'Mordad',
  'Shahrivar',
  'Mehr',
  'Aban',
  'Azar',
  'Dey',
  'Bahman',
  'Esfand',
] as const;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

/**
 * Checks whether a Jalali (Solar Hijri) year is a leap year using the 33-year cycle.
 */
export function isJalaliLeapYear(year: number): boolean {
  const remainder = ((year % 33) + 33) % 33;
  return [1, 5, 9, 13, 17, 22, 26, 30].includes(remainder);
}

export function getJalaliMonthDays(year: number, month: number): number {
  if (month < 1 || month > 12) return 30;
  if (month <= 6) return 31;
  if (month <= 11) return 30;
  return isJalaliLeapYear(year) ? 30 : 29;
}

export function parseJalaliDate(
  raw: string
): { year: number; month: number; day: number } | null {
  if (!raw || !raw.trim()) return null;
  const normalized = toEnglishDigits(raw.trim()).replace(/-/g, '/');
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1300 || year > 1450) return null;
  if (month < 1 || month > 12) return null;
  const maxDay = getJalaliMonthDays(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

export function formatJalaliDateString(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}/${mm}/${dd}`;
}

export function formatJalaliDisplay(raw: string): string {
  const parsed = parseJalaliDate(raw);
  if (!parsed) return raw || 'Not set';
  const monthName = JALALI_MONTHS[parsed.month - 1];
  return `${parsed.day} ${monthName} ${parsed.year}`;
}

/**
 * Exact Gregorian-to-Jalali (Solar Hijri) calendar conversion.
 */
export function gregorianToJalali(
  gy: number,
  gm: number,
  gd: number
): { year: number; month: number; day: number } {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy: number;
  let gy2 = gy;
  if (gy2 > 1600) {
    jy = 979;
    gy2 -= 1600;
  } else {
    jy = 0;
    gy2 -= 621;
  }
  const gyAdj = gm > 2 ? gy2 + 1 : gy2;
  let days =
    365 * gy2 +
    Math.floor((gyAdj + 3) / 4) -
    Math.floor((gyAdj + 99) / 100) +
    Math.floor((gyAdj + 399) / 400) -
    80 +
    gd +
    gdm[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { year: jy, month: jm, day: jd };
}

export function getTodayJalali(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function isJalaliBirthdayToday(
  birthDateJalali: string,
  now: Date = new Date()
): boolean {
  const parsed = parseJalaliDate(birthDateJalali);
  if (!parsed) return false;
  const today = getTodayJalali(now);
  return parsed.month === today.month && parsed.day === today.day;
}

export function formatPhoneForTelHref(rawPhone: string): string {
  if (!rawPhone || !rawPhone.trim()) return '';
  const english = toEnglishDigits(rawPhone.trim());
  const hasLeadingPlus = english.startsWith('+');
  const digitsOnly = english.replace(/\D/g, '');
  if (!digitsOnly) return '';
  return `tel:${hasLeadingPlus ? '+' : ''}${digitsOnly}`;
}

export const AVATAR_PHOTO_EDIT_PROMPT =
  "Transform this person's photo into a refined editorial studio headshot portrait matching a dark midnight-navy theme. Keep the person's exact facial features, identity, and natural expression with a warm, approachable smile. Frame as a 1:1 square head-and-shoulders portrait shot on an 85mm portrait lens with shallow depth of field. Place them against a softly textured deep charcoal-navy painterly studio backdrop (#162032 to #1f2b3d). Dress them in minimalist dark knitwear (deep navy crewneck sweater or dark charcoal turtleneck). Use soft natural directional key lighting on the face with a subtle warm rim light along the hair and jawline, realistic skin texture, crisp focus on the eyes, natural color grading, no text or watermarks.";

export const AVATAR_SCRATCH_PROMPT =
  'Editorial studio headshot portrait of [describe person: age, gender, hair style, glasses/beard], warm friendly smile, wearing minimalist dark knitwear (deep navy crewneck sweater or charcoal turtleneck). Softly textured deep midnight-navy painterly studio backdrop, soft natural key lighting with subtle warm rim light along the hair and cheek, shot on an 85mm lens with shallow depth of field, realistic skin texture, crisp focus on eyes, 1:1 square avatar format, no text or watermarks.';

export function sortEnvironments(envs: EnvironmentItem[]): EnvironmentItem[] {
  return [...envs].sort((a, b) => a.order - b.order);
}

export function normalizeEnvironmentOrders(envs: EnvironmentItem[]): EnvironmentItem[] {
  return sortEnvironments(envs).map((env, index) => ({
    ...env,
    order: index + 1,
  }));
}

export function moveEnvironment(
  envs: EnvironmentItem[],
  envId: string,
  direction: 'up' | 'down'
): EnvironmentItem[] {
  const ordered = normalizeEnvironmentOrders(envs);
  const idx = ordered.findIndex((e) => e.id === envId);
  if (idx === -1) return ordered;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= ordered.length) return ordered;

  const swapped = [...ordered];
  const current = swapped[idx];
  swapped[idx] = swapped[targetIdx];
  swapped[targetIdx] = current;

  return swapped.map((env, index) => ({
    ...env,
    order: index + 1,
  }));
}

export function moveItemInList<T extends { id: string }>(
  items: T[],
  itemId: string,
  direction: 'up' | 'down',
  visibleIds?: string[]
): T[] {
  const fromIdx = items.findIndex((item) => item.id === itemId);
  if (fromIdx === -1) return items;

  let toIdx: number;
  if (visibleIds && visibleIds.length > 0) {
    const visiblePos = visibleIds.indexOf(itemId);
    if (visiblePos === -1) return items;
    const neighborVisiblePos =
      direction === 'up' ? visiblePos - 1 : visiblePos + 1;
    if (neighborVisiblePos < 0 || neighborVisiblePos >= visibleIds.length) {
      return items;
    }
    const neighborId = visibleIds[neighborVisiblePos];
    toIdx = items.findIndex((item) => item.id === neighborId);
    if (toIdx === -1) return items;
  } else {
    toIdx = direction === 'up' ? fromIdx - 1 : fromIdx + 1;
    if (toIdx < 0 || toIdx >= items.length) return items;
  }

  if (fromIdx === toIdx) return items;
  const next = [...items];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function reorderItemInList<T extends { id: string }>(
  items: T[],
  sourceId: string,
  targetId: string
): T[] {
  if (!sourceId || !targetId || sourceId === targetId) return items;
  const fromIdx = items.findIndex((item) => item.id === sourceId);
  const toIdx = items.findIndex((item) => item.id === targetId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return items;

  const next = [...items];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function buildHealthCheckUrl(
  baseUrl: string,
  defaultHealthPath: string,
  overridePath?: string
): string {
  const cleanBase = baseUrl.trim();
  if (!isSafeDisplayUrl(cleanBase)) return '';

  const isRelative = cleanBase.startsWith('/');
  const target = new URL(cleanBase, 'http://workspace.invalid');
  const chosenPath = overridePath?.trim() || defaultHealthPath.trim() || '/health';
  const healthPath = new URL(`./${chosenPath.replace(/^[/\\]+/, '')}`, target.origin);
  const basePath = target.pathname.replace(/\/+$/, '');
  const endpoint = healthPath.pathname.replace(/\/+$/, '') || '/';

  target.pathname = basePath.toLowerCase().endsWith(endpoint.toLowerCase())
    ? `${basePath}${healthPath.pathname.endsWith('/') ? '/' : ''}`
    : `${basePath}${healthPath.pathname}`;
  for (const key of new Set(healthPath.searchParams.keys())) {
    target.searchParams.delete(key);
    for (const value of healthPath.searchParams.getAll(key)) target.searchParams.append(key, value);
  }
  target.hash = '';
  return isRelative ? `${target.pathname}${target.search}` : target.href;
}

const UI_SERVICE_KINDS = new Set([
  'ui', 'web', 'webui', 'webapp', 'webapplication', 'website', 'frontend', 'frontendapp',
  'spa', 'رابطکاربری', 'وبسایت',
]);

export function normalizeServicePort(rawPort: string | undefined): string {
  if (!rawPort) return '';
  const cleaned = toEnglishDigits(rawPort.trim()).replace(/^:+/, '');
  if (!/^\d{1,5}$/.test(cleaned)) return '';
  const portNum = Number(cleaned);
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return '';
  return String(portNum);
}

/**
 * Resolves the effective service URL for a given environment:
 * 1. Explicit per-service URL override (cfg.baseUrl) wins when provided.
 * 2. Otherwise combines the environment's Settings baseUrl with cfg.port.
 * 3. Returns '' if neither yields a safe URL.
 */
export function resolveServiceUrl(
  envBaseUrl: string | undefined,
  cfg: Pick<ServiceEnvConfig, 'baseUrl' | 'port'> | undefined
): string {
  const overrideUrl = cfg?.baseUrl?.trim() || '';
  if (overrideUrl) {
    return isSafeDisplayUrl(overrideUrl) ? overrideUrl : '';
  }

  const cleanEnvBase = envBaseUrl?.trim() || '';
  const cleanPort = normalizeServicePort(cfg?.port);
  if (!cleanEnvBase || !cleanPort || !isSafeDisplayUrl(cleanEnvBase)) {
    return '';
  }

  // Relative environment base URLs cannot accept a port directly
  if (cleanEnvBase.startsWith('/')) {
    return '';
  }

  try {
    const parsed = new URL(cleanEnvBase);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    parsed.port = cleanPort;
    const href = parsed.href;
    if (parsed.pathname === '/' && !parsed.search && !parsed.hash) {
      return href.replace(/\/$/, '');
    }
    return href;
  } catch {
    return '';
  }
}

export function isHealthCheckEnabled(
  service: Pick<ProjectSubService, 'disableHealthCheck'>,
  cfg?: Pick<ServiceEnvConfig, 'disableHealthCheck'>
): boolean {
  return !service.disableHealthCheck && !cfg?.disableHealthCheck;
}

export function getHealthCheckStatus(
  ok: boolean,
  httpStatus: number,
  serviceKind: string,
  skipped = false
): HealthStatusState {
  if (skipped) return 'skipped';
  // A frontend can be deployed without a dedicated health endpoint.
  if (httpStatus === 404 && UI_SERVICE_KINDS.has(serviceKind.toLowerCase().replace(/[\s_\-\u200c]+/g, ''))) {
    return 'unconfigured';
  }
  return ok ? 'ok' : 'error';
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // IPv6 private/link-local/loopback checks
  if (host.includes(':')) {
    if (
      host === '::1' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
    return false;
  }

  // IPv4 private/loopback/link-local/CGNAT checks
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

export function validateExternalHealthUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  reason?: string;
} {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) {
    return { valid: false, reason: 'Invalid URL' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Malformed URL format' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only http and https protocols are allowed' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Credentials in health check URLs are not supported' };
  }

  if (!parsed.hostname || isPrivateOrLocalHostname(parsed.hostname)) {
    return { valid: false, reason: 'Local and private network addresses are blocked' };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

export function isSafeDisplayUrl(rawUrl: string): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  const trimmed = rawUrl.trim();
  try {
    if (trimmed.startsWith('/')) {
      const base = 'http://workspace.invalid';
      return !/^\/[\t\n\r]*[/\\]/.test(trimmed) && new URL(trimmed, base).origin === base;
    }
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function filterTools(tools: TeamTool[], query: string): TeamTool[] {
  const q = toEnglishDigits(query.trim()).toLowerCase();
  if (!q) return tools;

  return tools.filter((tool) => {
    if (
      tool.name.toLowerCase().includes(q) ||
      tool.category.toLowerCase().includes(q) ||
      tool.description.toLowerCase().includes(q) ||
      tool.url.toLowerCase().includes(q)
    ) {
      return true;
    }
    return tool.entries.some((entry) => {
      if (entry.key.toLowerCase().includes(q)) return true;
      if (!entry.isSecret && entry.value.toLowerCase().includes(q)) return true;
      return false;
    });
  });
}

export function filterMembers(members: TeamMember[], query: string): TeamMember[] {
  const q = toEnglishDigits(query.trim()).toLowerCase();
  if (!q) return members;

  return members.filter((m) => {
    const fullName = `${m.firstName} ${m.lastName}`.toLowerCase();
    return (
      fullName.includes(q) ||
      m.role.toLowerCase().includes(q) ||
      toEnglishDigits(m.employeeCode).toLowerCase().includes(q) ||
      toEnglishDigits(m.mobile).includes(q) ||
      toEnglishDigits(m.internalExt).includes(q) ||
      m.companyEmail.toLowerCase().includes(q) ||
      m.gmail.toLowerCase().includes(q)
    );
  });
}

export function filterProjects(
  projects: ProjectItem[],
  query: string,
  envFilterId: string,
  environments: EnvironmentItem[] = []
): ProjectItem[] {
  const q = toEnglishDigits(query.trim()).toLowerCase();
  const envBaseById = new Map<string, string>();
  for (const env of environments) {
    if (env.baseUrl) envBaseById.set(env.id, env.baseUrl);
  }

  return projects.filter((project) => {
    if (envFilterId !== 'all' && !project.environmentIds.includes(envFilterId)) {
      return false;
    }
    if (!q) return true;
    if (
      project.nameFa.toLowerCase().includes(q) ||
      project.nameEn.toLowerCase().includes(q) ||
      project.shortCode.toLowerCase().includes(q) ||
      project.description.toLowerCase().includes(q)
    ) {
      return true;
    }
    return project.services.some((svc) => {
      if (
        svc.name.toLowerCase().includes(q) ||
        svc.kind.toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q)
      ) {
        return true;
      }
      return Object.values(svc.envConfigs).some((cfg) => {
        const resolvedUrl = resolveServiceUrl(envBaseById.get(cfg.envId), cfg);
        return (
          cfg.baseUrl.toLowerCase().includes(q) ||
          (cfg.port ? toEnglishDigits(cfg.port).toLowerCase().includes(q) : false) ||
          resolvedUrl.toLowerCase().includes(q) ||
          cfg.databaseName.toLowerCase().includes(q)
        );
      });
    });
  });
}

export function getHealthKey(projectId: string, serviceId: string, envId: string): string {
  return `${projectId}::${serviceId}::${envId}`;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
