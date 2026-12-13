import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHealthCheckUrl,
  filterMembers,
  filterProjects,
  filterTools,
  formatJalaliDateString,
  formatJalaliDisplay,
  formatPhoneForTelHref,
  getJalaliMonthDays,
  getHealthCheckStatus,
  gregorianToJalali,
  isHealthCheckEnabled,
  isJalaliBirthdayToday,
  isJalaliLeapYear,
  isSafeDisplayUrl,
  moveEnvironment,
  moveItemInList,
  normalizeServicePort,
  parseJalaliDate,
  reorderItemInList,
  resolveServiceUrl,
  validateExternalHealthUrl,
} from './team-logic';
import { INITIAL_WORKSPACE_DATA } from './seed-data';

test('Jalali calendar leap years and day counts are accurate', () => {
  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(getJalaliMonthDays(1403, 12), 30);
  assert.equal(getJalaliMonthDays(1404, 12), 29);
  assert.equal(getJalaliMonthDays(1404, 1), 31);
  assert.equal(getJalaliMonthDays(1404, 7), 30);
});

test('gregorianToJalali and isJalaliBirthdayToday match Shamsi dates accurately', () => {
  assert.deepEqual(gregorianToJalali(2026, 3, 21), { year: 1405, month: 1, day: 1 });
  assert.deepEqual(gregorianToJalali(2026, 12, 9), { year: 1405, month: 9, day: 18 });
  assert.deepEqual(gregorianToJalali(2025, 3, 20), { year: 1403, month: 12, day: 30 });

  const dec9 = new Date(2026, 11, 9, 12, 0, 0); // 1405/09/18
  assert.equal(isJalaliBirthdayToday('1374/09/18', dec9), true);
  assert.equal(isJalaliBirthdayToday('۱۳۷۴/۰۹/۱۸', dec9), true);
  assert.equal(isJalaliBirthdayToday('1374/09/19', dec9), false);
  assert.equal(isJalaliBirthdayToday('invalid', dec9), false);
});

test('formatPhoneForTelHref normalizes mobile, international, Persian digits, and extensions', () => {
  assert.equal(formatPhoneForTelHref('0912-345 6789'), 'tel:09123456789');
  assert.equal(formatPhoneForTelHref('+98 912 345 6789'), 'tel:+989123456789');
  assert.equal(formatPhoneForTelHref('۰۹۱۲۳۴۵۶۷۸۹'), 'tel:09123456789');
  assert.equal(formatPhoneForTelHref('204'), 'tel:204');
  assert.equal(formatPhoneForTelHref('   '), '');
});

test('parseJalaliDate and formatJalaliDisplay handle valid and invalid Shamsi dates', () => {
  const parsed = parseJalaliDate('1373/05/18');
  assert.deepEqual(parsed, { year: 1373, month: 5, day: 18 });
  assert.equal(formatJalaliDateString(1373, 5, 8), '1373/05/08');
  assert.equal(formatJalaliDisplay('1373/05/18'), '18 Mordad 1373');
  // Non-leap Esfand 30 must be rejected
  assert.equal(parseJalaliDate('1404/12/30'), null);
  // Leap Esfand 30 must be accepted
  assert.deepEqual(parseJalaliDate('1403/12/30'), { year: 1403, month: 12, day: 30 });
});

test('moveEnvironment reorders environments and maintains contiguous order numbers', () => {
  const envs = INITIAL_WORKSPACE_DATA.settings.environments;
  const movedUp = moveEnvironment(envs, 'env-release', 'up');
  assert.deepEqual(
    movedUp.map((e) => [e.id, e.order]),
    [
      ['env-release', 1],
      ['env-dev', 2],
      ['env-master', 3],
    ]
  );

  // Moving first item up should be a safe no-op
  const noop = moveEnvironment(movedUp, 'env-release', 'up');
  assert.deepEqual(
    noop.map((e) => e.id),
    ['env-release', 'env-dev', 'env-master']
  );
});

test('buildHealthCheckUrl appends default or override path without duplicating slashes or suffix', () => {
  assert.equal(
    buildHealthCheckUrl('https://api.example.com/', '/health'),
    'https://api.example.com/health'
  );
  assert.equal(
    buildHealthCheckUrl('https://api.example.com', 'healthz'),
    'https://api.example.com/healthz'
  );
  assert.equal(
    buildHealthCheckUrl('https://api.example.com/health', '/health'),
    'https://api.example.com/health'
  );
  assert.equal(
    buildHealthCheckUrl('https://api.example.com', '/health', '/ready'),
    'https://api.example.com/ready'
  );
  assert.equal(buildHealthCheckUrl('   ', '/health'), '');
});

test('validateExternalHealthUrl blocks SSRF targets and unsafe schemes while allowing public URLs', () => {
  assert.equal(validateExternalHealthUrl('https://api.github.com/status').valid, true);
  assert.equal(validateExternalHealthUrl('http://localhost:3000/health').valid, false);
  assert.equal(validateExternalHealthUrl('http://127.0.0.1/health').valid, false);
  assert.equal(validateExternalHealthUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateExternalHealthUrl('http://10.0.0.5/health').valid, false);
  assert.equal(validateExternalHealthUrl('http://172.16.0.1/health').valid, false);
  assert.equal(validateExternalHealthUrl('http://192.168.1.10/health').valid, false);
  assert.equal(validateExternalHealthUrl('javascript:alert(1)').valid, false);
  assert.equal(validateExternalHealthUrl('file:///etc/passwd').valid, false);
});

test('health URLs preserve HTTP, base paths and query parameters', () => {
  assert.equal(
    buildHealthCheckUrl('http://service.example.com:8080/app?tenant=1#view', '/health'),
    'http://service.example.com:8080/app/health?tenant=1'
  );
  assert.equal(
    buildHealthCheckUrl('/api/sample-health/app/health?ready=0', '/health', '/health?ready=1'),
    '/api/sample-health/app/health?ready=1'
  );
  assert.equal(buildHealthCheckUrl('http://service.example.com/app', '/health/'), 'http://service.example.com/app/health/');
});

test('only frontend 404s suppress the indicator and skipped checks remain distinct', () => {
  assert.equal(getHealthCheckStatus(false, 404, 'Web App'), 'unconfigured');
  assert.equal(getHealthCheckStatus(false, 404, 'front-end'), 'unconfigured');
  assert.equal(getHealthCheckStatus(false, 404, 'REST Service'), 'error');
  assert.equal(getHealthCheckStatus(false, 404, 'Web API'), 'error');
  assert.equal(getHealthCheckStatus(false, 0, 'REST Service', true), 'skipped');
  assert.equal(getHealthCheckStatus(false, 404, 'Web App', true), 'skipped');
  assert.equal(getHealthCheckStatus(false, 503, 'Web App'), 'error');
  assert.equal(getHealthCheckStatus(true, 200, 'UI'), 'ok');
});

test('isSafeDisplayUrl blocks javascript and protocol-relative URLs', () => {
  assert.equal(isSafeDisplayUrl('https://redis.company.ir'), true);
  assert.equal(isSafeDisplayUrl('/api/sample-health/crs-api-dev'), true);
  assert.equal(isSafeDisplayUrl('//evil.com'), false);
  assert.equal(isSafeDisplayUrl('javascript:alert(1)'), false);
  assert.equal(isSafeDisplayUrl('data:text/html,hi'), false);
});

test('filterTools searches names, keys, and non-secret values without matching secret passwords', () => {
  const tools = INITIAL_WORKSPACE_DATA.tools;
  assert.equal(filterTools(tools, 'redis').length, 1);
  assert.equal(filterTools(tools, 'AMQP Port').length, 1);
  // Secret password must not leak via search query
  assert.equal(filterTools(tools, 'R3d!s#Galaxy2026').length, 0);
});

test('filterMembers and filterProjects match across member and project fields', () => {
  assert.equal(filterMembers(INITIAL_WORKSPACE_DATA.members, '1042').length, 1);
  assert.equal(filterMembers(INITIAL_WORKSPACE_DATA.members, 'Sara').length, 1);
  assert.equal(filterProjects(INITIAL_WORKSPACE_DATA.projects, 'CRS', 'all').length, 1);
  assert.equal(filterProjects(INITIAL_WORKSPACE_DATA.projects, '', 'env-release').length, 2);
});

test('normalizeServicePort validates numeric ports and Persian digits', () => {
  assert.equal(normalizeServicePort('8081'), '8081');
  assert.equal(normalizeServicePort(':3000'), '3000');
  assert.equal(normalizeServicePort(' ۸۰۸۲ '), '8082');
  assert.equal(normalizeServicePort('0'), '');
  assert.equal(normalizeServicePort('70000'), '');
  assert.equal(normalizeServicePort('abc'), '');
});

test('resolveServiceUrl combines environment baseUrl with port and respects custom overrides', () => {
  assert.equal(
    resolveServiceUrl('http://192.168.1.10', { baseUrl: '', port: '8081' }),
    'http://192.168.1.10:8081'
  );
  assert.equal(
    resolveServiceUrl('https://dev.company.com:9000/api', { baseUrl: '', port: '8082' }),
    'https://dev.company.com:8082/api'
  );
  // Explicit override URL takes precedence over environment baseUrl + port
  assert.equal(
    resolveServiceUrl('http://192.168.1.10', {
      baseUrl: 'https://custom-host.example.com',
      port: '8081',
    }),
    'https://custom-host.example.com'
  );
  assert.equal(
    resolveServiceUrl('http://192.168.1.10', {
      baseUrl: '/api/sample-health/crs-api-dev',
      port: '',
    }),
    '/api/sample-health/crs-api-dev'
  );
  // Missing both override and port yields empty string
  assert.equal(resolveServiceUrl('http://192.168.1.10', { baseUrl: '', port: '' }), '');
  assert.equal(resolveServiceUrl('', { baseUrl: '', port: '8081' }), '');
  // Unsafe URLs are blocked
  assert.equal(
    resolveServiceUrl('javascript:alert(1)', { baseUrl: '', port: '8081' }),
    ''
  );
  assert.equal(
    resolveServiceUrl('http://192.168.1.10', { baseUrl: 'javascript:alert(1)', port: '' }),
    ''
  );
});

test('isHealthCheckEnabled respects service-level and per-env disableHealthCheck flags', () => {
  assert.equal(isHealthCheckEnabled({}), true);
  assert.equal(isHealthCheckEnabled({ disableHealthCheck: false }, {}), true);
  assert.equal(isHealthCheckEnabled({ disableHealthCheck: true }, {}), false);
  assert.equal(
    isHealthCheckEnabled({ disableHealthCheck: false }, { disableHealthCheck: true }),
    false
  );
});

test('filterProjects searches port numbers and resolved environment base URLs', () => {
  const envs = [
    {
      id: 'env-dev',
      nameFa: 'Dev',
      nameEn: 'Dev',
      code: 'DEV',
      order: 1,
      baseUrl: 'http://10.20.30.40',
    },
  ];
  const projects = [
    {
      id: 'p1',
      nameFa: 'Alpha',
      nameEn: 'Alpha',
      shortCode: 'ALP',
      description: '',
      environmentIds: ['env-dev'],
      services: [
        {
          id: 's1',
          name: 'Billing',
          kind: 'REST Service',
          description: '',
          envConfigs: {
            'env-dev': { envId: 'env-dev', baseUrl: '', port: '9123', databaseName: '' },
          },
        },
      ],
    },
  ];
  assert.equal(filterProjects(projects, '9123', 'all', envs).length, 1);
  assert.equal(filterProjects(projects, '10.20.30.40:9123', 'all', envs).length, 1);
  assert.equal(filterProjects(projects, '9999', 'all', envs).length, 0);
});

test('moveItemInList and reorderItemInList reorder items cleanly including filtered lists', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

  assert.deepEqual(
    moveItemInList(items, 'c', 'up').map((i) => i.id),
    ['a', 'c', 'b', 'd']
  );
  assert.deepEqual(
    moveItemInList(items, 'b', 'down').map((i) => i.id),
    ['a', 'c', 'b', 'd']
  );

  // Boundary no-ops preserve order
  assert.deepEqual(
    moveItemInList(items, 'a', 'up').map((i) => i.id),
    ['a', 'b', 'c', 'd']
  );
  assert.deepEqual(
    moveItemInList(items, 'd', 'down').map((i) => i.id),
    ['a', 'b', 'c', 'd']
  );

  // Filtered visibleIds moves relative to visible neighbor
  assert.deepEqual(
    moveItemInList(items, 'd', 'up', ['a', 'd']).map((i) => i.id),
    ['d', 'a', 'b', 'c']
  );

  // Drag-and-drop reorder by source/target IDs
  assert.deepEqual(
    reorderItemInList(items, 'd', 'b').map((i) => i.id),
    ['a', 'd', 'b', 'c']
  );
  assert.deepEqual(
    reorderItemInList(items, 'a', 'c').map((i) => i.id),
    ['b', 'c', 'a', 'd']
  );
  assert.deepEqual(
    reorderItemInList(items, 'x', 'b').map((i) => i.id),
    ['a', 'b', 'c', 'd']
  );
});
