export type WorkspaceTab = 'projects' | 'tools' | 'team' | 'settings';

export interface EnvironmentItem {
  id: string;
  nameFa: string;
  nameEn: string;
  code: string;
  order: number;
  baseUrl?: string;
}

export interface TeamSettings {
  teamName: string;
  defaultHealthPath: string;
  environments: EnvironmentItem[];
}

export interface TeamMember {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
  employeeCode: string;
  mobile: string;
  internalExt: string;
  companyEmail: string;
  gmail: string;
  birthDateJalali: string; // YYYY/MM/DD
  avatarUrl: string;
  talkLink: string;
}

export interface ToolKeyValue {
  id: string;
  key: string;
  value: string;
  isSecret?: boolean;
}

export interface TeamTool {
  id: string;
  name: string;
  category: string;
  url: string;
  description: string;
  entries: ToolKeyValue[];
}

export interface ServiceEnvConfig {
  envId: string;
  baseUrl: string;
  port?: string;
  databaseName: string;
  healthPathOverride?: string;
  disableHealthCheck?: boolean;
}

export interface ProjectSubService {
  id: string;
  name: string;
  kind: string;
  description: string;
  healthPathOverride?: string;
  disableHealthCheck?: boolean;
  envConfigs: Record<string, ServiceEnvConfig>;
}

export interface ProjectItem {
  id: string;
  nameFa: string;
  nameEn: string;
  shortCode: string;
  description: string;
  environmentIds: string[];
  services: ProjectSubService[];
}

export type HealthStatusState = 'idle' | 'checking' | 'ok' | 'error' | 'skipped' | 'unconfigured';

export interface HealthCheckResult {
  status: HealthStatusState;
  httpStatus?: number;
  latencyMs?: number;
  message?: string;
  checkedAt?: string;
  targetUrl?: string;
}

export interface WorkspaceData {
  settings: TeamSettings;
  members: TeamMember[];
  tools: TeamTool[];
  projects: ProjectItem[];
}

export interface DatabaseMeta {
  engine: 'SQLite';
  fileName: string;
  sizeBytes: number;
  updatedAt: string;
  counts: {
    projects: number;
    services: number;
    tools: number;
    members: number;
    environments: number;
  };
}
