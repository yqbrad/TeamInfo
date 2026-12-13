import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DatabaseMeta,
  EnvironmentItem,
  ProjectItem,
  ProjectSubService,
  ServiceEnvConfig,
  TeamMember,
  TeamTool,
  ToolKeyValue,
  WorkspaceData,
} from './types';
import { INITIAL_WORKSPACE_DATA } from './seed-data';
import { buildHealthCheckUrl, resolveServiceUrl } from './team-logic';
import {
  isSqliteHeaderValid,
  MAX_SQLITE_RESTORE_BYTES,
  validateWorkspaceData,
} from './workspace-validation';

interface SqliteStatement {
  all(...params: unknown[]): Record<string, unknown>[];
  get(...params: unknown[]): Record<string, unknown> | undefined;
  run(...params: unknown[]): {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  };
}

interface NodeDatabaseSync {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

interface NodeSqliteModule {
  DatabaseSync: new (
    location: string,
    options?: { readOnly?: boolean; timeout?: number }
  ) => NodeDatabaseSync;
}

const REQUIRED_TABLES = [
  'app_settings',
  'environments',
  'projects',
  'project_environments',
  'project_services',
  'service_env_configs',
  'tools',
  'tool_entries',
  'team_members',
] as const;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS environments (
  id TEXT PRIMARY KEY,
  name_fa TEXT NOT NULL,
  name_en TEXT NOT NULL,
  code TEXT NOT NULL,
  base_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name_fa TEXT NOT NULL,
  name_en TEXT NOT NULL,
  short_code TEXT NOT NULL,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS project_environments (
  project_id TEXT NOT NULL,
  env_id TEXT NOT NULL,
  PRIMARY KEY (project_id, env_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS project_services (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  description TEXT NOT NULL,
  health_path_override TEXT,
  disable_health_check INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS service_env_configs (
  service_id TEXT NOT NULL,
  env_id TEXT NOT NULL,
  base_url TEXT NOT NULL,
  port TEXT NOT NULL DEFAULT '',
  database_name TEXT NOT NULL,
  health_path_override TEXT,
  disable_health_check INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (service_id, env_id),
  FOREIGN KEY (service_id) REFERENCES project_services(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tools (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tool_entries (
  id TEXT PRIMARY KEY,
  tool_id TEXT NOT NULL,
  entry_key TEXT NOT NULL,
  entry_value TEXT NOT NULL,
  is_secret INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL,
  FOREIGN KEY (tool_id) REFERENCES tools(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  role TEXT NOT NULL,
  employee_code TEXT NOT NULL,
  mobile TEXT NOT NULL,
  internal_ext TEXT NOT NULL,
  company_email TEXT NOT NULL,
  gmail TEXT NOT NULL,
  birth_date_jalali TEXT NOT NULL,
  avatar_url TEXT NOT NULL,
  talk_link TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL
);
`;

function loadSqliteModule(): NodeSqliteModule {
  const proc = process as unknown as {
    getBuiltinModule?: (id: string) => unknown;
  };
  const mod = proc.getBuiltinModule?.('node:sqlite') as
    | NodeSqliteModule
    | undefined;
  if (!mod || typeof mod.DatabaseSync !== 'function') {
    throw new Error(
      'Node.js 22+ built-in sqlite module is required to run this application.'
    );
  }
  return mod;
}

function readWorkspaceFromDb(db: NodeDatabaseSync): WorkspaceData {
  const settingRows = db
    .prepare('SELECT key, value FROM app_settings')
    .all() as { key: string; value: string }[];
  const settingsMap = new Map<string, string>();
  for (const row of settingRows) {
    settingsMap.set(String(row.key), String(row.value));
  }

  const envCols = db
    .prepare('PRAGMA table_info(environments)')
    .all() as { name: string }[];
  const hasEnvBaseUrl = envCols.some((c) => String(c.name) === 'base_url');

  const envRows = db
    .prepare(
      hasEnvBaseUrl
        ? 'SELECT id, name_fa, name_en, code, base_url, sort_order FROM environments ORDER BY sort_order ASC'
        : "SELECT id, name_fa, name_en, code, '' AS base_url, sort_order FROM environments ORDER BY sort_order ASC"
    )
    .all() as {
    id: string;
    name_fa: string;
    name_en: string;
    code: string;
    base_url: string | null;
    sort_order: number;
  }[];

  const environments: EnvironmentItem[] = envRows.map((row) => {
    const baseUrl = row.base_url ? String(row.base_url) : '';
    return {
      id: String(row.id),
      nameFa: String(row.name_fa),
      nameEn: String(row.name_en),
      code: String(row.code),
      order: Number(row.sort_order),
      ...(baseUrl ? { baseUrl } : {}),
    };
  });

  const projectRows = db
    .prepare(
      'SELECT id, name_fa, name_en, short_code, description FROM projects ORDER BY sort_order ASC'
    )
    .all() as {
    id: string;
    name_fa: string;
    name_en: string;
    short_code: string;
    description: string;
  }[];

  const projectEnvRows = db
    .prepare('SELECT project_id, env_id FROM project_environments')
    .all() as { project_id: string; env_id: string }[];

  const envIdsByProject = new Map<string, string[]>();
  for (const row of projectEnvRows) {
    const list = envIdsByProject.get(String(row.project_id)) ?? [];
    list.push(String(row.env_id));
    envIdsByProject.set(String(row.project_id), list);
  }

  const serviceCols = db
    .prepare('PRAGMA table_info(project_services)')
    .all() as { name: string }[];
  const hasServiceDisableHealth = serviceCols.some(
    (c) => String(c.name) === 'disable_health_check'
  );

  const serviceRows = db
    .prepare(
      hasServiceDisableHealth
        ? 'SELECT id, project_id, name, kind, description, health_path_override, disable_health_check FROM project_services ORDER BY sort_order ASC'
        : 'SELECT id, project_id, name, kind, description, health_path_override, 0 AS disable_health_check FROM project_services ORDER BY sort_order ASC'
    )
    .all() as {
    id: string;
    project_id: string;
    name: string;
    kind: string;
    description: string;
    health_path_override: string | null;
    disable_health_check: number;
  }[];

  const configCols = db
    .prepare('PRAGMA table_info(service_env_configs)')
    .all() as { name: string }[];
  const hasConfigPort = configCols.some((c) => String(c.name) === 'port');
  const hasConfigDisableHealth = configCols.some(
    (c) => String(c.name) === 'disable_health_check'
  );

  const configRows = db
    .prepare(
      `SELECT service_id, env_id, base_url, ${
        hasConfigPort ? 'port' : "'' AS port"
      }, database_name, health_path_override, ${
        hasConfigDisableHealth
          ? 'disable_health_check'
          : '0 AS disable_health_check'
      } FROM service_env_configs`
    )
    .all() as {
    service_id: string;
    env_id: string;
    base_url: string;
    port: string | null;
    database_name: string;
    health_path_override: string | null;
    disable_health_check: number;
  }[];

  const configsByService = new Map<string, Record<string, ServiceEnvConfig>>();
  for (const row of configRows) {
    const serviceId = String(row.service_id);
    const envId = String(row.env_id);
    const existing = configsByService.get(serviceId) ?? {};
    const port = row.port ? String(row.port) : '';
    const disableHealthCheck = Number(row.disable_health_check) === 1;
    existing[envId] = {
      envId,
      baseUrl: String(row.base_url),
      ...(port ? { port } : {}),
      databaseName: String(row.database_name),
      ...(row.health_path_override
        ? { healthPathOverride: String(row.health_path_override) }
        : {}),
      ...(disableHealthCheck ? { disableHealthCheck: true } : {}),
    };
    configsByService.set(serviceId, existing);
  }

  const servicesByProject = new Map<string, ProjectSubService[]>();
  for (const row of serviceRows) {
    const projectId = String(row.project_id);
    const serviceId = String(row.id);
    const list = servicesByProject.get(projectId) ?? [];
    const disableHealthCheck = Number(row.disable_health_check) === 1;
    list.push({
      id: serviceId,
      name: String(row.name),
      kind: String(row.kind),
      description: String(row.description),
      ...(row.health_path_override
        ? { healthPathOverride: String(row.health_path_override) }
        : {}),
      ...(disableHealthCheck ? { disableHealthCheck: true } : {}),
      envConfigs: configsByService.get(serviceId) ?? {},
    });
    servicesByProject.set(projectId, list);
  }

  const projects: ProjectItem[] = projectRows.map((row) => {
    const id = String(row.id);
    return {
      id,
      nameFa: String(row.name_fa),
      nameEn: String(row.name_en),
      shortCode: String(row.short_code),
      description: String(row.description),
      environmentIds: envIdsByProject.get(id) ?? [],
      services: servicesByProject.get(id) ?? [],
    };
  });

  const toolRows = db
    .prepare(
      'SELECT id, name, category, url, description FROM tools ORDER BY sort_order ASC'
    )
    .all() as {
    id: string;
    name: string;
    category: string;
    url: string;
    description: string;
  }[];

  const toolEntryRows = db
    .prepare(
      'SELECT id, tool_id, entry_key, entry_value, is_secret FROM tool_entries ORDER BY sort_order ASC'
    )
    .all() as {
    id: string;
    tool_id: string;
    entry_key: string;
    entry_value: string;
    is_secret: number;
  }[];

  const entriesByTool = new Map<string, ToolKeyValue[]>();
  for (const row of toolEntryRows) {
    const toolId = String(row.tool_id);
    const list = entriesByTool.get(toolId) ?? [];
    list.push({
      id: String(row.id),
      key: String(row.entry_key),
      value: String(row.entry_value),
      isSecret: Number(row.is_secret) === 1,
    });
    entriesByTool.set(toolId, list);
  }

  const tools: TeamTool[] = toolRows.map((row) => {
    const id = String(row.id);
    return {
      id,
      name: String(row.name),
      category: String(row.category),
      url: String(row.url),
      description: String(row.description),
      entries: entriesByTool.get(id) ?? [],
    };
  });

  const memberCols = db
    .prepare('PRAGMA table_info(team_members)')
    .all() as { name: string }[];
  const hasTalkLinkCol = memberCols.some((c) => String(c.name) === 'talk_link');

  const memberRows = db
    .prepare(
      hasTalkLinkCol
        ? 'SELECT id, first_name, last_name, role, employee_code, mobile, internal_ext, company_email, gmail, birth_date_jalali, avatar_url, talk_link FROM team_members ORDER BY sort_order ASC'
        : "SELECT id, first_name, last_name, role, employee_code, mobile, internal_ext, company_email, gmail, birth_date_jalali, avatar_url, '' AS talk_link FROM team_members ORDER BY sort_order ASC"
    )
    .all() as {
    id: string;
    first_name: string;
    last_name: string;
    role: string;
    employee_code: string;
    mobile: string;
    internal_ext: string;
    company_email: string;
    gmail: string;
    birth_date_jalali: string;
    avatar_url: string;
    talk_link: string | null;
  }[];

  const members: TeamMember[] = memberRows.map((row) => ({
    id: String(row.id),
    firstName: String(row.first_name),
    lastName: String(row.last_name),
    role: String(row.role),
    employeeCode: String(row.employee_code),
    mobile: String(row.mobile),
    internalExt: String(row.internal_ext),
    companyEmail: String(row.company_email),
    gmail: String(row.gmail),
    birthDateJalali: String(row.birth_date_jalali),
    avatarUrl: String(row.avatar_url),
    talkLink: row.talk_link ? String(row.talk_link) : '',
  }));

  return {
    settings: {
      teamName:
        settingsMap.get('team_name') ?? INITIAL_WORKSPACE_DATA.settings.teamName,
      defaultHealthPath:
        settingsMap.get('default_health_path') ??
        INITIAL_WORKSPACE_DATA.settings.defaultHealthPath,
      environments,
    },
    projects,
    tools,
    members,
  };
}

function writeWorkspaceToDb(db: NodeDatabaseSync, data: WorkspaceData): void {
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec('DELETE FROM service_env_configs');
    db.exec('DELETE FROM project_services');
    db.exec('DELETE FROM project_environments');
    db.exec('DELETE FROM projects');
    db.exec('DELETE FROM tool_entries');
    db.exec('DELETE FROM tools');
    db.exec('DELETE FROM team_members');
    db.exec('DELETE FROM environments');
    db.exec('DELETE FROM app_settings');

    const insertSetting = db.prepare(
      'INSERT INTO app_settings (key, value) VALUES (?, ?)'
    );
    insertSetting.run('team_name', data.settings.teamName);
    insertSetting.run('default_health_path', data.settings.defaultHealthPath);
    insertSetting.run('updated_at', nowIso);

    const insertEnv = db.prepare(
      'INSERT INTO environments (id, name_fa, name_en, code, base_url, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    data.settings.environments.forEach((env, idx) => {
      insertEnv.run(
        env.id,
        env.nameFa,
        env.nameEn,
        env.code,
        env.baseUrl || '',
        Number.isFinite(env.order) ? env.order : idx + 1
      );
    });

    const insertProject = db.prepare(
      'INSERT INTO projects (id, name_fa, name_en, short_code, description, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const insertProjectEnv = db.prepare(
      'INSERT INTO project_environments (project_id, env_id) VALUES (?, ?)'
    );
    const insertService = db.prepare(
      'INSERT INTO project_services (id, project_id, name, kind, description, health_path_override, disable_health_check, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const insertServiceCfg = db.prepare(
      'INSERT INTO service_env_configs (service_id, env_id, base_url, port, database_name, health_path_override, disable_health_check) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );

    data.projects.forEach((project, pIdx) => {
      insertProject.run(
        project.id,
        project.nameFa,
        project.nameEn,
        project.shortCode,
        project.description,
        pIdx + 1
      );
      for (const envId of project.environmentIds) {
        insertProjectEnv.run(project.id, envId);
      }
      project.services.forEach((service, sIdx) => {
        insertService.run(
          service.id,
          project.id,
          service.name,
          service.kind,
          service.description,
          service.healthPathOverride ?? null,
          service.disableHealthCheck ? 1 : 0,
          sIdx + 1
        );
        for (const cfg of Object.values(service.envConfigs)) {
          insertServiceCfg.run(
            service.id,
            cfg.envId,
            cfg.baseUrl,
            cfg.port || '',
            cfg.databaseName,
            cfg.healthPathOverride ?? null,
            cfg.disableHealthCheck ? 1 : 0
          );
        }
      });
    });

    const insertTool = db.prepare(
      'INSERT INTO tools (id, name, category, url, description, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const insertToolEntry = db.prepare(
      'INSERT INTO tool_entries (id, tool_id, entry_key, entry_value, is_secret, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );

    data.tools.forEach((tool, tIdx) => {
      insertTool.run(
        tool.id,
        tool.name,
        tool.category,
        tool.url,
        tool.description,
        tIdx + 1
      );
      tool.entries.forEach((entry, eIdx) => {
        insertToolEntry.run(
          entry.id,
          tool.id,
          entry.key,
          entry.value,
          entry.isSecret ? 1 : 0,
          eIdx + 1
        );
      });
    });

    const insertMember = db.prepare(
      'INSERT INTO team_members (id, first_name, last_name, role, employee_code, mobile, internal_ext, company_email, gmail, birth_date_jalali, avatar_url, talk_link, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );

    data.members.forEach((member, mIdx) => {
      insertMember.run(
        member.id,
        member.firstName,
        member.lastName,
        member.role,
        member.employeeCode,
        member.mobile,
        member.internalExt,
        member.companyEmail,
        member.gmail,
        member.birthDateJalali,
        member.avatarUrl,
        member.talkLink || '',
        mIdx + 1
      );
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export class WorkspaceSqliteStore {
  public readonly dbPath: string;
  private readonly dataDir: string;
  private db: NodeDatabaseSync | null = null;

  constructor(customDbPath?: string) {
    const rawPath =
      customDbPath ||
      process.env.SQLITE_DB_PATH?.trim() ||
      path.join(process.cwd(), 'data', 'team-workspace.sqlite');

    this.dbPath = path.resolve(rawPath);
    this.dataDir = path.dirname(this.dbPath);
  }

  private createConfinedTempPath(prefix: string): string {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const fileName = `${prefix}-${crypto.randomUUID()}.sqlite`;
    const resolved = path.resolve(this.dataDir, fileName);
    if (!resolved.startsWith(this.dataDir + path.sep)) {
      throw new Error('Resolved temporary path escapes data directory');
    }
    return resolved;
  }

  private getDb(): NodeDatabaseSync {
    if (this.db) return this.db;

    fs.mkdirSync(this.dataDir, { recursive: true });
    const { DatabaseSync } = loadSqliteModule();
    const db = new DatabaseSync(this.dbPath, { timeout: 5000 });
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec(SCHEMA_SQL);

    // Safe forward migrations for existing databases
    const memberCols = db
      .prepare('PRAGMA table_info(team_members)')
      .all() as { name: string }[];
    if (!memberCols.some((c) => String(c.name) === 'talk_link')) {
      db.exec("ALTER TABLE team_members ADD COLUMN talk_link TEXT NOT NULL DEFAULT ''");
      const updateSeedTalk = db.prepare(
        "UPDATE team_members SET talk_link = ? WHERE id = ? AND (talk_link IS NULL OR talk_link = '')"
      );
      for (const seedMember of INITIAL_WORKSPACE_DATA.members) {
        if (seedMember.talkLink) {
          updateSeedTalk.run(seedMember.talkLink, seedMember.id);
        }
      }
    }

    const envCols = db
      .prepare('PRAGMA table_info(environments)')
      .all() as { name: string }[];
    if (!envCols.some((c) => String(c.name) === 'base_url')) {
      db.exec("ALTER TABLE environments ADD COLUMN base_url TEXT NOT NULL DEFAULT ''");
      const updateSeedEnvBase = db.prepare(
        "UPDATE environments SET base_url = ? WHERE id = ? AND (base_url IS NULL OR base_url = '')"
      );
      for (const seedEnv of INITIAL_WORKSPACE_DATA.settings.environments) {
        if (seedEnv.baseUrl) {
          updateSeedEnvBase.run(seedEnv.baseUrl, seedEnv.id);
        }
      }
    }

    const serviceCols = db
      .prepare('PRAGMA table_info(project_services)')
      .all() as { name: string }[];
    if (!serviceCols.some((c) => String(c.name) === 'disable_health_check')) {
      db.exec(
        'ALTER TABLE project_services ADD COLUMN disable_health_check INTEGER NOT NULL DEFAULT 0'
      );
    }

    const configCols = db
      .prepare('PRAGMA table_info(service_env_configs)')
      .all() as { name: string }[];
    if (!configCols.some((c) => String(c.name) === 'port')) {
      db.exec("ALTER TABLE service_env_configs ADD COLUMN port TEXT NOT NULL DEFAULT ''");
    }
    if (!configCols.some((c) => String(c.name) === 'disable_health_check')) {
      db.exec(
        'ALTER TABLE service_env_configs ADD COLUMN disable_health_check INTEGER NOT NULL DEFAULT 0'
      );
    }

    // Seed initial sample data only when the database has no environments yet
    const countRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM environments')
      .get() as { cnt: number } | undefined;
    if (!countRow || Number(countRow.cnt) === 0) {
      writeWorkspaceToDb(db, INITIAL_WORKSPACE_DATA);
    }

    this.db = db;
    return db;
  }

  public getWorkspace(): { data: WorkspaceData; meta: DatabaseMeta } {
    const db = this.getDb();
    const data = readWorkspaceFromDb(db);
    return { data, meta: this.buildMeta(db, data) };
  }

  public getServiceHealthUrl(projectId: string, serviceId: string, envId: string): string {
    const config = this.getDb().prepare(`
      SELECT config.base_url,
             config.port,
             config.disable_health_check AS config_disable_health,
             service.disable_health_check AS service_disable_health,
             env_def.base_url AS env_base_url,
             coalesce(nullif(config.health_path_override, ''), service.health_path_override) AS override_path,
             (SELECT value FROM app_settings WHERE key = 'default_health_path') AS default_path
      FROM service_env_configs AS config
      JOIN project_services AS service ON service.id = config.service_id
      JOIN project_environments AS env ON env.project_id = service.project_id AND env.env_id = config.env_id
      JOIN environments AS env_def ON env_def.id = config.env_id
      WHERE service.project_id = ? AND config.service_id = ? AND config.env_id = ?
    `).get(projectId, serviceId, envId);

    if (!config) return '';
    if (
      Number(config.service_disable_health) === 1 ||
      Number(config.config_disable_health) === 1
    ) {
      return '';
    }

    const effectiveUrl = resolveServiceUrl(
      typeof config.env_base_url === 'string' ? config.env_base_url : '',
      {
        baseUrl: typeof config.base_url === 'string' ? config.base_url : '',
        port: typeof config.port === 'string' ? config.port : '',
      }
    );
    if (!effectiveUrl) return '';

    return buildHealthCheckUrl(
      effectiveUrl,
      String(config.default_path ?? INITIAL_WORKSPACE_DATA.settings.defaultHealthPath),
      typeof config.override_path === 'string' ? config.override_path : undefined
    );
  }

  public saveWorkspace(input: unknown): { data: WorkspaceData; meta: DatabaseMeta } {
    const validated = validateWorkspaceData(input);
    if (!validated.valid || !validated.data) {
      throw new Error(validated.error || 'Submitted workspace data is invalid.');
    }
    const db = this.getDb();
    writeWorkspaceToDb(db, validated.data);
    return { data: validated.data, meta: this.buildMeta(db, validated.data) };
  }

  public resetToSeed(): { data: WorkspaceData; meta: DatabaseMeta } {
    const db = this.getDb();
    writeWorkspaceToDb(db, INITIAL_WORKSPACE_DATA);
    const data = readWorkspaceFromDb(db);
    return { data, meta: this.buildMeta(db, data) };
  }

  public exportSqliteBuffer(): Buffer {
    const db = this.getDb();
    const tempFile = this.createConfinedTempPath('backup-export');
    try {
      db.prepare('VACUUM INTO ?').run(tempFile);
      return fs.readFileSync(tempFile);
    } finally {
      fs.rmSync(tempFile, { force: true });
    }
  }

  public restoreFromSqliteBuffer(rawBytes: Uint8Array): {
    data: WorkspaceData;
    meta: DatabaseMeta;
  } {
    if (rawBytes.byteLength === 0) {
      throw new Error('The uploaded file is empty.');
    }
    if (rawBytes.byteLength > MAX_SQLITE_RESTORE_BYTES) {
      throw new Error('SQLite file exceeds the 10 MB size limit.');
    }
    if (!isSqliteHeaderValid(rawBytes)) {
      throw new Error('Selected file is not a valid SQLite 3 database.');
    }

    const tempFile = this.createConfinedTempPath('restore-import');
    let importedDb: NodeDatabaseSync | null = null;
    try {
      fs.writeFileSync(tempFile, rawBytes);
      const { DatabaseSync } = loadSqliteModule();
      importedDb = new DatabaseSync(tempFile, { readOnly: true });

      const tableRows = importedDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all() as { name: string }[];
      const existingTables = new Set(tableRows.map((r) => String(r.name)));
      const missingTables = REQUIRED_TABLES.filter(
        (tbl) => !existingTables.has(tbl)
      );
      if (missingTables.length > 0) {
        throw new Error(
          'This SQLite file does not match the NightHub workspace schema.'
        );
      }

      const extracted = readWorkspaceFromDb(importedDb);
      importedDb.close();
      importedDb = null;

      return this.saveWorkspace(extracted);
    } catch (err) {
      if (
        err instanceof Error &&
        err.message &&
        (err.message.includes('schema') ||
          err.message.includes('valid') ||
          err.message.includes('limit') ||
          err.message.includes('empty') ||
          err.message.includes('At least one') ||
          err.message.includes('Too many'))
      ) {
        throw err;
      }
      throw new Error('Failed to read or validate the uploaded SQLite file.');
    } finally {
      if (importedDb) {
        try {
          importedDb.close();
        } catch {
          // ignore close error
        }
      }
      fs.rmSync(tempFile, { force: true });
    }
  }

  private buildMeta(db: NodeDatabaseSync, data: WorkspaceData): DatabaseMeta {
    let sizeBytes = 0;
    try {
      const stat = fs.statSync(this.dbPath);
      sizeBytes = stat.size;
      const walPath = `${this.dbPath}-wal`;
      if (fs.existsSync(walPath)) {
        sizeBytes += fs.statSync(walPath).size;
      }
    } catch {
      sizeBytes = 0;
    }

    const updatedRow = db
      .prepare("SELECT value FROM app_settings WHERE key = 'updated_at'")
      .get() as { value: string } | undefined;

    const totalServices = data.projects.reduce(
      (sum, p) => sum + p.services.length,
      0
    );

    return {
      engine: 'SQLite',
      fileName: path.basename(this.dbPath),
      sizeBytes,
      updatedAt: updatedRow?.value || new Date().toISOString(),
      counts: {
        projects: data.projects.length,
        services: totalServices,
        tools: data.tools.length,
        members: data.members.length,
        environments: data.settings.environments.length,
      },
    };
  }

  public close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

const globalForSqlite = globalThis as unknown as {
  __hamyarShabSqliteStore?: WorkspaceSqliteStore;
};

export function getWorkspaceStore(): WorkspaceSqliteStore {
  if (!globalForSqlite.__hamyarShabSqliteStore) {
    globalForSqlite.__hamyarShabSqliteStore = new WorkspaceSqliteStore();
  }
  return globalForSqlite.__hamyarShabSqliteStore;
}
