/**
 * TaskFlow — Main Process IPC Handler Registration
 *
 * Central registry for all IPC handlers.
 * Each handler follows a consistent pattern:
 *   1. Validate parameters
 *   2. Execute business logic
 *   3. Return IpcResult<T>
 *
 * Error handling is centralized — unhandled errors are caught
 * and returned as { success: false, error: message }.
 */

import { ipcMain, app, dialog, BrowserWindow } from 'electron';
import path from 'path';
import * as fs from 'fs';
import type { IpcResult, MeetingSummary } from '../../shared/ipc/types';
import type { TaskStatus } from '../../shared/types/common';
import { getDatabasePath, checkDatabaseIntegrity, isDatabaseReady, getInitError, closeDatabase, getDb } from '../database';
import * as authService from '../services/auth.service';
import * as userService from '../services/user.service';
import * as portfolioService from '../services/portfolio.service';
import * as projectService from '../services/project.service';
import * as taskService from '../services/task.service';
import * as dependencyService from '../services/dependency.service';
import * as commentService from '../services/comment.service';
import * as importService from '../services/import.service';
import * as alertService from '../services/alert.service';
import * as statisticsService from '../services/statistics.service';
import * as personalTaskService from '../services/personal-task.service';
import * as backupService from '../services/backup.service';
import * as notificationService from '../services/notification.service';
import * as aiService from '../services/ai.service';
import * as weeklyReportService from '../services/weekly-report.service';
import * as knowledgeService from '../services/knowledge.service';

// ============================================================
// Handler registration utilities
// ============================================================

/** Valid TaskStatus values for runtime validation */
const VALID_TASK_STATUSES: ReadonlySet<string> = new Set<TaskStatus>([
  'NOT_STARTED', 'REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING',
  'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY', 'DEPLOYED',
  'CLOSED', 'CANCELLED', 'PENDING', 'PROCESSING',
]);

/**
 * Register an IPC handler with automatic error handling.
 * Wraps the handler function and catches any unhandled errors,
 * returning a consistent { success, data?, error? } result.
 */
export function registerHandler<TParams extends unknown[], TResult>(
  channel: string,
  handler: (...args: TParams) => TResult | Promise<TResult>,
): void {
  ipcMain.handle(channel, async (_event, ...args: TParams): Promise<IpcResult<Awaited<TResult>>> => {
    try {
      const result = await handler(...args);
      return { success: true, data: result as Awaited<TResult> };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[IPC] Error in ${channel}:`, message);
      return { success: false, error: message };
    }
  });
}

/**
 * Register an IPC handler that returns raw data (not wrapped in IpcResult).
 * Used for app-level handlers like getVersion, getPath.
 */
export function registerRawHandler<TParams extends unknown[], TResult>(
  channel: string,
  handler: (...args: TParams) => TResult | Promise<TResult>,
): void {
  ipcMain.handle(channel, async (_event, ...args: TParams) => {
    try {
      return await handler(...args);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[IPC] Error in ${channel}:`, error);
      throw error;
    }
  });
}

// ============================================================
// Meeting Minutes helpers
// ============================================================

/** Safely parse a JSON value that may be a string, array, or null. */
function parseJsonSafe(val: unknown): any[] {
  if (val == null) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try { return JSON.parse(val); } catch { return []; }
  }
  return [];
}

/** Escape HTML special characters to prevent XSS. */
function escapeHtml(str: string): string {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/** Generate a printable HTML document for a meeting minute. */
function generateMeetingHtml(m: any): string {
  const resolutions = parseJsonSafe(m.resolutions);
  const actionItems = parseJsonSafe(m.actionItems);
  const attendees = parseJsonSafe(m.attendees);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>会议纪要 - ${escapeHtml(m.title)}</title>
<style>body{font-family:SimSun,serif;margin:40px;font-size:14px}h1{text-align:center;font-size:20px}table{width:100%;border-collapse:collapse;margin:15px 0}td,th{border:1px solid #000;padding:8px 10px;text-align:left;vertical-align:top}.label{font-weight:bold;width:120px;background:#f5f5f5}.section-header{text-align:center;font-weight:bold;font-size:15px;background:#f0f0f0;padding:8px}</style></head><body>
<h1>会 议 纪 要</h1>
<table><tr><td class="label">编号</td><td>${escapeHtml(m.id?.substring(0,8) || '')}</td></tr>
<tr><td class="label">会议主题</td><td>${escapeHtml(m.title)}</td></tr>
<tr><td class="label">会议日期</td><td>${escapeHtml(m.meetingDate)} ${escapeHtml(m.meetingTime || '')}</td></tr>
<tr><td class="label">会议地点</td><td>${escapeHtml(m.meetingLocation || '')}</td></tr>
<tr><td class="label">主 持 人</td><td>${escapeHtml(m.host || '')}</td></tr>
<tr><td class="label">参会人员</td><td>${attendees.map((a: string) => escapeHtml(a)).join('、')}</td></tr>
<tr><td class="label">缺席人员</td><td>${(m.absentees || []).length ? (m.absentees || []).map((a: string) => escapeHtml(a)).join('、') : '无'}</td></tr>
<tr><td class="label">分发范围</td><td>${escapeHtml(m.distribution || '')}</td></tr></table>
<h2 class="section-header">会议议题记录</h2>
<div style="margin:10px 0"><strong>会议目的/内容：</strong><br/>${escapeHtml(m.agenda || '').replace(/\n/g, '<br/>')}</div>
<div style="margin:10px 0"><strong>会议内容：</strong><br/>${escapeHtml(m.content || '').replace(/\n/g, '<br/>')}</div>
${m.aiSummary ? `<div style="margin:10px 0;background:#f6ffed;border:1px solid #b7eb8f;padding:10px;border-radius:4px"><strong>AI 摘要：</strong><br/>${escapeHtml(m.aiSummary).replace(/\n/g, '<br/>')}</div>` : ''}
<h2 class="section-header">决议事项</h2>
<table><tr><th style="width:50px">序号</th><th>主要内容</th><th style="width:150px">责任部门/人</th></tr>
${resolutions.map((r: any) => `<tr><td style="text-align:center">${escapeHtml(String(r.seq))}</td><td>${escapeHtml(r.content)}</td><td>${escapeHtml(r.responsible)}</td></tr>`).join('')}
${resolutions.length === 0 ? '<tr><td colspan="3" style="text-align:center;color:#999">暂无决议事项</td></tr>' : ''}</table>
<h2 class="section-header">后续行动项</h2>
<table><tr><th style="width:50px">序号</th><th>行动项内容</th><th style="width:100px">完成时间</th><th style="width:150px">责任部门/人</th></tr>
${actionItems.map((a: any) => `<tr><td style="text-align:center">${escapeHtml(String(a.seq))}</td><td>${escapeHtml(a.content)}</td><td>${escapeHtml(a.deadline)}</td><td>${escapeHtml(a.responsible)}</td></tr>`).join('')}
${actionItems.length === 0 ? '<tr><td colspan="4" style="text-align:center;color:#999">暂无行动项</td></tr>' : ''}</table>
<table style="margin-top:30px"><tr>
<td class="label">纪要起草人/日期</td><td>${escapeHtml(m.recorder || '')}</td>
<td class="label">审核人/日期</td><td>${escapeHtml(m.reviewer || '')}</td>
<td class="label">批准人/日期</td><td>${escapeHtml(m.approver || '')}</td></tr></table>
</body></html>`;
}

// ============================================================
// Handler modules (will be populated as services are built)
// ============================================================

// Placeholder handlers that will be replaced with actual service calls
// when the corresponding service modules are implemented.

/**
 * Register all IPC handlers.
 * Called once during app startup, after database initialization.
 */
export function registerAllIpcHandlers(): void {
  console.log('[IPC] Registering IPC handlers...');

  // ---- App-level handlers ----
  registerRawHandler('app:getVersion', () => {
    return app.getVersion();
  });

  registerRawHandler('app:getPath', (name: string) => {
    return app.getPath(name as any);
  });

  registerRawHandler('app:getDbPath', () => {
    return getDatabasePath();
  });

  registerRawHandler('app:checkDbIntegrity', async () => {
    try {
      return await checkDatabaseIntegrity();
    } catch (error) {
      console.error('[IPC] checkDbIntegrity error:', error);
      return false;
    }
  });

  registerHandler('app:clearAllData', async () => {
    console.log('[IPC] app:clearAllData called');
    const db = getDb();
    // Order matters: delete child records first, then parent tables
    const tables = [
      // Knowledge Base (FK chains: records→databases, blocks→pages)
      'kb_database_records', 'kb_databases',
      'kb_blocks', 'kb_pages',
      // Task hierarchy
      'checklist_items', 'comment_attachments', 'task_comments',
      'task_dependencies', 'task_attachments', 'task_phases',
      'operation_history', 'notifications', 'personal_tasks',
      'tasks', 'projects', 'portfolios',
      // Note: ai_configs and ai_models are intentionally NOT cleared here.
      // They are user-specific AI configuration and should persist across data clears.
    ];
    let totalDeleted = 0;
    for (const table of tables) {
      try {
        const result = await db.prepare(`DELETE FROM ${table}`).run();
        const count = result?.changes || 0;
        totalDeleted += count;
        console.log(`[IPC] Cleared ${count} rows from ${table}`);
      } catch (e: any) {
        console.warn(`[IPC] Failed to clear ${table}: ${e.message}`);
      }
    }
    // Force save to disk
    db.save();
    console.log(`[IPC] Clear complete — ${totalDeleted} total rows deleted`);
    return { deleted: totalDeleted };
  });

  registerHandler('app:hasAnyUser', async () => {
    return await authService.hasAnyUser();
  });

  registerHandler('app:getDbStatus', async () => {
    return {
      ready: isDatabaseReady(),
      error: getInitError(),
    };
  });

  registerRawHandler('app:selectFile', async () => {
    const win = BrowserWindow.getFocusedWindow();
    if (!win) throw new Error('No active window');
    const result = await dialog.showOpenDialog(win, {
      title: '选择 Excel 文件',
      filters: [{ name: 'Excel 文件', extensions: ['xlsx', 'xls'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    console.log('[IPC] File selected:', result.filePaths[0]);
    return result.filePaths[0];
  });

  registerRawHandler('app:selectAttachmentFile', async () => {
    const win = BrowserWindow.getFocusedWindow();
    if (!win) throw new Error('No active window');
    const result = await dialog.showOpenDialog(win, {
      title: '选择附件文件',
      filters: [
        { name: '所有支持的文件', extensions: ['txt', 'md', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'png', 'jpg', 'jpeg', 'gif', 'zip', 'rar'] },
        { name: '所有文件', extensions: ['*'] },
      ],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    console.log('[IPC] Attachment selected:', result.filePaths[0]);
    return result.filePaths[0];
  });

  registerRawHandler('app:selectImageFile', async () => {
    const win = BrowserWindow.getFocusedWindow();
    if (!win) throw new Error('No active window');
    const result = await dialog.showOpenDialog(win, {
      title: '选择图片',
      filters: [
        { name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'] },
      ],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    const filePath = result.filePaths[0];
    console.log('[IPC] Image selected:', filePath);
    return filePath;
  });

  registerRawHandler('app:readImageFile', async (filePath: string) => {
    try {
      // filePath is an absolute path from dialog.showOpenDialog — read directly
      const ext = path.extname(filePath).toLowerCase();
      if (!['.png','.jpg','.jpeg','.gif','.webp','.bmp'].includes(ext)) {
        throw new Error('Only image files are allowed');
      }
      if (!filePath || !fs.existsSync(filePath)) return null;
      const stats = fs.statSync(filePath);
      const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
      if (stats.size > MAX_IMAGE_SIZE) {
        console.warn('[IPC] Image file too large:', filePath, stats.size, 'bytes');
        return 'error:Image file too large (max 5MB)';
      }
      const data = fs.readFileSync(filePath);
      const extDot = ext.replace('.', '');
      const mimeMap: Record<string, string> = {
        png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
        gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
        bmp: 'image/bmp', ico: 'image/x-icon',
      };
      const mime = mimeMap[extDot] || 'image/png';
      return `data:${mime};base64,${data.toString('base64')}`;
    } catch (e: any) {
      console.error('[IPC] Failed to read image file:', e.message);
      return null;
    }
  });

  registerRawHandler('app:downloadTemplate', async () => {
    const XLSX = await import('xlsx');
    const win = BrowserWindow.getFocusedWindow();
    if (!win) throw new Error('No active window');

    const AOA = [
      ['所属系统', '功能模块', '需求类型', '需求编码', '需求优先级', '需求提出人', '需求描述', '计划开始时间',
       '需求评估日期', '方案编写日期', '方案评审日期', '开发日期', '测试日期', '上线日期',
       '业务对接人', '业务顾问', '开发负责人', '任务状态', '实际耗时'],
      ['资产管理平台', '折旧模块', '新功能', 'REQ-DEMO-001', 'P1-高', '张三', '需求描述示例...', '2026-06-01',
       '2026-06-02', '2026-06-05', '2026-06-08', '2026-06-15', '2026-06-20', '2026-06-25',
       '李四', '王五', '赵六', '待启动', '40'],
    ];

    const result = await dialog.showSaveDialog(win, {
      title: '保存导入模板',
      defaultPath: `TaskFlow-AI-导入模板.xlsx`,
      filters: [{ name: 'Excel 文件', extensions: ['xlsx'] }],
    });

    if (result.canceled || !result.filePath) {
      return null;
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(AOA);
    // Set column widths for readability
    ws['!cols'] = [
      { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 20 }, { wch: 12 },
      { wch: 10 }, { wch: 30 }, { wch: 14 },
      { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
      { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, '导入模板');
    XLSX.writeFile(wb, result.filePath);

    console.log('[IPC] Template downloaded to:', result.filePath);
    return result.filePath;
  });

  // ---- Auth handlers ----
  registerHandler('auth:login', async (username: string, password: string) => {
    console.log('[IPC] auth:login called for user:', username);
    if (!isDatabaseReady()) {
      const err = getInitError() || '数据库未初始化';
      console.error('[IPC] auth:login blocked — DB not ready:', err);
      throw new Error(`数据库未就绪: ${err}`);
    }
    const result = await authService.login(username, password);
    console.log('[IPC] auth:login success, user:', result.username, 'role:', result.role);
    return result;
  });

  registerHandler('auth:setup', async (username: string, password: string, displayName: string) => {
    console.log('[IPC] auth:setup called for user:', username);
    const result = await authService.createInitialAdmin(username, password, displayName);
    console.log('[IPC] auth:setup success, user:', result.username, 'role:', result.role);
    return result;
  });

  registerHandler('auth:autoLogin', async () => {
    console.log('[IPC] auth:autoLogin called');
    if (!isDatabaseReady()) {
      console.warn('[IPC] auth:autoLogin: DB not ready, returning null');
      return null;
    }
    const result = await authService.autoLogin();
    if (result) {
      console.log('[IPC] auth:autoLogin success:', result.username, 'role:', result.role);
    } else {
      console.warn('[IPC] auth:autoLogin: no admin account found');
    }
    return result;
  });

  registerHandler('auth:logout', async () => {
    console.log('[IPC] auth:logout called');
    await authService.logout();
    return undefined as void;
  });

  registerHandler('auth:changePassword', async (userId: string, oldPassword: string, newPassword: string) => {
    await authService.changePassword(userId, oldPassword, newPassword);
    return undefined as void;
  });

  // ---- Portfolio handlers ----
  registerHandler('portfolio:list', async (filters?: any) => {
    return await portfolioService.listPortfolios(filters);
  });

  registerHandler('portfolio:get', async (id: string) => {
    return await portfolioService.getPortfolio(id);
  });

  registerHandler('portfolio:create', async (data: any) => {
    return await portfolioService.createPortfolio(data);
  });

  registerHandler('portfolio:update', async (id: string, data: any) => {
    return await portfolioService.updatePortfolio(id, data);
  });

  registerHandler('portfolio:delete', async (id: string) => {
    await portfolioService.deletePortfolio(id);
    return undefined as void;
  });

  // ---- Project handlers ----
  registerHandler('project:list', async (filters?: any) => {
    return await projectService.listProjects(filters);
  });

  registerHandler('project:get', async (id: string) => {
    return await projectService.getProject(id);
  });

  registerHandler('project:create', async (data: any) => {
    return await projectService.createProject(data);
  });

  registerHandler('project:update', async (id: string, data: any) => {
    return await projectService.updateProject(id, data);
  });

  registerHandler('project:delete', async (id: string) => {
    await projectService.deleteProject(id);
    return undefined as void;
  });

  // ---- Task handlers ----
  registerHandler('task:list', async (filters?: any) => {
    return await taskService.listTasks(filters);
  });

  registerHandler('task:get', async (id: string) => {
    return await taskService.getTask(id);
  });

  registerHandler('task:create', async (data: any, phases?: any) => {
    return await taskService.createTask(data, phases);
  });

  registerHandler('task:update', async (id: string, data: any) => {
    const operator = data.operator || 'system';
    return await taskService.updateTask(id, data, operator);
  });

  registerHandler('task:delete', async (id: string, operator?: string) => {
    await taskService.deleteTask(id, operator || 'system');
    return undefined as void;
  });

  registerHandler('task:search', async (query: string, limit?: number) => {
    const { searchTasksFallback } = await import('../database/fts');
    return await searchTasksFallback(query, limit);
  });

  registerHandler('task:import', async (filePath: string, projectId: string) => {
    return await importService.importFromExcel(filePath, projectId, 'system');
  });

  registerHandler('task:export', async (_filters?, _filePath?) => {
    throw new Error('Not implemented');
  });

  registerHandler('task:getFilterOptions', async () => {
    return await taskService.getFilterOptions();
  });

  registerHandler('task:generateCode', async (system: string, module: string) => {
    return await taskService.generateDemandCode(system, module);
  });

  registerHandler('task:updatePhase', async (taskId: string, phaseName: string, data: any) => {
    const phaseNames: Array<'reqEval' | 'solutionWrite' | 'solutionReview' | 'development' | 'testing' | 'deployment'> = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];
    const pn = phaseNames.find(p => p === phaseName) || 'development';
    const operator = data.operator || 'system';
    await taskService.updateTaskPhase(taskId, pn, { plannedDate: data.plannedDate, actualDate: data.actualDate, conclusion: data.conclusion }, operator);
    return undefined as void;
  });

  // ---- Comment handlers ----
  registerHandler('comment:list', async (taskId: string) => {
    return await commentService.listComments(taskId);
  });

  registerHandler('comment:create', async (data: any) => {
    return await commentService.createComment(data);
  });

  registerHandler('comment:delete', async (id: string) => {
    await commentService.deleteComment(id);
    return undefined as void;
  });

  // ---- Dependency handlers ----
  registerHandler('dependency:list', async (taskId: string) => {
    return await dependencyService.listDependencies(taskId);
  });

  registerHandler('dependency:create', async (data: any) => {
    return await dependencyService.createDependency(data);
  });

  registerHandler('dependency:delete', async (id: string) => {
    await dependencyService.deleteDependency(id);
    return undefined as void;
  });

  registerHandler('dependency:checkCycle', async (predecessorId: string, successorId: string) => {
    return await dependencyService.detectCycle(predecessorId, successorId);
  });

  registerHandler('dependency:validateTransition', async (taskId: string, newStatus: string) => {
    if (!VALID_TASK_STATUSES.has(newStatus)) {
      throw new Error(`Invalid task status: "${newStatus}". Must be one of: ${[...VALID_TASK_STATUSES].join(', ')}`);
    }
    return await dependencyService.validateStatusTransition(taskId, newStatus as TaskStatus);
  });

  // ---- Personal task handlers ----
  registerHandler('personal:list', async (filters?: any) => {
    return await personalTaskService.listPersonalTasks(filters);
  });

  registerHandler('personal:create', async (data: any) => {
    return await personalTaskService.createPersonalTask(data);
  });

  registerHandler('personal:update', async (id: string, data: any) => {
    return await personalTaskService.updatePersonalTask(id, data);
  });

  registerHandler('personal:delete', async (id: string) => {
    await personalTaskService.deletePersonalTask(id);
    return undefined as void;
  });

  registerHandler('personal:batchDelete', async (ids: string[]) => {
    return await personalTaskService.batchDeletePersonalTasks(ids);
  });

  registerHandler('personal:lists', async (createdBy?: string) => {
    return await personalTaskService.getLists(createdBy);
  });

  registerHandler('personal:createList', async (listName: string, createdBy: string) => {
    return await personalTaskService.createList(listName, createdBy);
  });

  registerHandler('personal:stats', async (createdBy?: string) => {
    return await personalTaskService.getPersonalTaskStats(createdBy);
  });

  // ---- User handlers ----
  registerHandler('user:list', async () => {
    return await userService.listUsers();
  });

  registerHandler('user:create', async (data: any) => {
    return await userService.createUser(data);
  });

  registerHandler('user:update', async (id: string, data: any) => {
    return await userService.updateUser(id, data);
  });

  registerHandler('user:delete', async (id: string) => {
    await userService.deleteUser(id);
    return undefined as void;
  });

  // ---- Backup handlers ----
  registerHandler('backup:create', async (includeAttachments?: boolean) => {
    return await backupService.createBackup(includeAttachments);
  });

  registerHandler('backup:restore', async (backupPath: string) => {
    await backupService.restoreBackup(backupPath);
    return undefined as void;
  });

  registerHandler('backup:list', async () => {
    return await backupService.listBackups();
  });

  // ---- History handlers ----
  registerHandler('history:list', async (taskId: string) => {
    return await taskService.getTaskHistory(taskId);
  });

  // ---- Statistics handlers ----
  registerHandler('stats:dashboard', async (projectId?: string) => {
    return await statisticsService.getDashboardStats(projectId);
  });

  registerHandler('stats:chart', async (filters?: { projectId?: string; taskId?: string }) => {
    return await statisticsService.getChartData(filters?.projectId, filters?.taskId);
  });

  // ---- Alert handlers ----
  registerHandler('alerts:list', async (projectId?: string) => {
    return await alertService.getAlerts(projectId);
  });

  registerHandler('alerts:summary', async (projectId?: string) => {
    return await alertService.getAlertSummary(projectId);
  });

  // ---- Checklist handlers ----
  registerHandler('checklist:list', async (personalTaskId: string) => {
    return await personalTaskService.getChecklist(personalTaskId);
  });

  registerHandler('checklist:add', async (data: any) => {
    return await personalTaskService.addChecklistItem(data);
  });

  registerHandler('checklist:update', async (id: string, data: any) => {
    return await personalTaskService.updateChecklistItem(id, data);
  });

  registerHandler('checklist:delete', async (id: string) => {
    await personalTaskService.deleteChecklistItem(id);
    return undefined as void;
  });

  // ---- Pomodoro handler (local stats) ----
  registerHandler('pomodoro:getStats', async (date?: string) => {
    const targetDate = date || new Date().toISOString().slice(0, 10);
    // Simple in-memory stats - would be persisted in a real implementation
    return {
      date: targetDate,
      totalSessions: 0,
      totalMinutes: 0,
      completedSessions: 0,
    };
  });

  // ---- Notification handlers ----
  registerHandler('notification:list', async (userId: string, limit?: number, unreadOnly?: boolean) => {
    return await notificationService.listNotifications(userId, limit, unreadOnly);
  });

  registerHandler('notification:unreadCount', async (userId: string) => {
    return await notificationService.getUnreadCount(userId);
  });

  registerHandler('notification:markRead', async (id: string) => {
    await notificationService.markAsRead(id);
    return undefined as void;
  });

  registerHandler('notification:markAllRead', async (userId: string) => {
    await notificationService.markAllAsRead(userId);
    return undefined as void;
  });

  // ---- AI Model handlers ----
  registerHandler('ai:listConfigs', async () => {
    return await aiService.listConfigs();
  });

  registerHandler('ai:getConfig', async (id: string) => {
    return await aiService.getConfig(id);
  });

  registerHandler('ai:createConfig', async (data: any) => {
    return await aiService.createConfig(data);
  });

  registerHandler('ai:updateConfig', async (id: string, data: any) => {
    return await aiService.updateConfig(id, data);
  });

  registerHandler('ai:deleteConfig', async (id: string) => {
    await aiService.deleteConfig(id);
    return undefined as void;
  });

  registerHandler('ai:listModels', async () => {
    return await aiService.listModels();
  });

  registerHandler('ai:updateModel', async (id: string, data: any) => {
    await aiService.updateModel(id, data);
    return undefined as void;
  });

  registerHandler('ai:chat', async (messages: any[], configId?: string) => {
    return await aiService.aiChat(messages, configId);
  });

  registerHandler('ai:testConnection', async (configId: string) => {
    return await aiService.testConnection(configId);
  });

  registerHandler('ai:getPreferredConfig', async () => {
    return await aiService.getPreferredConfig();
  });

  registerHandler('ai:searchAll', async (query: string, configId?: string) => {
    return await aiService.aiSearchAndAnswer(query, configId);
  });

  // ---- Weekly Report handlers ----
  registerHandler('weeklyReport:generate', async (data: any) => {
    return await weeklyReportService.generateWeeklyReport(
      data.projectIds || [data.projectId], data.startDate, data.endDate, data.aiConfigId
    );
  });

  registerHandler('weeklyReport:export', async (data: any, filePath?: string) => {
    return await weeklyReportService.exportWeeklyReport(data, filePath);
  });

  // ---- AI Quick Create Task (system-level) ----
  registerHandler('ai:quickCreate', async (data: {
    text: string; type?: 'personal' | 'project'; projectId?: string; operator: string;
    attachmentPath?: string; attachmentName?: string;
  }) => {
    return await aiService.quickCreateTask(data);
  });

  // ---- Knowledge Base handlers ----
  registerHandler('kb:listPages', async (parentId?: string) => {
    return await knowledgeService.listPages(parentId);
  });

  registerHandler('kb:getPage', async (id: string) => {
    return await knowledgeService.getPage(id);
  });

  registerHandler('kb:createPage', async (data: { title: string; icon?: string; parentId?: string }) => {
    return await knowledgeService.createPage(data);
  });

  registerHandler('kb:updatePage', async (id: string, data: any) => {
    return await knowledgeService.updatePage(id, data);
  });

  registerHandler('kb:deletePage', async (id: string) => {
    await knowledgeService.deletePage(id);
    return undefined as void;
  });

  registerHandler('kb:reorderPage', async (id: string, newParentId: string | null, newSortOrder: number) => {
    await knowledgeService.reorderPage(id, newParentId, newSortOrder);
    return undefined as void;
  });

  registerHandler('kb:searchPages', async (query: string) => {
    return await knowledgeService.searchPages(query);
  });

  registerHandler('kb:listBlocks', async (pageId: string) => {
    return await knowledgeService.listBlocks(pageId);
  });

  registerHandler('kb:saveBlocks', async (pageId: string, blocks: any[]) => {
    return await knowledgeService.saveBlocks(pageId, blocks);
  });

  registerHandler('kb:reorderBlocks', async (pageId: string, blockIds: string[]) => {
    return await knowledgeService.reorderBlocks(pageId, blockIds);
  });

  registerHandler('kb:createDatabase', async (pageId: string, data?: any) => {
    return await knowledgeService.createDatabase(pageId, data);
  });

  registerHandler('kb:getDatabase', async (id: string) => {
    return await knowledgeService.getDatabase(id);
  });

  registerHandler('kb:updateDatabase', async (id: string, data: any) => {
    return await knowledgeService.updateDatabase(id, data);
  });

  registerHandler('kb:deleteDatabase', async (id: string) => {
    await knowledgeService.deleteDatabase(id);
    return undefined as void;
  });

  registerHandler('kb:listRecords', async (databaseId: string) => {
    return await knowledgeService.listRecords(databaseId);
  });

  registerHandler('kb:createRecord', async (databaseId: string, data: any) => {
    return await knowledgeService.createRecord(databaseId, data);
  });

  registerHandler('kb:updateRecord', async (id: string, data: any) => {
    return await knowledgeService.updateRecord(id, data);
  });

  registerHandler('kb:deleteRecord', async (id: string) => {
    await knowledgeService.deleteRecord(id);
    return undefined as void;
  });

  registerHandler('kb:reorderRecords', async (databaseId: string, recordIds: string[]) => {
    return await knowledgeService.reorderRecords(databaseId, recordIds);
  });

  registerHandler('kb:exportPage', async (pageId: string) => {
    return await knowledgeService.exportPageAsMarkdown(pageId);
  });

  registerHandler('kb:importFile', async (filePath: string, parentId?: string) => {
    return await knowledgeService.importFile(filePath, parentId);
  });

  // ---- KB Tags handlers ----
  registerHandler('kb:listTags', async () => {
    return await knowledgeService.listTags();
  });

  registerHandler('kb:createTag', async (name: string, color?: string) => {
    return await knowledgeService.createTag(name, color);
  });

  registerHandler('kb:deleteTag', async (id: string) => {
    await knowledgeService.deleteTag(id);
    return undefined as void;
  });

  registerHandler('kb:getPageTags', async (pageId: string) => {
    return await knowledgeService.getPageTags(pageId);
  });

  registerHandler('kb:setPageTags', async (pageId: string, tagIds: string[]) => {
    await knowledgeService.setPageTags(pageId, tagIds);
    return undefined as void;
  });

  // ---- AI Knowledge Base handlers ----
  registerHandler('ai:kbWrite', async (data: any) => {
    return await aiService.aiKbWrite(data);
  });

  registerHandler('ai:kbAnalyze', async (data: any) => {
    return await aiService.aiKbAnalyze(data);
  });

  registerHandler('ai:kbDeepSearch', async (data: any) => {
    return await aiService.aiKbDeepSearch(data);
  });

  registerHandler('ai:kbAnalyzeFile', async (data: any) => {
    return await aiService.aiKbAnalyzeFile(data);
  });

  // ---- Meeting Minutes handlers ----
  registerHandler('meeting:list', async (filters?: { projectId?: string; startDate?: string; endDate?: string }) => {
    const { listMeetings } = await import('../services/meeting.service');
    return await listMeetings(filters);
  });

  registerHandler('meeting:get', async (id: string) => {
    const { getMeeting } = await import('../services/meeting.service');
    return await getMeeting(id);
  });

  registerHandler('meeting:create', async (data: any) => {
    const { createMeeting } = await import('../services/meeting.service');
    return await createMeeting(data);
  });

  registerHandler('meeting:update', async (id: string, data: any) => {
    const { updateMeeting } = await import('../services/meeting.service');
    return await updateMeeting(id, data);
  });

  // ─── Recording: renderer-side MediaRecorder file save ──────────────────────
  registerRawHandler('recorder:start', async () => {
    const { app } = require('electron');
    const path = require('path');
    const fs = require('fs');
    const userDataPath = app.getPath('userData');
    const dir = path.join(userDataPath, 'recordings');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, `recording-${Date.now()}.webm`);
  });

  registerRawHandler('recorder:stop', async () => true);

  registerRawHandler('recorder:saveBlob', async (filePath: string, base64Data: string) => {
    const fs = require('fs');
    const pathModule = require('path');
    if (!filePath.includes('recordings') || filePath.includes('..')) {
      throw new Error('Invalid recording path');
    }
    const dir = pathModule.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const buffer = Buffer.from(base64Data, 'base64');
    fs.writeFileSync(filePath, buffer);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).size === 0) {
      throw new Error('Audio file save failed: empty or missing');
    }
    console.log(`[Recorder] Saved: ${filePath} (${buffer.length} bytes)`);
    return filePath;
  });

  registerHandler('meeting:delete', async (id: string) => {
    const { deleteMeeting } = await import('../services/meeting.service');
    await deleteMeeting(id);
    return undefined as void;
  });

  registerHandler('meeting:aiSummarize', async (data: { transcript: string; meetingTitle?: string; configId?: string }) => {
    const meetingService = await import('../services/meeting.service');
    // Use AI to analyze the transcript via aiService.aiChat
    const systemPrompt = `你是一个专业的会议纪要助手。根据提供的会议录音文字稿，提取以下内容并以JSON格式返回：
{
  "summary": "会议摘要（200字以内）",
  "resolutions": [{"seq": 1, "content": "决议内容", "responsible": "责任部门/人"}],
  "actionItems": [{"seq": 1, "content": "行动项内容", "deadline": "完成时间", "responsible": "责任部门/人"}],
  "keyDecisions": ["关键决策1", "关键决策2"]
}
只返回JSON，不要其他内容。`;
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: `会议标题：${data.meetingTitle || '未命名'}\n\n录音文字稿：\n${data.transcript}` }
    ];
    try {
      const content = await aiService.aiChat(messages, data.configId);
      // Try to parse JSON from response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]) as MeetingSummary;
      }
      return { summary: content, resolutions: [], actionItems: [], keyDecisions: [] };
    } catch (e: any) {
      throw new Error(`AI 摘要生成失败: ${e.message}`);
    }
  });

  registerRawHandler('meeting:exportWord', async (id: string) => {
    const { getMeeting } = await import('../services/meeting.service');
    const meeting = await getMeeting(id);
    if (!meeting) throw new Error('Meeting not found');
    // Create a simple Word-compatible HTML file
    const { app } = require('electron');
    const path = require('path');
    const fs = require('fs');
    const desktopPath = app.getPath('desktop');
    const filename = `会议纪要_${meeting.title}_${meeting.meetingDate}.html`;
    const filePath = path.join(desktopPath, filename);
    const html = generateMeetingHtml(meeting);
    fs.writeFileSync(filePath, html, 'utf-8');
    return filePath;
  });

  registerRawHandler('meeting:startRecording', async () => {
    const { startRecording } = await import('../services/meeting.service');
    return await startRecording();
  });

  registerRawHandler('meeting:stopRecording', async () => {
    const { stopRecording } = await import('../services/meeting.service');
    await stopRecording();
  });

  registerRawHandler('meeting:funasrTranscribe', async (recordingPath: string, serverUrl: string) => {
    const { funasrTranscribe } = await import('../services/meeting.service');
    return await funasrTranscribe(recordingPath, serverUrl);
  });

  // ── Skill System ──

  registerHandler('skill:list', async () => {
    const skillService = await import('../services/skill.service');
    return await skillService.listSkills();
  });

  registerHandler('skill:get', async (id: string) => {
    const skillService = await import('../services/skill.service');
    return await skillService.getSkill(id);
  });

  registerHandler('skill:getByName', async (name: string) => {
    const skillService = await import('../services/skill.service');
    return await skillService.getSkillByName(name);
  });

  registerHandler('skill:create', async (data: any) => {
    const skillService = await import('../services/skill.service');
    return await skillService.createSkill(data);
  });

  registerHandler('skill:update', async (id: string, data: any) => {
    const skillService = await import('../services/skill.service');
    return await skillService.updateSkill(id, data);
  });

  registerHandler('skill:delete', async (id: string) => {
    const { deleteSkill } = await import('../services/skill.service');
    await deleteSkill(id);
    return undefined as void;
  });

  registerHandler('skill:toggle', async (id: string) => {
    const skillService = await import('../services/skill.service');
    return await skillService.toggleSkill(id);
  });

  registerRawHandler('skill:upload', async (filePath: string) => {
    const skillService = await import('../services/skill.service');
    return await skillService.importSkillFromFile(filePath);
  });

  registerRawHandler('skill:export', async (id: string, outputPath?: string) => {
    const skillService = await import('../services/skill.service');
    return await skillService.exportSkillToFile(id, outputPath);
  });

  registerHandler('skill:execute', async (skillName: string, userInput: string, configId?: string) => {
    const skillService = await import('../services/skill.service');
    return await skillService.executeSkill(skillName, userInput, configId);
  });

  // ── Task Progress ──
  registerHandler('progress:list', async (taskId: string) => {
    const { listProgress } = await import('../services/task-progress.service');
    return await listProgress(taskId);
  });

  registerHandler('progress:save', async (data: { taskId: string; progress?: string; plan?: string; operator?: string }) => {
    const { saveProgress } = await import('../services/task-progress.service');
    return await saveProgress(data);
  });

  console.log('[IPC] All IPC handlers registered');
}
