import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WorkspaceSqliteStore } from './sqlite-db';
import { isSqliteHeaderValid, validateWorkspaceData } from './workspace-validation';
import { INITIAL_WORKSPACE_DATA } from './seed-data';

function makeTempDbPath(): { dir: string; dbPath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hamyar-sqlite-test-'));
  return { dir, dbPath: path.join(dir, 'workspace.sqlite') };
}

test('service health checks read the saved URL for the requested project and environment', () => {
  const { dir, dbPath } = makeTempDbPath();
  const store = new WorkspaceSqliteStore(dbPath);
  const cfg = {
    settings: INITIAL_WORKSPACE_DATA.settings,
    tools: [],
    members: [],
    projects: [{
      id: 'test-project', nameEn: 'Test Project', environmentIds: ['env-dev'],
      services: [{
        id: 'test-service', name: 'Test Service', healthPathOverride: '/status',
        envConfigs: {
          'env-dev': {
            envId: 'env-dev', baseUrl: 'http://service.example/app', healthPathOverride: '/ready',
          },
        },
      }],
    }],
  };
  try {
    store.saveWorkspace(cfg);
    assert.equal(store.getServiceHealthUrl('test-project', 'test-service', 'env-dev'), 'http://service.example/app/ready');
    assert.equal(store.getServiceHealthUrl('other-project', 'test-service', 'env-dev'), '');
    assert.equal(store.getServiceHealthUrl('test-project', 'test-service', 'env-release'), '');
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SQLite store seeds initial workspace data on first open and persists edits', () => {
  const { dir, dbPath } = makeTempDbPath();
  const store = new WorkspaceSqliteStore(dbPath);
  try {
    const initial = store.getWorkspace();
    assert.equal(initial.meta.engine, 'SQLite');
    assert.equal(initial.data.settings.teamName, INITIAL_WORKSPACE_DATA.settings.teamName);
    assert.equal(initial.data.projects.length, INITIAL_WORKSPACE_DATA.projects.length);
    assert.equal(initial.data.tools.length, INITIAL_WORKSPACE_DATA.tools.length);
    assert.equal(initial.data.members.length, INITIAL_WORKSPACE_DATA.members.length);

    const updated = {
      ...initial.data,
      settings: {
        ...initial.data.settings,
        teamName: 'تیم تست اس‌کیو‌لایت',
      },
    };
    store.saveWorkspace(updated);
    store.close();

    // Re-open fresh handle to verify real disk persistence
    const reopened = new WorkspaceSqliteStore(dbPath);
    try {
      const reloaded = reopened.getWorkspace();
      assert.equal(reloaded.data.settings.teamName, 'تیم تست اس‌کیو‌لایت');
      assert.equal(reloaded.meta.counts.projects, INITIAL_WORKSPACE_DATA.projects.length);
    } finally {
      reopened.close();
    }
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SQLite binary backup export & restore roundtrip restores prior state cleanly', () => {
  const { dir, dbPath } = makeTempDbPath();
  const store = new WorkspaceSqliteStore(dbPath);
  try {
    const original = store.getWorkspace().data;
    const customState = {
      ...original,
      settings: { ...original.settings, teamName: 'تیم بکاپ اصلی' },
    };
    store.saveWorkspace(customState);

    // Export standalone .sqlite binary buffer
    const backupBuf = store.exportSqliteBuffer();
    assert.equal(isSqliteHeaderValid(backupBuf), true);
    assert.ok(backupBuf.byteLength > 4096);

    // Mutate live database to a different state
    store.saveWorkspace({
      ...original,
      settings: { ...original.settings, teamName: 'تیم تغییر یافته موقت' },
      projects: [],
    });
    assert.equal(store.getWorkspace().data.settings.teamName, 'تیم تغییر یافته موقت');
    assert.equal(store.getWorkspace().data.projects.length, 0);

    // Restore from binary .sqlite buffer
    const restored = store.restoreFromSqliteBuffer(backupBuf);
    assert.equal(restored.data.settings.teamName, 'تیم بکاپ اصلی');
    assert.equal(restored.data.projects.length, original.projects.length);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SQLite restore rejects non-SQLite or corrupt files without altering live DB', () => {
  const { dir, dbPath } = makeTempDbPath();
  const store = new WorkspaceSqliteStore(dbPath);
  try {
    const before = store.getWorkspace().data;
    const garbage = new TextEncoder().encode('not a real sqlite database file');
    assert.throws(() => {
      store.restoreFromSqliteBuffer(garbage);
    });

    const after = store.getWorkspace().data;
    assert.equal(after.settings.teamName, before.settings.teamName);
    assert.equal(after.projects.length, before.projects.length);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('workspace validation sanitizes javascript: URLs and rejects invalid payloads', () => {
  const invalid = validateWorkspaceData({ settings: {} });
  assert.equal(invalid.valid, false);

  const sanitized = validateWorkspaceData({
    ...INITIAL_WORKSPACE_DATA,
    tools: [
      {
        ...INITIAL_WORKSPACE_DATA.tools[0],
        url: 'javascript:alert(1)',
      },
    ],
    members: [
      {
        ...INITIAL_WORKSPACE_DATA.members[0],
        avatarUrl: 'javascript:alert(2)',
        talkLink: 'javascript:alert(3)',
      },
      {
        ...INITIAL_WORKSPACE_DATA.members[1],
        talkLink: 'https://talk.pod.ir/?uid=eyJpIjoxMTkzODE1LCJwciI6MTE5MzgxNX0=',
      },
    ],
  });
  assert.equal(sanitized.valid, true);
  assert.equal(sanitized.data?.tools[0].url, '');
  assert.equal(sanitized.data?.members[0].avatarUrl, '');
  assert.equal(sanitized.data?.members[0].talkLink, '');
  assert.equal(
    sanitized.data?.members[1].talkLink,
    'https://talk.pod.ir/?uid=eyJpIjoxMTkzODE1LCJwciI6MTE5MzgxNX0='
  );
});
