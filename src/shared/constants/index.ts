// TaskFlow shared constants

export const IPC_CHANNELS = {
  // App
  APP_GET_VERSION: 'app:getVersion',
  APP_GET_PATH: 'app:getPath',

  // Portfolio
  PORTFOLIO_LIST: 'portfolio:list',
  PORTFOLIO_GET: 'portfolio:get',
  PORTFOLIO_CREATE: 'portfolio:create',
  PORTFOLIO_UPDATE: 'portfolio:update',
  PORTFOLIO_DELETE: 'portfolio:delete',

  // Project
  PROJECT_LIST: 'project:list',
  PROJECT_GET: 'project:get',
  PROJECT_CREATE: 'project:create',
  PROJECT_UPDATE: 'project:update',
  PROJECT_DELETE: 'project:delete',

  // Task
  TASK_LIST: 'task:list',
  TASK_GET: 'task:get',
  TASK_CREATE: 'task:create',
  TASK_UPDATE: 'task:update',
  TASK_DELETE: 'task:delete',
  TASK_SEARCH: 'task:search',
  TASK_IMPORT: 'task:import',
  TASK_EXPORT: 'task:export',

  // Comment
  COMMENT_LIST: 'comment:list',
  COMMENT_CREATE: 'comment:create',
  COMMENT_DELETE: 'comment:delete',

  // Dependency
  DEPENDENCY_LIST: 'dependency:list',
  DEPENDENCY_CREATE: 'dependency:create',
  DEPENDENCY_DELETE: 'dependency:delete',
  DEPENDENCY_CHECK_CYCLE: 'dependency:checkCycle',

  // Personal Task
  PERSONAL_LIST: 'personal:list',
  PERSONAL_CREATE: 'personal:create',
  PERSONAL_UPDATE: 'personal:update',
  PERSONAL_DELETE: 'personal:delete',

  // User / Auth
  AUTH_LOGIN: 'auth:login',
  AUTH_LOGOUT: 'auth:logout',
  USER_LIST: 'user:list',
  USER_CREATE: 'user:create',
  USER_UPDATE: 'user:update',
  USER_DELETE: 'user:delete',

  // Backup
  BACKUP_CREATE: 'backup:create',
  BACKUP_RESTORE: 'backup:restore',
  BACKUP_LIST: 'backup:list',

  // Statistics
  STATS_DASHBOARD: 'stats:dashboard',
  STATS_CHART: 'stats:chart',
} as const;
