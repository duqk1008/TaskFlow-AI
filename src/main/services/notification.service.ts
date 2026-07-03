/**
 * TaskFlow — Notification Service (sql.js)
 *
 * Handles user notifications: create, list, mark-read, unread count.
 * Notifications are created automatically on key events (task overdue,
 * status change, comment added) and can link directly to task details.
 */

import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';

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

/** Create a notification and return it */
export async function createNotification(data: {
  type: NotificationType; title: string; content: string;
  taskId?: string; userId: string;
}): Promise<NotificationRow> {
  const db = getDb();
  const id = uuidv4();
  const now = new Date().toISOString();

  // Get demand code if task linked
  let demandCode: string | null = null;
  if (data.taskId) {
    try {
      const task = await db.prepare('SELECT demand_code FROM tasks WHERE id = ?').get(data.taskId) as any;
      demandCode = task?.demandCode || task?.demand_code || null;
    } catch (e) { console.warn('[Notification] Failed to query demand_code:', e); }
  }

  await db.prepare(`
    INSERT INTO notifications (id, type, title, content, task_id, demand_code, user_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(id, data.type, data.title, data.content, data.taskId || null, demandCode, data.userId, now);

  return {
    id, type: data.type, title: data.title, content: data.content,
    taskId: data.taskId || null, demandCode, userId: data.userId,
    isRead: 0, createdAt: now,
  };
}

/** Create overdue alert notification for a task */
export async function notifyTaskOverdue(taskId: string, demandCode: string, daysOverdue: number, userId: string): Promise<void> {
  await createNotification({
    type: 'TASK_OVERDUE',
    title: `任务延期预警`,
    content: `任务 ${demandCode} 已延期 ${daysOverdue} 天，请及时处理！`,
    taskId,
    userId,
  });
}

/** Create status change notification */
export async function notifyStatusChange(taskId: string, demandCode: string, oldStatus: string, newStatus: string, userId: string): Promise<void> {
  const statusLabels: Record<string, string> = {
    NOT_STARTED: '未启动', REQ_EVALUATING: '需求评估中', SOLUTION_WRITING: '方案编写中',
    SOLUTION_REVIEWING: '方案评审中', DEVELOPING: '开发中', TESTING: '测试中',
    READY_TO_DEPLOY: '待上线', DEPLOYED: '已上线', CLOSED: '已关闭', CANCELLED: '已取消',
  };
  await createNotification({
    type: 'STATUS_CHANGE',
    title: `任务状态变更`,
    content: `任务 ${demandCode} 状态从「${statusLabels[oldStatus] || oldStatus}」变更为「${statusLabels[newStatus] || newStatus}」`,
    taskId,
    userId,
  });
}

/** List notifications for a user (most recent first) */
export async function listNotifications(userId: string, limit?: number, unreadOnly?: boolean): Promise<NotificationRow[]> {
  const db = getDb();
  let sql = 'SELECT * FROM notifications WHERE user_id = ?';
  const params: any[] = [userId];
  if (unreadOnly) {
    sql += ' AND is_read = 0';
  }
  sql += ' ORDER BY created_at DESC';
  if (limit) {
    sql += ' LIMIT ?';
    params.push(limit);
  }
  return await db.prepare(sql).all(...params) as NotificationRow[];
}

/** Get unread notification count */
export async function getUnreadCount(userId: string): Promise<number> {
  const db = getDb();
  const row = await db.prepare(
    'SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0'
  ).get(userId) as any;
  return row?.cnt || 0;
}

/** Mark a notification as read */
export async function markAsRead(notificationId: string): Promise<void> {
  const db = getDb();
  await db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(notificationId);
}

/** Mark all notifications as read for a user */
export async function markAllAsRead(userId: string): Promise<void> {
  const db = getDb();
  await db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(userId);
}

/** Seed a batch of demo notifications for testing */
export async function seedNotifications(userId: string, taskIds?: string[]): Promise<void> {
  const db = getDb();
  const count = (await db.prepare('SELECT COUNT(*) as cnt FROM notifications').get() as any)?.cnt || 0;
  if (count > 0) return;

  const demos: Array<{ type: NotificationType; title: string; content: string; taskId?: string }> = [
    { type: 'TASK_OVERDUE', title: '严重延期提醒', content: '任务 REQ-资产管理平台-折旧-001 已延期 5 天，请立即处理！', taskId: taskIds?.[0] },
    { type: 'STATUS_CHANGE', title: '任务已上线', content: '任务 REQ-资产管理平台-折旧-004 已成功上线，实际耗时 48h', taskId: taskIds?.[3] },
    { type: 'COMMENT_ADDED', title: '新评论提醒', content: '李经理 在任务 REQ-资产管理平台-盘点-001 中添加了新评论', taskId: taskIds?.[5] },
    { type: 'TASK_ASSIGNED', title: '任务分配', content: '您被分配为任务 REQ-资产管理平台-折旧-003 的开发负责人', taskId: taskIds?.[2] },
    { type: 'SYSTEM', title: '系统通知', content: 'TaskFlow-AI 已成功完成每日数据备份，备份大小: 2.3MB' },
    { type: 'TASK_OVERDUE', title: '即将到期提醒', content: '任务 REQ-资产管理平台-盘点-003 计划明天开始，请做好准备', taskId: taskIds?.[7] },
    { type: 'STATUS_CHANGE', title: '进入测试阶段', content: '任务 REQ-资产管理平台-盘点-001 已进入测试阶段', taskId: taskIds?.[5] },
    { type: 'COMMENT_ADDED', title: '方案评审意见', content: '孙顾问 对任务 REQ-资产管理平台-折旧-002 方案提出了修改意见', taskId: taskIds?.[1] },
  ];

  const now = new Date().toISOString();
  for (let i = 0; i < demos.length; i++) {
    const d = demos[i];
    const createdAt = new Date(Date.now() - i * 3600000 * 2).toISOString(); // each 2 hours apart
    const demandCode = d.taskId
      ? ((await db.prepare('SELECT demand_code FROM tasks WHERE id = ?').get(d.taskId) as any)?.demandCode || null)
      : null;

    await db.prepare(`
      INSERT INTO notifications (id, type, title, content, task_id, demand_code, user_id, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), d.type, d.title, d.content, d.taskId || null, demandCode, userId, i < 2 ? 0 : 1, createdAt);
  }
  console.log('[Notification] ✅ Demo notifications seeded:', demos.length);
}
