export type DemandType = 'NEW_FEATURE' | 'OPTIMIZATION' | 'BUG_FIX' | 'DATA_FIX' | 'CONFIG_CHANGE';
export type Priority = 'P0' | 'P1' | 'P2' | 'P3';
export type TaskStatus =
  | 'NOT_STARTED' | 'REQ_EVALUATING' | 'SOLUTION_WRITING'
  | 'SOLUTION_REVIEWING' | 'DEVELOPING' | 'TESTING'
  | 'READY_TO_DEPLOY' | 'DEPLOYED' | 'CLOSED' | 'CANCELLED';
export type PortfolioStatus = 'PLANNING' | 'IN_PROGRESS' | 'COMPLETED' | 'ARCHIVED';
export type ProjectStatus = PortfolioStatus;
export type UserRole = 'system_admin' | 'project_manager' | 'user';
export type UserStatus = 'active' | 'disabled';
export type NotificationType = 'TASK_OVERDUE' | 'STATUS_CHANGE' | 'COMMENT_ADDED' | 'TASK_ASSIGNED' | 'SYSTEM';

export const DEMAND_TYPE_LABELS: Record<DemandType, string> = {
  NEW_FEATURE: '新功能', OPTIMIZATION: '优化', BUG_FIX: '缺陷修复',
  DATA_FIX: '数据修复', CONFIG_CHANGE: '配置变更',
};
export const PRIORITY_LABELS: Record<Priority, string> = {
  P0: '紧急', P1: '高', P2: '中', P3: '低',
};
export const PRIORITY_COLORS: Record<Priority, string> = {
  P0: '#ff4d4f', P1: '#fa8c16', P2: '#1677ff', P3: '#8c8c8c',
};
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  NOT_STARTED: '待启动', REQ_EVALUATING: '需求评估中', SOLUTION_WRITING: '方案编写中',
  SOLUTION_REVIEWING: '方案评审中', DEVELOPING: '开发中', TESTING: '测试中',
  READY_TO_DEPLOY: '待上线', DEPLOYED: '已上线', CLOSED: '已关闭', CANCELLED: '已取消',
};
export const STATUS_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  NOT_STARTED: ['REQ_EVALUATING', 'CANCELLED'],
  REQ_EVALUATING: ['SOLUTION_WRITING', 'CANCELLED'],
  SOLUTION_WRITING: ['SOLUTION_REVIEWING', 'CANCELLED'],
  SOLUTION_REVIEWING: ['DEVELOPING', 'SOLUTION_WRITING'],
  DEVELOPING: ['TESTING', 'CANCELLED'],
  TESTING: ['READY_TO_DEPLOY', 'DEVELOPING'],
  READY_TO_DEPLOY: ['DEPLOYED'],
  DEPLOYED: ['CLOSED'],
  CLOSED: [], CANCELLED: [],
};
export const USER_ROLE_LABELS: Record<UserRole, string> = {
  system_admin: '系统管理员', project_manager: '项目经理', user: '普通用户',
};
