/**
 * TaskFlow — Notification Service Tests
 *
 * Tests the notification system logic:
 *   - Notification type validation
 *   - Notification CRUD operations (conceptual)
 *   - Mark as read / mark all read
 *   - Unread count calculation
 *   - Notification content generation
 *   - Seed data validation
 */

import { describe, it, expect } from 'vitest';

// ============================================================
// Inline types and utilities replicating notification.service.ts
// ============================================================

type NotificationType = 'TASK_OVERDUE' | 'STATUS_CHANGE' | 'COMMENT_ADDED' | 'TASK_ASSIGNED' | 'SYSTEM';

interface NotificationRow {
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

const NOTIFICATION_TYPES: NotificationType[] = [
  'TASK_OVERDUE', 'STATUS_CHANGE', 'COMMENT_ADDED', 'TASK_ASSIGNED', 'SYSTEM',
];

const STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: '未启动', REQ_EVALUATING: '需求评估中', SOLUTION_WRITING: '方案编写中',
  SOLUTION_REVIEWING: '方案评审中', DEVELOPING: '开发中', TESTING: '测试中',
  READY_TO_DEPLOY: '待上线', DEPLOYED: '已上线', CLOSED: '已关闭', CANCELLED: '已取消',
};

function generateNotificationId(): string {
  const hex = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) { s += '-'; continue; }
    if (i === 14) { s += '4'; continue; }
    if (i === 19) { s += hex[(Math.random() * 4 | 0) + 8]; continue; }
    s += hex[Math.random() * 16 | 0];
  }
  return s;
}

function createNotification(data: {
  type: NotificationType; title: string; content: string;
  taskId?: string; userId: string; demandCode?: string;
}): NotificationRow {
  return {
    id: generateNotificationId(),
    type: data.type,
    title: data.title,
    content: data.content,
    taskId: data.taskId || null,
    demandCode: data.demandCode || null,
    userId: data.userId,
    isRead: 0,
    createdAt: new Date().toISOString(),
  };
}

function notifyTaskOverdue(taskId: string, demandCode: string, daysOverdue: number, userId: string): NotificationRow {
  return createNotification({
    type: 'TASK_OVERDUE',
    title: `任务延期预警`,
    content: `任务 ${demandCode} 已延期 ${daysOverdue} 天，请及时处理！`,
    taskId,
    userId,
    demandCode,
  });
}

function notifyStatusChange(taskId: string, demandCode: string, oldStatus: string, newStatus: string, userId: string): NotificationRow {
  return createNotification({
    type: 'STATUS_CHANGE',
    title: `任务状态变更`,
    content: `任务 ${demandCode} 状态从「${STATUS_LABELS[oldStatus] || oldStatus}」变更为「${STATUS_LABELS[newStatus] || newStatus}」`,
    taskId,
    userId,
    demandCode,
  });
}

function listNotifications(
  notifications: NotificationRow[],
  userId: string,
  limit?: number,
  unreadOnly?: boolean,
): NotificationRow[] {
  let result = notifications.filter((n) => n.userId === userId);
  if (unreadOnly) {
    result = result.filter((n) => n.isRead === 0);
  }
  result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (limit) {
    result = result.slice(0, limit);
  }
  return result;
}

function getUnreadCount(notifications: NotificationRow[], userId: string): number {
  return notifications.filter((n) => n.userId === userId && n.isRead === 0).length;
}

function markAsRead(notifications: NotificationRow[], notificationId: string): NotificationRow[] {
  return notifications.map((n) =>
    n.id === notificationId ? { ...n, isRead: 1 } : n,
  );
}

function markAllAsRead(notifications: NotificationRow[], userId: string): NotificationRow[] {
  return notifications.map((n) =>
    n.userId === userId && n.isRead === 0 ? { ...n, isRead: 1 } : n,
  );
}

// Demo seed data from notification.service.ts
const SEED_NOTIFICATIONS_DATA: Array<{
  type: NotificationType; title: string; content: string;
}> = [
  { type: 'TASK_OVERDUE', title: '严重延期提醒', content: '任务 REQ-资产管理平台-折旧-001 已延期 5 天，请立即处理！' },
  { type: 'STATUS_CHANGE', title: '任务已上线', content: '任务 REQ-资产管理平台-折旧-004 已成功上线，实际耗时 48h' },
  { type: 'COMMENT_ADDED', title: '新评论提醒', content: '李经理 在任务 REQ-资产管理平台-盘点-001 中添加了新评论' },
  { type: 'TASK_ASSIGNED', title: '任务分配', content: '您被分配为任务 REQ-资产管理平台-折旧-003 的开发负责人' },
  { type: 'SYSTEM', title: '系统通知', content: 'TaskFlow 已成功完成每日数据备份，备份大小: 2.3MB' },
  { type: 'TASK_OVERDUE', title: '即将到期提醒', content: '任务 REQ-资产管理平台-盘点-003 计划明天开始，请做好准备' },
  { type: 'STATUS_CHANGE', title: '进入测试阶段', content: '任务 REQ-资产管理平台-盘点-001 已进入测试阶段' },
  { type: 'COMMENT_ADDED', title: '方案评审意见', content: '孙顾问 对任务 REQ-资产管理平台-折旧-002 方案提出了修改意见' },
];

describe('NotificationService — notification types', () => {
  it('should have exactly 5 notification types', () => {
    expect(NOTIFICATION_TYPES).toHaveLength(5);
  });

  it('should have all required notification types', () => {
    expect(NOTIFICATION_TYPES).toContain('TASK_OVERDUE');
    expect(NOTIFICATION_TYPES).toContain('STATUS_CHANGE');
    expect(NOTIFICATION_TYPES).toContain('COMMENT_ADDED');
    expect(NOTIFICATION_TYPES).toContain('TASK_ASSIGNED');
    expect(NOTIFICATION_TYPES).toContain('SYSTEM');
  });

  it('all notification types should be unique', () => {
    const unique = new Set(NOTIFICATION_TYPES);
    expect(unique.size).toBe(NOTIFICATION_TYPES.length);
  });
});

describe('NotificationService — createNotification()', () => {
  it('should create a notification with correct fields', () => {
    const n = createNotification({
      type: 'TASK_OVERDUE',
      title: '测试通知',
      content: '这是一个测试通知',
      taskId: 'task-123',
      userId: 'user-1',
    });
    expect(n.id).toBeDefined();
    expect(n.id.length).toBe(36);
    expect(n.type).toBe('TASK_OVERDUE');
    expect(n.title).toBe('测试通知');
    expect(n.content).toBe('这是一个测试通知');
    expect(n.taskId).toBe('task-123');
    expect(n.userId).toBe('user-1');
    expect(n.isRead).toBe(0);
    expect(n.createdAt).toBeDefined();
  });

  it('should create notification without taskId', () => {
    const n = createNotification({
      type: 'SYSTEM',
      title: '系统通知',
      content: '系统消息',
      userId: 'user-1',
    });
    expect(n.taskId).toBeNull();
  });

  it('should generate unique IDs for each notification', () => {
    const n1 = createNotification({ type: 'SYSTEM', title: '通知1', content: '内容1', userId: 'u1' });
    const n2 = createNotification({ type: 'SYSTEM', title: '通知2', content: '内容2', userId: 'u1' });
    expect(n1.id).not.toBe(n2.id);
  });
});

describe('NotificationService — notifyTaskOverdue()', () => {
  it('should create overdue notification with correct content', () => {
    const n = notifyTaskOverdue('task-1', 'REQ-001', 5, 'user-1');
    expect(n.type).toBe('TASK_OVERDUE');
    expect(n.title).toBe('任务延期预警');
    expect(n.content).toContain('已延期 5 天');
    expect(n.content).toContain('REQ-001');
    expect(n.taskId).toBe('task-1');
  });

  it('should handle 1 day overdue correctly', () => {
    const n = notifyTaskOverdue('task-2', 'REQ-002', 1, 'user-2');
    expect(n.content).toContain('已延期 1 天');
  });

  it('should handle 0 days overdue (due today)', () => {
    const n = notifyTaskOverdue('task-3', 'REQ-003', 0, 'user-3');
    expect(n.content).toContain('已延期 0 天');
  });
});

describe('NotificationService — notifyStatusChange()', () => {
  it('should create status change notification with Chinese labels', () => {
    const n = notifyStatusChange('task-1', 'REQ-001', 'NOT_STARTED', 'REQ_EVALUATING', 'user-1');
    expect(n.type).toBe('STATUS_CHANGE');
    expect(n.content).toContain('REQ-001');
    expect(n.content).toContain('未启动');
    expect(n.content).toContain('需求评估中');
  });

  it('should handle all 10 status transitions', () => {
    const statuses = Object.keys(STATUS_LABELS);
    for (let i = 0; i < statuses.length - 1; i++) {
      const n = notifyStatusChange('task-x', 'REQ-X', statuses[i], statuses[i + 1], 'user-1');
      expect(n.content).toContain(STATUS_LABELS[statuses[i]]);
      expect(n.content).toContain(STATUS_LABELS[statuses[i + 1]]);
    }
  });

  it('should fallback to raw status key if label missing', () => {
    const n = notifyStatusChange('task-x', 'REQ-X', 'UNKNOWN_STATUS', 'ANOTHER_UNKNOWN', 'user-1');
    expect(n.content).toContain('UNKNOWN_STATUS');
    expect(n.content).toContain('ANOTHER_UNKNOWN');
  });
});

describe('NotificationService — listNotifications()', () => {
  const sampleNotifications: NotificationRow[] = [
    { id: 'n1', type: 'TASK_OVERDUE', title: '延期1', content: '内容1', taskId: null, demandCode: null, userId: 'user-1', isRead: 0, createdAt: '2026-05-19T10:00:00Z' },
    { id: 'n2', type: 'STATUS_CHANGE', title: '状态变更', content: '内容2', taskId: null, demandCode: null, userId: 'user-1', isRead: 0, createdAt: '2026-05-19T09:00:00Z' },
    { id: 'n3', type: 'SYSTEM', title: '系统', content: '内容3', taskId: null, demandCode: null, userId: 'user-1', isRead: 1, createdAt: '2026-05-19T08:00:00Z' },
    { id: 'n4', type: 'SYSTEM', title: '其他用户', content: '内容4', taskId: null, demandCode: null, userId: 'user-2', isRead: 0, createdAt: '2026-05-19T07:00:00Z' },
  ];

  it('should list notifications for a specific user', () => {
    const result = listNotifications(sampleNotifications, 'user-1');
    expect(result).toHaveLength(3);
  });

  it('should return empty array for user with no notifications', () => {
    const result = listNotifications(sampleNotifications, 'user-999');
    expect(result).toHaveLength(0);
  });

  it('should filter by unread only', () => {
    const result = listNotifications(sampleNotifications, 'user-1', undefined, true);
    expect(result).toHaveLength(2);
    expect(result.every((n) => n.isRead === 0)).toBe(true);
  });

  it('should limit results when limit is set', () => {
    const result = listNotifications(sampleNotifications, 'user-1', 2);
    expect(result).toHaveLength(2);
  });

  it('should return most recent first', () => {
    const result = listNotifications(sampleNotifications, 'user-1');
    expect(result[0].id).toBe('n1');
    expect(result[result.length - 1].id).toBe('n3');
  });

  it('should combine unread filter with limit', () => {
    const result = listNotifications(sampleNotifications, 'user-1', 1, true);
    expect(result).toHaveLength(1);
    expect(result[0].isRead).toBe(0);
  });
});

describe('NotificationService — getUnreadCount()', () => {
  const sampleNotifications: NotificationRow[] = [
    { id: 'n1', type: 'SYSTEM', title: '通知1', content: '', taskId: null, demandCode: null, userId: 'user-1', isRead: 0, createdAt: '' },
    { id: 'n2', type: 'SYSTEM', title: '通知2', content: '', taskId: null, demandCode: null, userId: 'user-1', isRead: 0, createdAt: '' },
    { id: 'n3', type: 'SYSTEM', title: '通知3', content: '', taskId: null, demandCode: null, userId: 'user-1', isRead: 1, createdAt: '' },
    { id: 'n4', type: 'SYSTEM', title: '通知4', content: '', taskId: null, demandCode: null, userId: 'user-2', isRead: 0, createdAt: '' },
  ];

  it('should count unread notifications for a user', () => {
    expect(getUnreadCount(sampleNotifications, 'user-1')).toBe(2);
  });

  it('should return 0 when all notifications are read', () => {
    const allRead = sampleNotifications.map((n) => ({ ...n, isRead: 1 }));
    expect(getUnreadCount(allRead, 'user-1')).toBe(0);
  });

  it('should not count other users notifications', () => {
    const count = getUnreadCount(sampleNotifications, 'user-2');
    expect(count).toBe(1);
  });
});

describe('NotificationService — markAsRead()', () => {
  it('should mark a specific notification as read', () => {
    const notifications: NotificationRow[] = [
      { id: 'n1', type: 'SYSTEM', title: '通知1', content: '', taskId: null, demandCode: null, userId: 'u1', isRead: 0, createdAt: '' },
      { id: 'n2', type: 'SYSTEM', title: '通知2', content: '', taskId: null, demandCode: null, userId: 'u1', isRead: 0, createdAt: '' },
    ];
    const result = markAsRead(notifications, 'n1');
    expect(result.find((n) => n.id === 'n1')!.isRead).toBe(1);
    expect(result.find((n) => n.id === 'n2')!.isRead).toBe(0);
  });

  it('should not change state for non-existent notification', () => {
    const notifications: NotificationRow[] = [
      { id: 'n1', type: 'SYSTEM', title: '通知1', content: '', taskId: null, demandCode: null, userId: 'u1', isRead: 0, createdAt: '' },
    ];
    const result = markAsRead(notifications, 'non-existent');
    expect(result[0].isRead).toBe(0);
  });
});

describe('NotificationService — markAllAsRead()', () => {
  it('should mark all notifications as read for a user', () => {
    const notifications: NotificationRow[] = [
      { id: 'n1', type: 'SYSTEM', title: '通知1', content: '', taskId: null, demandCode: null, userId: 'u1', isRead: 0, createdAt: '' },
      { id: 'n2', type: 'SYSTEM', title: '通知2', content: '', taskId: null, demandCode: null, userId: 'u1', isRead: 0, createdAt: '' },
      { id: 'n3', type: 'SYSTEM', title: '通知3', content: '', taskId: null, demandCode: null, userId: 'u2', isRead: 0, createdAt: '' },
    ];
    const result = markAllAsRead(notifications, 'u1');
    expect(result.find((n) => n.id === 'n1')!.isRead).toBe(1);
    expect(result.find((n) => n.id === 'n2')!.isRead).toBe(1);
    expect(result.find((n) => n.id === 'n3')!.isRead).toBe(0); // other user
  });

  it('should not change already read notifications', () => {
    const notifications: NotificationRow[] = [
      { id: 'n1', type: 'SYSTEM', title: '通知1', content: '', taskId: null, demandCode: null, userId: 'u1', isRead: 1, createdAt: '' },
    ];
    const result = markAllAsRead(notifications, 'u1');
    expect(result[0].isRead).toBe(1);
  });
});

describe('NotificationService — seed data validation', () => {
  it('should have exactly 8 seed notifications', () => {
    expect(SEED_NOTIFICATIONS_DATA).toHaveLength(8);
  });

  it('should have unique titles for each seed notification', () => {
    const titles = SEED_NOTIFICATIONS_DATA.map((n) => n.title);
    const uniqueTitles = new Set(titles);
    expect(uniqueTitles.size).toBe(titles.length);
  });

  it('should have all 5 notification types covered in seed data', () => {
    const typesInSeed = new Set(SEED_NOTIFICATIONS_DATA.map((n) => n.type));
    for (const t of NOTIFICATION_TYPES) {
      expect(typesInSeed.has(t)).toBe(true);
    }
  });

  it('every seed notification should have non-empty content', () => {
    for (const n of SEED_NOTIFICATIONS_DATA) {
      expect(n.content.length).toBeGreaterThan(0);
    }
  });

  it('seed notifications should cover realistic scenarios', () => {
    const titles = SEED_NOTIFICATIONS_DATA.map((n) => n.title);
    expect(titles).toContain('严重延期提醒');
    expect(titles).toContain('任务已上线');
    expect(titles).toContain('新评论提醒');
    expect(titles).toContain('任务分配');
    expect(titles).toContain('系统通知');
    expect(titles).toContain('即将到期提醒');
    expect(titles).toContain('进入测试阶段');
    expect(titles).toContain('方案评审意见');
  });
});

describe('NotificationService — STATUS_LABELS coverage', () => {
  const ALL_STATUSES = [
    'NOT_STARTED', 'REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING',
    'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY', 'DEPLOYED', 'CLOSED', 'CANCELLED',
  ];

  it('should have Chinese label for every status', () => {
    for (const s of ALL_STATUSES) {
      expect(STATUS_LABELS[s]).toBeDefined();
      expect(STATUS_LABELS[s].length).toBeGreaterThan(0);
    }
  });

  it('should cover exactly 10 statuses', () => {
    expect(Object.keys(STATUS_LABELS)).toHaveLength(10);
  });
});

describe('NotificationService — large notification set', () => {
  it('should handle 1000 notifications without issues', () => {
    const notifications: NotificationRow[] = [];
    for (let i = 0; i < 1000; i++) {
      notifications.push({
        id: `n-${i}`,
        type: i % 5 === 0 ? 'SYSTEM' : i % 5 === 1 ? 'TASK_OVERDUE' : i % 5 === 2 ? 'STATUS_CHANGE' : i % 5 === 3 ? 'COMMENT_ADDED' : 'TASK_ASSIGNED',
        title: `通知 ${i}`,
        content: `内容 ${i}`,
        taskId: i % 2 === 0 ? `task-${i}` : null,
        demandCode: i % 3 === 0 ? `REQ-${i}` : null,
        userId: i % 10 === 0 ? 'user-2' : 'user-1',
        isRead: i % 4 === 0 ? 1 : 0,
        createdAt: new Date(Date.now() - i * 3600000).toISOString(),
      });
    }

    const user1Notifications = listNotifications(notifications, 'user-1');
    expect(user1Notifications.length).toBe(900); // 1000 - 100 (user-2)

    const unread = getUnreadCount(notifications, 'user-1');
    expect(unread).toBeGreaterThan(0);

    const limited = listNotifications(notifications, 'user-1', 10);
    expect(limited).toHaveLength(10);

    const afterMarkAll = markAllAsRead(notifications, 'user-1');
    expect(getUnreadCount(afterMarkAll, 'user-1')).toBe(0);
  });
});
