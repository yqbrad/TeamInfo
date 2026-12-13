import type { WorkspaceData } from './types';

export const STORAGE_KEY = 'team_workspace_v1';

export const INITIAL_WORKSPACE_DATA: WorkspaceData = {
  settings: {
    teamName: 'Galaxy Engineering',
    defaultHealthPath: '/health',
    environments: [
      {
        id: 'env-dev',
        nameFa: 'Develop',
        nameEn: 'Develop',
        code: 'DEV',
        order: 1,
        baseUrl: 'http://dev.galaxy.example',
      },
      {
        id: 'env-release',
        nameFa: 'Release',
        nameEn: 'Release',
        code: 'REL',
        order: 2,
        baseUrl: 'https://release.galaxy.example',
      },
      {
        id: 'env-master',
        nameFa: 'Master',
        nameEn: 'Master',
        code: 'PRD',
        order: 3,
        baseUrl: 'https://prod.galaxy.example',
      },
    ],
  },
  projects: [
    {
      id: 'proj-crs',
      nameFa: 'Credit Scoring',
      nameEn: 'Credit Scoring',
      shortCode: 'CRS',
      description:
        'Customer credit scoring engine, banking bureau inquiries, and real-time risk evaluation.',
      environmentIds: ['env-dev', 'env-release', 'env-master'],
      services: [
        {
          id: 'svc-crs-api',
          name: 'API',
          kind: 'REST Service',
          description: 'Core REST API for credit score calculation and inquiry requests',
          envConfigs: {
            'env-dev': {
              envId: 'env-dev',
              baseUrl: '/api/sample-health/crs-api-dev',
              databaseName: 'CRS_Dev_DB',
            },
            'env-release': {
              envId: 'env-release',
              baseUrl: '/api/sample-health/crs-api-release',
              databaseName: 'CRS_Release_DB',
            },
            'env-master': {
              envId: 'env-master',
              baseUrl: '/api/sample-health/crs-api-master',
              databaseName: 'CRS_Master_DB',
            },
          },
        },
        {
          id: 'svc-crs-worker',
          name: 'Scoring Worker',
          kind: 'Background Worker',
          description: 'Async queue consumer for bank inquiries and report aggregation',
          envConfigs: {
            'env-dev': {
              envId: 'env-dev',
              baseUrl: '/api/sample-health/crs-worker-dev',
              databaseName: 'CRS_Dev_DB',
            },
            'env-release': {
              envId: 'env-release',
              baseUrl: '/api/sample-health/crs-worker-release-down',
              databaseName: 'CRS_Release_DB',
            },
            'env-master': {
              envId: 'env-master',
              baseUrl: '/api/sample-health/crs-worker-master',
              databaseName: 'CRS_Master_DB',
            },
          },
        },
        {
          id: 'svc-crs-admin',
          name: 'Admin Panel',
          kind: 'Web App',
          description: 'Back-office console for managing scoring rules and analyst reports',
          envConfigs: {
            'env-dev': {
              envId: 'env-dev',
              baseUrl: '/api/sample-health/crs-admin-dev',
              databaseName: 'CRS_Admin_Dev',
            },
            'env-release': {
              envId: 'env-release',
              baseUrl: '/api/sample-health/crs-admin-release',
              databaseName: 'CRS_Admin_Rel',
            },
            'env-master': {
              envId: 'env-master',
              baseUrl: '/api/sample-health/crs-admin-master',
              databaseName: 'CRS_Admin_Prod',
            },
          },
        },
      ],
    },
    {
      id: 'proj-pgw',
      nameFa: 'Payment Gateway',
      nameEn: 'Payment Gateway',
      shortCode: 'PGW',
      description:
        'Online payment processing, clearing reconciliation, and automated merchant settlement.',
      environmentIds: ['env-dev', 'env-release', 'env-master'],
      services: [
        {
          id: 'svc-pgw-api',
          name: 'Gateway API',
          kind: 'REST Service',
          description: 'Transaction entry point and final payment verification service',
          envConfigs: {
            'env-dev': {
              envId: 'env-dev',
              baseUrl: '/api/sample-health/pgw-api-dev',
              databaseName: 'PGW_Dev_DB',
            },
            'env-release': {
              envId: 'env-release',
              baseUrl: '/api/sample-health/pgw-api-release',
              databaseName: 'PGW_Release_DB',
            },
            'env-master': {
              envId: 'env-master',
              baseUrl: '/api/sample-health/pgw-api-master',
              databaseName: 'PGW_Prod_DB',
            },
          },
        },
        {
          id: 'svc-pgw-settle',
          name: 'Settlement Engine',
          kind: 'Cron / Batch',
          description: 'Scheduled daily payout settlement and discrepancy reconciliation',
          envConfigs: {
            'env-dev': {
              envId: 'env-dev',
              baseUrl: '/api/sample-health/pgw-settle-dev',
              databaseName: 'PGW_Settle_Dev',
            },
            'env-release': {
              envId: 'env-release',
              baseUrl: '/api/sample-health/pgw-settle-release',
              databaseName: 'PGW_Settle_Rel',
            },
            'env-master': {
              envId: 'env-master',
              baseUrl: '/api/sample-health/pgw-settle-master',
              databaseName: 'PGW_Settle_Prod',
            },
          },
        },
      ],
    },
    {
      id: 'proj-ntf',
      nameFa: 'Notification Hub',
      nameEn: 'Notification Hub',
      shortCode: 'NTF',
      description:
        'Centralized SMS, email, and push notification delivery across all team services.',
      environmentIds: ['env-dev', 'env-master'],
      services: [
        {
          id: 'svc-ntf-api',
          name: 'Dispatcher API',
          kind: 'REST Service',
          description: 'Message dispatch interface and template management API',
          envConfigs: {
            'env-dev': {
              envId: 'env-dev',
              baseUrl: '/api/sample-health/ntf-api-dev',
              databaseName: 'NTF_Dev_DB',
            },
            'env-master': {
              envId: 'env-master',
              baseUrl: '/api/sample-health/ntf-api-master',
              databaseName: 'NTF_Prod_DB',
            },
          },
        },
      ],
    },
  ],
  tools: [
    {
      id: 'tool-redis',
      name: 'Redis',
      category: 'Cache',
      url: 'https://redis.company.local',
      description:
        'Primary cache cluster for auth tokens, rate limiting, and temporary scoring lookups.',
      entries: [
        { id: 'kv-r1', key: 'Host', value: 'redis-core.company.local', isSecret: false },
        { id: 'kv-r2', key: 'Port', value: '6379', isSecret: false },
        { id: 'kv-r3', key: 'Username', value: 'team_cache', isSecret: false },
        { id: 'kv-r4', key: 'Password', value: 'R3d!s#Galaxy2026', isSecret: true },
        { id: 'kv-r5', key: 'Default DB', value: '0 (Dev) / 2 (Release)', isSecret: false },
      ],
    },
    {
      id: 'tool-rabbitmq',
      name: 'RabbitMQ',
      category: 'Message Queue',
      url: 'https://mq.company.local:15672',
      description:
        'Async message broker connecting Credit Scoring and Payment Gateway services.',
      entries: [
        { id: 'kv-q1', key: 'Host', value: 'mq-cluster.company.local', isSecret: false },
        { id: 'kv-q2', key: 'AMQP Port', value: '5672', isSecret: false },
        { id: 'kv-q3', key: 'Username', value: 'core_publisher', isSecret: false },
        { id: 'kv-q4', key: 'Password', value: 'Mq$Queue!8841', isSecret: true },
        { id: 'kv-q5', key: 'VHost', value: '/fintech-core', isSecret: false },
      ],
    },
    {
      id: 'tool-postgres',
      name: 'PostgreSQL Main',
      category: 'Database',
      url: '',
      description:
        'Primary PostgreSQL cluster for Develop and Release environments with shared read access.',
      entries: [
        { id: 'kv-p1', key: 'Host', value: 'pg-dev-01.company.local', isSecret: false },
        { id: 'kv-p2', key: 'Port', value: '5432', isSecret: false },
        { id: 'kv-p3', key: 'Username', value: 'dev_team_ro', isSecret: false },
        { id: 'kv-p4', key: 'Password', value: 'Pg#SafeRead902', isSecret: true },
      ],
    },
    {
      id: 'tool-grafana',
      name: 'Grafana',
      category: 'Monitoring',
      url: 'https://grafana.company.local',
      description:
        'Dashboards for centralized logs, Prometheus metrics, and production alerts.',
      entries: [
        { id: 'kv-g1', key: 'Username', value: 'galaxy.viewer', isSecret: false },
        { id: 'kv-g2', key: 'Password', value: 'Gr@fanaObs#77', isSecret: true },
        { id: 'kv-g3', key: 'Workspace', value: 'Core Services', isSecret: false },
      ],
    },
  ],
  members: [
    {
      id: 'mem-ali',
      firstName: 'Ali',
      lastName: 'Rezaei',
      role: 'Senior Backend Engineer',
      employeeCode: '1042',
      mobile: '09123456789',
      internalExt: '204',
      companyEmail: 'a.rezaei@company.com',
      gmail: 'ali.rezaei.dev@gmail.com',
      birthDateJalali: '1373/05/18',
      avatarUrl: '/images/avatar-ali.jpg',
      talkLink: 'https://talk.pod.ir/?uid=eyJpIjoxMTkzODE1LCJwciI6MTE5MzgxNX0=',
    },
    {
      id: 'mem-sara',
      firstName: 'Sara',
      lastName: 'Mohammadi',
      role: 'Frontend Lead',
      employeeCode: '1058',
      mobile: '09129876543',
      internalExt: '208',
      companyEmail: 's.mohammadi@company.com',
      gmail: 'sara.mohammadi.ui@gmail.com',
      birthDateJalali: '1376/08/24',
      avatarUrl: '/images/avatar-sara.jpg',
      talkLink: 'https://talk.pod.ir/?uid=eyJpIjoxMTkzODI4LCJwciI6MTE5MzgyOH0=',
    },
    {
      id: 'mem-reza',
      firstName: 'Reza',
      lastName: 'Karimi',
      role: 'DevOps & Infrastructure Engineer',
      employeeCode: '1021',
      mobile: '09121122334',
      internalExt: '201',
      companyEmail: 'r.karimi@company.com',
      gmail: 'reza.karimi.ops@gmail.com',
      birthDateJalali: '1370/11/09',
      avatarUrl: '/images/avatar-reza.jpg',
      talkLink: 'https://talk.pod.ir/?uid=eyJpIjoxMTkzODM5LCJwciI6MTE5MzgzOX0=',
    },
    {
      id: 'mem-niloufar',
      firstName: 'Niloufar',
      lastName: 'Ahmadi',
      role: 'Technical Product Manager',
      employeeCode: '1065',
      mobile: '09125566778',
      internalExt: '212',
      companyEmail: 'n.ahmadi@company.com',
      gmail: 'niloufar.pm@gmail.com',
      birthDateJalali: '1375/02/14',
      avatarUrl: '/images/avatar-niloufar.jpg',
      talkLink: 'https://talk.pod.ir/?uid=eyJpIjoxMTkzODUxLCJwciI6MTE5Mzg1MX0=',
    },
  ],
};
