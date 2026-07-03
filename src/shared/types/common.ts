// Shared type definitions for TaskFlow

// ============================================================
// Enums
// ============================================================

export type DemandType = 'NEW_FEATURE' | 'OPTIMIZATION' | 'BUG_FIX' | 'DATA_FIX' | 'CONFIG_CHANGE';

export type Priority = 'P0' | 'P1' | 'P2' | 'P3';

export type TaskStatus =
  | 'NOT_STARTED'
  | 'REQ_EVALUATING'
  | 'SOLUTION_WRITING'
  | 'SOLUTION_REVIEWING'
  | 'DEVELOPING'
  | 'TESTING'
  | 'READY_TO_DEPLOY'
  | 'DEPLOYED'
  | 'CLOSED'
  | 'CANCELLED'
  | 'PENDING'
  | 'PROCESSING'
  | 'COMPLETED';

export type PortfolioStatus = 'PLANNING' | 'IN_PROGRESS' | 'COMPLETED' | 'ARCHIVED';

export type ProjectStatus = 'PLANNING' | 'IN_PROGRESS' | 'COMPLETED' | 'ARCHIVED';

export type UserRole = 'system_admin' | 'project_manager' | 'user';

export type UserStatus = 'active' | 'disabled';

export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export type OperationType =
  | 'CREATE'
  | 'EDIT'
  | 'STATUS_CHANGE'
  | 'DELETE'
  | 'COMMENT'
  | 'ATTACHMENT';

export type AlertLevel = 'NORMAL' | 'WARNING' | 'OVERDUE' | 'SEVERE_OVERDUE';

// ============================================================
// Color Maps (shared between main & renderer processes)
// ============================================================

export const PRIORITY_COLORS: Record<Priority, string> = {
  P0: '#ff4d4f', P1: '#fa8c16', P2: '#1677ff', P3: '#d9d9d9',
};

export const STATUS_COLORS: Record<TaskStatus, string> = {
  NOT_STARTED: '#d9d9d9',
  REQ_EVALUATING: '#91caff',
  SOLUTION_WRITING: '#4096ff',
  SOLUTION_REVIEWING: '#1677ff',
  DEVELOPING: '#faad14',
  TESTING: '#fa8c16',
  READY_TO_DEPLOY: '#73d13d',
  DEPLOYED: '#52c41a',
  CLOSED: '#8c8c8c',
  CANCELLED: '#ff7875',
  PENDING: '#b37feb',
  PROCESSING: '#1677ff',
  COMPLETED: '#52c41a',
};

export const PHASE_LABELS: Record<string, string> = {
  reqEval: '需求评估',
  solutionWrite: '方案编写',
  solutionReview: '方案评审',
  development: '开发',
  testing: '测试',
  deployment: '上线',
};

export const PHASE_ORDER = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];

// ============================================================
// Display Maps
// ============================================================

export const DEMAND_TYPE_LABELS: Record<DemandType, string> = {
  NEW_FEATURE: '新功能',
  OPTIMIZATION: '优化',
  BUG_FIX: '缺陷修复',
  DATA_FIX: '数据修复',
  CONFIG_CHANGE: '配置变更',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  P0: '紧急',
  P1: '高',
  P2: '中',
  P3: '低',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  NOT_STARTED: '待启动',
  REQ_EVALUATING: '需求评估中',
  SOLUTION_WRITING: '方案编写中',
  SOLUTION_REVIEWING: '方案评审中',
  DEVELOPING: '开发中',
  TESTING: '测试中',
  READY_TO_DEPLOY: '待上线',
  DEPLOYED: '已上线',
  CLOSED: '已关闭',
  CANCELLED: '已取消',
  PENDING: '待处理',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
};

export const PORTFOLIO_STATUS_LABELS: Record<PortfolioStatus, string> = {
  PLANNING: '规划中',
  IN_PROGRESS: '进行中',
  COMPLETED: '已完成',
  ARCHIVED: '已归档',
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  system_admin: '系统管理员',
  project_manager: '项目经理',
  user: '普通用户',
};

export const DEPENDENCY_TYPE_LABELS: Record<string, string> = {
  FS: '完成→开始',
  SS: '开始→开始',
  FF: '完成→完成',
  SF: '开始→完成',
};

// ============================================================
// Task Status Transition Rules
// ============================================================

export const STATUS_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  PENDING: ['NOT_STARTED', 'PROCESSING', 'CANCELLED'],
  NOT_STARTED: ['REQ_EVALUATING', 'PROCESSING', 'PENDING', 'CANCELLED'],
  REQ_EVALUATING: ['SOLUTION_WRITING', 'PROCESSING', 'CANCELLED'],
  SOLUTION_WRITING: ['SOLUTION_REVIEWING', 'PROCESSING', 'CANCELLED'],
  SOLUTION_REVIEWING: ['DEVELOPING', 'SOLUTION_WRITING'],
  DEVELOPING: ['TESTING', 'PROCESSING', 'CANCELLED'],
  TESTING: ['READY_TO_DEPLOY', 'DEVELOPING'],
  READY_TO_DEPLOY: ['DEPLOYED', 'COMPLETED'],
  DEPLOYED: ['CLOSED', 'COMPLETED'],
  CLOSED: [],
  CANCELLED: [],
  PROCESSING: ['TESTING', 'READY_TO_DEPLOY', 'COMPLETED', 'CANCELLED'],
  COMPLETED: [],
};

// ============================================================
// Constants
// ============================================================

export const MAX_ATTACHMENT_SIZE = 50 * 1024 * 1024; // 50MB
export const ALLOWED_ATTACHMENT_TYPES = [
  '.doc',
  '.docx',
  '.xlsx',
  '.xls',
  '.pdf',
  '.png',
  '.jpg',
  '.zip',
  '.txt',
  '.md',
];
export const ALLOWED_CONCLUSION_TYPES = ['.doc', '.docx', '.xlsx', '.xls'];

export const DEFAULT_POMODORO_CONFIG = {
  workMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  pomodorosBeforeLongBreak: 4,
};

export const DEFAULT_BACKUP_CONFIG = {
  maxBackups: 10,
  backupIntervalDays: 1,
};

// ============================================================
// Alert Level Colors & Labels
// ============================================================

export const ALERT_LEVEL_LABELS: Record<AlertLevel, string> = {
  NORMAL: '正常',
  WARNING: '即将到期',
  OVERDUE: '已延期',
  SEVERE_OVERDUE: '严重延期',
};

export const ALERT_LEVEL_COLORS: Record<AlertLevel, string> = {
  NORMAL: '#52c41a',
  WARNING: '#faad14',
  OVERDUE: '#ff4d4f',
  SEVERE_OVERDUE: '#cf1322',
};

// ============================================================
// Theme
// ============================================================

export type ThemeMode = 'light' | 'dark';

// DEFAULT_POMODORO removed — use DEFAULT_POMODORO_CONFIG above
