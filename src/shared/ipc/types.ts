/**
 * TaskFlow — Type-safe IPC Channel Definitions
 *
 * Shared between main process and renderer process.
 * Defines the contract for all IPC communication.
 */

import type {
  UserSafe,
  User,
} from '../types/user';
import type {
  Portfolio,
  Project,
} from '../types/portfolio';
import type {
  Task,
  TaskDependency,
  TaskComment,
  OperationHistory,
  PersonalTask,
} from '../types/task';
import type {
  DemandType,
  Priority,
  TaskStatus,
  PortfolioStatus,
  DependencyType,
  UserRole,
} from '../types/common';

// ============================================================
// Generic IPC Result Type
// ============================================================

export interface IpcResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

// ============================================================
// Filter & Pagination Types
// ============================================================

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface TaskFilters extends PaginationParams {
  projectId?: string;
  status?: TaskStatus[];
  priority?: Priority[];
  demandType?: DemandType[];
  developer?: string;
  system?: string;
  module?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ============================================================
// Phase type for task creation
// ============================================================

export interface TaskPhaseInput {
  phase: 'reqEval' | 'solutionWrite' | 'solutionReview' | 'development' | 'testing' | 'deployment';
  plannedDate?: string;
  actualDate?: string;
  conclusion?: string;
}

// ============================================================
// IPC Schema — Maps channel name to { params, result }
// ============================================================

export interface IpcSchema {
  // ---- App ----
  'app:getVersion': { params: []; result: string };
  'app:getPath': { params: [name: string]; result: string };
  'app:getDbPath': { params: []; result: string };
  'app:checkDbIntegrity': { params: []; result: boolean };
  'app:hasAnyUser': { params: []; result: boolean };
  'app:getDbStatus': { params: []; result: { ready: boolean; error: string | null } };
  'app:selectFile': { params: []; result: string | null };
  'app:selectAttachmentFile': { params: []; result: string | null };
  'app:selectImageFile': { params: []; result: string | null };
  'app:readImageFile': { params: [relativePath: string]; result: string | null };

  'app:downloadTemplate': { params: []; result: string | null };
  'app:clearAllData': { params: []; result: IpcResult<{ deleted: number }> };

  // ---- Portfolio ----
  'portfolio:list': {
    params: [filters?: { status?: PortfolioStatus }];
    result: IpcResult<Portfolio[]>;
  };
  'portfolio:get': {
    params: [id: string];
    result: IpcResult<Portfolio>;
  };
  'portfolio:create': {
    params: [data: Omit<Portfolio, 'id' | 'createdAt' | 'updatedAt'>];
    result: IpcResult<Portfolio>;
  };
  'portfolio:update': {
    params: [id: string, data: Partial<Omit<Portfolio, 'id' | 'createdAt'>>];
    result: IpcResult<Portfolio>;
  };
  'portfolio:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };

  // ---- Project ----
  'project:list': {
    params: [filters?: { portfolioId?: string; status?: PortfolioStatus }];
    result: IpcResult<Project[]>;
  };
  'project:get': {
    params: [id: string];
    result: IpcResult<Project>;
  };
  'project:create': {
    params: [data: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>];
    result: IpcResult<Project>;
  };
  'project:update': {
    params: [id: string, data: Partial<Omit<Project, 'id' | 'createdAt'>>];
    result: IpcResult<Project>;
  };
  'project:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };

  // ---- Task ----
  'task:list': {
    params: [filters?: TaskFilters];
    result: IpcResult<PaginatedResult<Task>>;
  };
  'task:get': {
    params: [id: string];
    result: IpcResult<Task>;
  };
  'task:create': {
    params: [data: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>, phases?: TaskPhaseInput[]];
    result: IpcResult<Task>;
  };
  'task:update': {
    params: [id: string, data: Partial<Omit<Task, 'id' | 'createdAt'>>];
    result: IpcResult<Task>;
  };
  'task:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'task:search': {
    params: [query: string, limit?: number];
    result: IpcResult<Task[]>;
  };
  'task:import': {
    params: [filePath: string, projectId: string];
    result: IpcResult<{ imported: number; skipped: number; errors: string[] }>;
  };
  'task:export': {
    params: [filters?: TaskFilters, filePath?: string];
    result: IpcResult<string>;
  };
  'task:generateCode': {
    params: [system: string, module: string];
    result: IpcResult<string>;
  };
  'task:updatePhase': {
    params: [taskId: string, phaseName: string, data: { plannedDate?: string; actualDate?: string; conclusion?: string }];
    result: IpcResult<void>;
  };

  // ---- Comment ----
  'comment:list': {
    params: [taskId: string];
    result: IpcResult<TaskComment[]>;
  };
  'comment:create': {
    params: [data: Omit<TaskComment, 'id' | 'createdAt'>];
    result: IpcResult<TaskComment>;
  };
  'comment:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };

  // ---- Dependency ----
  'dependency:list': {
    params: [taskId: string];
    result: IpcResult<TaskDependency[]>;
  };
  'dependency:create': {
    params: [data: Omit<TaskDependency, 'id' | 'createdAt'>];
    result: IpcResult<TaskDependency>;
  };
  'dependency:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'dependency:checkCycle': {
    params: [predecessorId: string, successorId: string];
    result: IpcResult<{ hasCycle: boolean; cyclePath?: string[] }>;
  };
  'dependency:validateTransition': {
    params: [taskId: string, newStatus: string];
    result: IpcResult<{
      allowed: boolean;
      blockingTasks?: Array<{
        id: string;
        demandCode: string;
        status: string;
        dependencyType: string;
        description?: string;
      }>;
    }>;
  };

  // ---- Personal Task ----
  'personal:list': {
    params: [filters?: { listName?: string; isCompleted?: boolean; createdBy?: string }];
    result: IpcResult<PersonalTask[]>;
  };
  'personal:create': {
    params: [data: {
      title: string;
      description?: string;
      listName?: string;
      priority?: string;
      dueDate?: string;
      reminderTime?: string;
      tags?: string[];
      repeatRule?: string;
      relatedProjectTaskId?: string;
      createdBy: string;
    }];
    result: IpcResult<PersonalTask>;
  };
  'personal:update': {
    params: [id: string, data: Partial<Omit<PersonalTask, 'id' | 'createdAt'>>];
    result: IpcResult<PersonalTask>;
  };
  'personal:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'personal:batchDelete': {
    params: [ids: string[]];
    result: IpcResult<{ deleted: number }>;
  };
  'personal:stats': {
    params: [createdBy?: string];
    result: IpcResult<PersonalTaskStats>;
  };

  // ---- Auth ----
  'auth:login': {
    params: [username: string, password: string];
    result: IpcResult<UserSafe>;
  };
  'auth:setup': {
    params: [username: string, password: string, displayName: string];
    result: IpcResult<UserSafe>;
  };
  'auth:autoLogin': {
    params: [];
    result: IpcResult<UserSafe>;
  };
  'auth:logout': {
    params: [];
    result: IpcResult<void>;
  };
  'auth:changePassword': {
    params: [userId: string, oldPassword: string, newPassword: string];
    result: IpcResult<void>;
  };

  // ---- User Management ----
  'user:list': {
    params: [];
    result: IpcResult<UserSafe[]>;
  };
  'user:create': {
    params: [data: Omit<User, 'id' | 'createdAt' | 'lastLoginAt' | 'passwordHash'> & { password: string }];
    result: IpcResult<UserSafe>;
  };
  'user:update': {
    params: [id: string, data: Partial<Omit<User, 'id' | 'createdAt' | 'passwordHash'>>];
    result: IpcResult<UserSafe>;
  };
  'user:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };

  // ---- Backup ----
  'backup:create': {
    params: [includeAttachments?: boolean];
    result: IpcResult<string>;
  };
  'backup:restore': {
    params: [backupPath: string];
    result: IpcResult<void>;
  };
  'backup:list': {
    params: [];
    result: IpcResult<Array<{ fileName: string; filePath: string; createdAt: string; size: number }>>;
  };

  // ---- Operation History ----
  'history:list': {
    params: [taskId: string];
    result: IpcResult<OperationHistory[]>;
  };

  // ---- Statistics ----
  'stats:dashboard': {
    params: [projectId?: string];
    result: IpcResult<DashboardStats>;
  };
  'stats:chart': {
    params: [filters?: { projectId?: string; taskId?: string }];
    result: IpcResult<ChartData>;
  };

  // ---- Alerts ----
  'alerts:list': {
    params: [projectId?: string];
    result: IpcResult<AlertInfo[]>;
  };
  'alerts:summary': {
    params: [projectId?: string];
    result: IpcResult<AlertSummary>;
  };

  // ---- Checklist ----
  'checklist:list': {
    params: [personalTaskId: string];
    result: IpcResult<ChecklistItem[]>;
  };
  'checklist:add': {
    params: [data: { personalTaskId: string; text: string; order?: number }];
    result: IpcResult<ChecklistItem>;
  };
  'checklist:update': {
    params: [id: string, data: Partial<{ text: string; isCompleted: boolean; order: number }>];
    result: IpcResult<ChecklistItem>;
  };
  'checklist:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'personal:lists': {
    params: [createdBy?: string];
    result: IpcResult<string[]>;
  };
  'personal:createList': {
    params: [listName: string, createdBy: string];
    result: IpcResult<string>;
  };

  // ---- Pomodoro ----
  'pomodoro:getStats': {
    params: [date?: string];
    result: IpcResult<PomodoroStats>;
  };

  // ---- Notifications ----
  'notification:list': {
    params: [userId: string, limit?: number, unreadOnly?: boolean];
    result: IpcResult<NotificationRow[]>;
  };
  'notification:unreadCount': {
    params: [userId: string];
    result: IpcResult<number>;
  };
  'notification:markRead': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'notification:markAllRead': {
    params: [userId: string];
    result: IpcResult<void>;
  };

  // ---- AI Model ----
  'ai:listConfigs': {
    params: [];
    result: IpcResult<AiConfig[]>;
  };
  'ai:getConfig': {
    params: [id: string];
    result: IpcResult<AiConfig | null>;
  };
  'ai:createConfig': {
    params: [data: {
      provider: string;
      apiKey: string;
      apiUrl?: string;
      model: string;
      isPreferred?: boolean;
    }];
    result: IpcResult<AiConfig>;
  };
  'ai:updateConfig': {
    params: [id: string, data: Partial<{
      provider: string;
      apiKey: string;
      apiUrl: string;
      model: string;
      isPreferred: boolean;
    }>];
    result: IpcResult<AiConfig | null>;
  };
  'ai:deleteConfig': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'ai:listModels': {
    params: [];
    result: IpcResult<AiModel[]>;
  };
  'ai:updateModel': {
    params: [id: string, data: Partial<{ isEnabled: boolean; model: string; displayName: string }>];
    result: IpcResult<void>;
  };
  'ai:chat': {
    params: [messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>, configId?: string];
    result: IpcResult<string>;
  };
  'ai:testConnection': {
    params: [configId: string];
    result: IpcResult<{ success: boolean; message: string }>;
  };
  'ai:getPreferredConfig': {
    params: [];
    result: IpcResult<AiConfig | null>;
  };

  // ---- Weekly Report ----
  'weeklyReport:generate': {
    params: [data: { projectIds: string[]; startDate: string; endDate: string; aiConfigId?: string }];
    result: IpcResult<WeeklyReportData>;
  };
  'weeklyReport:export': {
    params: [data: WeeklyReportData, filePath?: string];
    result: IpcResult<string>;
  };

  // ---- AI Global Search ----
  'ai:searchAll': {
    params: [query: string, configId?: string];
    result: IpcResult<string>;
  };

  // ---- AI Quick Create Task ----
  'ai:quickCreate': {
    params: [data: {
      text: string;
      type?: string;
      projectId?: string;
      operator: string;
      attachmentPath?: string;
      attachmentName?: string;
    }];
    result: IpcResult<{
      success: boolean;
      task?: any;
      message: string;
      taskType: string;
    }>;
  };

  // ---- Knowledge Base ----
  'kb:listPages': {
    params: [parentId?: string];
    result: IpcResult<KbPage[]>;
  };
  'kb:getPage': {
    params: [id: string];
    result: IpcResult<KbPage>;
  };
  'kb:createPage': {
    params: [data: { title: string; icon?: string; parentId?: string }];
    result: IpcResult<KbPage>;
  };
  'kb:updatePage': {
    params: [id: string, data: Partial<Omit<KbPage, 'id' | 'createdAt' | 'updatedAt'>>];
    result: IpcResult<KbPage>;
  };
  'kb:deletePage': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'kb:reorderPage': {
    params: [id: string, newParentId: string | null, newSortOrder: number];
    result: IpcResult<void>;
  };
  'kb:searchPages': {
    params: [query: string];
    result: IpcResult<KbSearchResult>;
  };
  'kb:listBlocks': {
    params: [pageId: string];
    result: IpcResult<KbBlock[]>;
  };
  'kb:saveBlocks': {
    params: [pageId: string, blocks: KbBlockInput[]];
    result: IpcResult<KbBlock[]>;
  };
  'kb:reorderBlocks': {
    params: [pageId: string, blockIds: string[]];
    result: IpcResult<KbBlock[]>;
  };
  'kb:createDatabase': {
    params: [pageId: string, data?: { name?: string; schema?: string; viewType?: string }];
    result: IpcResult<KbDatabase>;
  };
  'kb:getDatabase': {
    params: [id: string];
    result: IpcResult<KbDatabase>;
  };
  'kb:updateDatabase': {
    params: [id: string, data: Partial<Omit<KbDatabase, 'id' | 'createdAt' | 'updatedAt'>>];
    result: IpcResult<KbDatabase>;
  };
  'kb:deleteDatabase': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'kb:listRecords': {
    params: [databaseId: string];
    result: IpcResult<KbRecord[]>;
  };
  'kb:createRecord': {
    params: [databaseId: string, data: Record<string, any>];
    result: IpcResult<KbRecord>;
  };
  'kb:updateRecord': {
    params: [id: string, data: Record<string, any>];
    result: IpcResult<KbRecord>;
  };
  'kb:deleteRecord': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'kb:reorderRecords': {
    params: [databaseId: string, recordIds: string[]];
    result: IpcResult<KbRecord[]>;
  };
  'kb:exportPage': {
    params: [pageId: string];
    result: IpcResult<string>;
  };
  'kb:importFile': {
    params: [filePath: string, parentId?: string];
    result: IpcResult<KbPage>;
  };

  // ---- KB Tags ----
  'kb:listTags': {
    params: [];
    result: IpcResult<KbTag[]>;
  };
  'kb:createTag': {
    params: [name: string, color?: string];
    result: IpcResult<KbTag>;
  };
  'kb:deleteTag': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'kb:getPageTags': {
    params: [pageId: string];
    result: IpcResult<KbTag[]>;
  };
  'kb:setPageTags': {
    params: [pageId: string, tagIds: string[]];
    result: IpcResult<void>;
  };

  // ---- AI Knowledge Base ----
  'ai:kbWrite': {
    params: [data: {
      prompt: string;
      context?: string;
      action: 'write' | 'brainstorm' | 'continue' | 'summarize' | 'translate' | 'grammar' | 'tone';
      tone?: string;
      language?: string;
      configId?: string;
    }];
    result: IpcResult<string>;
  };
  'ai:kbAnalyze': {
    params: [data: {
      text: string;
      action: 'explain' | 'qa' | 'summarize' | 'translate';
      question?: string;
      language?: string;
      configId?: string;
    }];
    result: IpcResult<string>;
  };
  'ai:kbDeepSearch': {
    params: [data: { query: string; configId?: string }];
    result: IpcResult<string>;
  };
  'ai:kbAnalyzeFile': {
    params: [data: { filePath: string; action?: 'summarize' | 'extractTerms' | 'qa'; question?: string; configId?: string }];
    result: IpcResult<string>;
  };

  // ---- Meeting Minutes ----
  'meeting:list': {
    params: [filters?: { projectId?: string; startDate?: string; endDate?: string }];
    result: IpcResult<MeetingMinute[]>;
  };
  'meeting:get': {
    params: [id: string];
    result: IpcResult<MeetingMinute>;
  };
  'meeting:create': {
    params: [data: Omit<MeetingMinute, 'id' | 'createdAt' | 'updatedAt'>];
    result: IpcResult<MeetingMinute>;
  };
  'meeting:update': {
    params: [id: string, data: Partial<Omit<MeetingMinute, 'id' | 'createdAt'>>];
    result: IpcResult<MeetingMinute>;
  };
  'meeting:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'meeting:aiSummarize': {
    params: [data: { transcript: string; meetingTitle?: string; configId?: string }];
    result: IpcResult<MeetingSummary>;
  };
  'meeting:exportWord': {
    params: [id: string];
    result: IpcResult<string>;
  };
  'meeting:startRecording': {
    params: [];
    result: IpcResult<string>;
  };
  'meeting:stopRecording': {
    params: [];
    result: IpcResult<void>;
  };
  'meeting:funasrTranscribe': {
    params: [recordingPath: string, serverUrl: string];
    result: IpcResult<string>;
  };
  // ── Task Progress (weekly progress & plan) ──
  'progress:list': {
    params: [taskId: string];
    result: IpcResult<TaskProgress[]>;
  };
  'progress:save': {
    params: [data: { taskId: string; progress?: string; plan?: string; operator?: string }];
    result: IpcResult<TaskProgress>;
  };
  // ── Skill System ──
  'skill:list': {
    params: [];
    result: IpcResult<Skill[]>;
  };
  'skill:get': {
    params: [id: string];
    result: IpcResult<Skill | null>;
  };
  'skill:getByName': {
    params: [name: string];
    result: IpcResult<Skill | null>;
  };
  'skill:create': {
    params: [data: {
      name: string;
      displayName: string;
      description?: string;
      version?: string;
      author?: string;
      prompt: string;
      parameters?: SkillParameter[];
      triggers?: string[];
      icon?: string;
    }];
    result: IpcResult<Skill>;
  };
  'skill:update': {
    params: [id: string, data: Partial<{
      name: string;
      displayName: string;
      description: string;
      version: string;
      author: string;
      prompt: string;
      parameters: SkillParameter[];
      triggers: string[];
      enabled: boolean;
      icon: string;
    }>];
    result: IpcResult<Skill | null>;
  };
  'skill:delete': {
    params: [id: string];
    result: IpcResult<void>;
  };
  'skill:toggle': {
    params: [id: string];
    result: IpcResult<Skill | null>;
  };
  'skill:upload': {
    params: [filePath: string];
    result: IpcResult<Skill>;
  };
  'skill:export': {
    params: [id: string, outputPath?: string];
    result: IpcResult<string>;
  };
  'skill:execute': {
    params: [skillName: string, userInput: string, configId?: string];
    result: IpcResult<string>;
  };
}

// ============================================================
// Dashboard Statistics
// ============================================================

export interface DashboardStats {
  totalTasks: number;
  inProgress: number;
  overdue: number;
  completed: number;
  completedRate: number;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  recentActivities: OperationHistory[];
  alertSummary: AlertSummary;
  todayDue: number;
  weekDue: number;
  monthDue: number;
}

// ============================================================
// Alert Types
// ============================================================

export interface AlertInfo {
  taskId: string;
  demandCode: string;
  description: string;
  developer: string;
  priority: Priority;
  status: TaskStatus;
  projectId: string;
  plannedStartDate: string;
  overallAlert: string;
  phaseAlerts: Array<{
    phase: string;
    phaseLabel: string;
    plannedDate: string | null;
    alertLevel: string;
    daysOverdue: number;
  }>;
  daysOverdue: number;
  estimatedHours: number | null;
  actualHours: number;
}

export interface AlertSummary {
  total: number;
  warning: number;
  overdue: number;
  severeOverdue: number;
}

// ============================================================
// Chart Types
// ============================================================

export interface ChartData {
  statusDistribution: Array<{ status: string; label: string; count: number; color: string }>;
  priorityDistribution: Array<{ priority: string; label: string; count: number; color: string }>;
  ganttData: Array<{
    taskId: string;
    demandCode: string;
    developer: string;
    phases: Array<{
      phase: string;
      label: string;
      startDate: string | null;
      endDate: string | null;
      color: string;
    }>;
  }>;
  effortAnalysis: Array<{
    phase: string;
    label: string;
    avgHours: number;
    taskCount: number;
  }>;
  burndownData: Array<{ date: string; remaining: number }>;
}

// ============================================================
// Checklist Types
// ============================================================

export interface ChecklistItem {
  id: string;
  personalTaskId: string;
  text: string;
  isCompleted: boolean;
  order: number;
}

// ============================================================
// Pomodoro Types
// ============================================================

export interface PomodoroStats {
  date: string;
  totalSessions: number;
  totalMinutes: number;
  completedSessions: number;
}

// ============================================================
// Notification Types
// ============================================================

export type NotificationType = 'TASK_OVERDUE' | 'STATUS_CHANGE' | 'COMMENT_ADDED' | 'TASK_ASSIGNED' | 'SYSTEM';

export interface NotificationRow {
  id: string;
  type: NotificationType;
  title: string;
  content: string;
  taskId: string | null;
  demandCode: string | null;
  userId: string;
  isRead: number;
  createdAt: string;
}

// ============================================================
// Personal Task Stats
// ============================================================

export interface PersonalTaskStats {
  todayCompleted: number;
  todayTotal: number;
  weekCompleted: number;
  weekTotal: number;
  monthCompleted: number;
  monthTotal: number;
  completionRate: number;
  listBreakdown: Array<{ listName: string; total: number; completed: number }>;
  periodData: Array<{ period: string; completed: number; total: number }>;
}

// ============================================================
// AI Model Types
// ============================================================

export interface AiConfig {
  id: string;
  provider: string;
  apiKey: string;
  apiUrl: string | null;
  model: string;
  isPreferred: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiModel {
  id: string;
  provider: string;
  model: string;
  displayName: string;
  isEnabled: boolean;
}

// ============================================================
// Skill Types
// ============================================================

export interface SkillParameter {
  name: string;
  description: string;
  required?: boolean;
}

export interface Skill {
  id: string;
  name: string;
  displayName: string;
  description: string;
  version: string;
  author: string;
  prompt: string;
  parameters: SkillParameter[];
  triggers: string[];
  enabled: boolean;
  builtIn: boolean;
  icon: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// Weekly Report Types
// ============================================================

export interface WeeklyReportItem {
  seq: number;
  taskItem: string;
  weeklyProgress: string;
  existingProblems: string;
  nextWeekPlan: string;
  responsiblePerson: string;
}

export interface WeeklyPendingItem {
  seq: number;
  pendingItem: string;
  currentStatus: string;
  urgencyLevel: string;
  expectedCompletionDate: string;
  remarks: string;
}

export interface WeeklySupportItem {
  seq: number;
  supportItem: string;
  supportContent: string;
  contactPerson: string;
  expectedCompletionDate: string;
  remarks: string;
}

export interface WeeklyNotificationItem {
  seq: number;
  notificationItem: string;
  notificationContent: string;
  scope: string;
  status: string;
  remarks: string;
}

export interface WeeklyReportData {
  projectName: string;
  reportDate: string;
  reportPeriod: string;
  reporter: string;
  progressItems: WeeklyReportItem[];
  pendingItems: WeeklyPendingItem[];
  supportItems: WeeklySupportItem[];
  notificationItems: WeeklyNotificationItem[];
}

// ============================================================
// Knowledge Base Types
// ============================================================

export interface KbPage {
  id: string;
  title: string;
  icon: string | null;
  parentId: string | null;
  isFavorite: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type KbBlockType = 'text' | 'h1' | 'h2' | 'h3' | 'bulletList' | 'numberedList' | 'codeBlock' | 'divider' | 'blockQuote' | 'todo' | 'callout' | 'toggle' | 'image' | 'bookmark' | 'simpleTable';

export interface KbBlock {
  id: string;
  pageId: string;
  type: KbBlockType;
  content: Record<string, any>;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface KbBlockInput {
  /** Block ID for persistence; temp-* IDs will be replaced with permanent UUIDs on save */
  id?: string;
  type: KbBlockType;
  content: Record<string, any>;
  sortOrder: number;
}

export interface KbDatabase {
  id: string;
  pageId: string;
  name: string;
  schema: string;  // JSON array of DbColumnDef
  viewType: string;  // 'table' | 'kanban'
  createdAt: string;
  updatedAt: string;
}

export interface KbRecord {
  id: string;
  databaseId: string;
  data: Record<string, any>;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface KbSearchResult {
  pages: KbPage[];
  blocks: KbBlock[];
}

export interface KbTag {
  id: string;
  name: string;
  color: string | null;
  createdAt: string;
}

// ============================================================
// Task Progress (weekly progress & plan)
// ============================================================

export interface TaskProgress {
  id: string;
  taskId: string;
  weekStart: string;
  weekEnd: string;
  progress: string;
  plan: string;
  operator: string | null;
  createdAt: string;
}

// ============================================================
// Meeting Minutes Types
// ============================================================

export interface MeetingMinute {
  id: string;
  projectId: string | null;
  title: string;
  meetingDate: string;
  meetingTime: string | null;
  meetingLocation: string | null;
  host: string | null;
  attendees: string[];
  absentees: string[];
  distribution: string | null;
  agenda: string | null;
  content: string | null;
  resolutions: ResolutionItem[];
  actionItems: ActionItem[];
  recorder: string | null;
  reviewer: string | null;
  approver: string | null;
  recordingPath: string | null;
  recordingDuration: number;
  aiSummary: string | null;
  aiRawTranscript: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResolutionItem {
  seq: number;
  content: string;
  responsible: string;
}

export interface ActionItem {
  seq: number;
  content: string;
  deadline: string;
  responsible: string;
}

export interface MeetingSummary {
  resolutions: ResolutionItem[];
  actionItems: ActionItem[];
  keyDecisions: string[];
  summary: string;
}
