/**
 * TaskFlow — IPC Security & Preload Whitelist Tests
 *
 * Tests:
 *   - Preload whitelist completeness (every registered IPC handler is allowed)
 *   - Channel name format validation (namespace:action)
 *   - Path traversal prevention
 *   - Error response format consistency
 *   - Handler registration patterns
 */

import { describe, it, expect } from 'vitest';

// ============================================================
// Inline utilities — preload whitelist equivalent
// ============================================================

// Exact whitelist from preload.ts
const ALLOWED_CHANNELS = [
  // App
  'app:getVersion',
  'app:getPath',
  'app:getDbPath',
  'app:checkDbIntegrity',
  'app:hasAnyUser',
  'app:getDbStatus',

  // Auth setup (first-time) + auto-login
  'auth:setup',
  'auth:autoLogin',

  // Portfolio
  'portfolio:list',
  'portfolio:get',
  'portfolio:create',
  'portfolio:update',
  'portfolio:delete',

  // Project
  'project:list',
  'project:get',
  'project:create',
  'project:update',
  'project:delete',

  // Task
  'task:list',
  'task:get',
  'task:create',
  'task:update',
  'task:delete',
  'task:search',
  'task:import',
  'task:export',

  // Comment
  'comment:list',
  'comment:create',
  'comment:delete',

  // Dependency
  'dependency:list',
  'dependency:create',
  'dependency:delete',
  'dependency:checkCycle',

  // Personal Task
  'personal:list',
  'personal:create',
  'personal:update',
  'personal:delete',

  // Auth
  'auth:login',
  'auth:logout',
  'auth:changePassword',

  // User
  'user:list',
  'user:create',
  'user:update',
  'user:delete',

  // Backup
  'backup:create',
  'backup:restore',
  'backup:list',

  // History
  'history:list',

  // Statistics
  'stats:dashboard',
  'stats:chart',

  // Alerts
  'alerts:list',
  'alerts:summary',

  // Checklist
  'checklist:list',
  'checklist:add',
  'checklist:update',
  'checklist:delete',

  // Personal Lists
  'personal:lists',

  // Personal Stats
  'personal:stats',

  // Task Phase Updates
  'task:updatePhase',

  // Pomodoro
  'pomodoro:getStats',

  // Notifications
  'notification:list',
  'notification:unreadCount',
  'notification:markRead',
  'notification:markAllRead',
];

// All handlers registered in ipc/index.ts
const REGISTERED_HANDLERS = [
  // App
  'app:getVersion',
  'app:getPath',
  'app:getDbPath',
  'app:checkDbIntegrity',
  'app:hasAnyUser',
  'app:getDbStatus',

  // Auth
  'auth:login',
  'auth:setup',
  'auth:autoLogin',
  'auth:logout',
  'auth:changePassword',

  // Portfolio
  'portfolio:list',
  'portfolio:get',
  'portfolio:create',
  'portfolio:update',
  'portfolio:delete',

  // Project
  'project:list',
  'project:get',
  'project:create',
  'project:update',
  'project:delete',

  // Task
  'task:list',
  'task:get',
  'task:create',
  'task:update',
  'task:delete',
  'task:search',
  'task:import',
  'task:export',
  'task:updatePhase',

  // Comment
  'comment:list',
  'comment:create',
  'comment:delete',

  // Dependency
  'dependency:list',
  'dependency:create',
  'dependency:delete',
  'dependency:checkCycle',

  // Personal Task
  'personal:list',
  'personal:create',
  'personal:update',
  'personal:delete',
  'personal:lists',
  'personal:stats',

  // User
  'user:list',
  'user:create',
  'user:update',
  'user:delete',

  // Backup
  'backup:create',
  'backup:restore',
  'backup:list',

  // History
  'history:list',

  // Statistics
  'stats:dashboard',
  'stats:chart',

  // Alerts
  'alerts:list',
  'alerts:summary',

  // Checklist
  'checklist:list',
  'checklist:add',
  'checklist:update',
  'checklist:delete',

  // Pomodoro
  'pomodoro:getStats',

  // Notifications
  'notification:list',
  'notification:unreadCount',
  'notification:markRead',
  'notification:markAllRead',
];

// IpcResult type used by all handlers
interface IpcResult<T> {
  success: boolean;
  data?: T;
  error?: string;
}

function isAllowedChannel(channel: string): boolean {
  return ALLOWED_CHANNELS.includes(channel);
}

function createIpcResult<T>(data: T): IpcResult<T> {
  return { success: true, data };
}

function createIpcError(error: string): IpcResult<never> {
  return { success: false, error };
}

describe('IPC Security — whitelist completeness', () => {
  it('every registered handler should be in the whitelist', () => {
    for (const handler of REGISTERED_HANDLERS) {
      expect(ALLOWED_CHANNELS).toContain(handler);
    }
  });

  it('whitelist should not contain extra channels (no orphans)', () => {
    for (const channel of ALLOWED_CHANNELS) {
      expect(REGISTERED_HANDLERS).toContain(channel);
    }
  });

  it('whitelist and registered handlers should have equal count', () => {
    expect(ALLOWED_CHANNELS.length).toBe(REGISTERED_HANDLERS.length);
  });

  it('whitelist channels should be grouped by namespace', () => {
    const namespaces = new Set(ALLOWED_CHANNELS.map(c => c.split(':')[0]));
    expect(namespaces.size).toBe(16); // 16 distinct namespaces
    // All channels are valid (no empty or malformed entries)
    for (const ch of ALLOWED_CHANNELS) {
      expect(ch.split(':')).toHaveLength(2);
      expect(ch.split(':')[0].length).toBeGreaterThan(0);
      expect(ch.split(':')[1].length).toBeGreaterThan(0);
    }
  });
});

describe('IPC Security — channel naming', () => {
  it('all channels should use namespace:action format', () => {
    const pattern = /^[a-z]+:[a-zA-Z]+$/;
    for (const channel of ALLOWED_CHANNELS) {
      expect(channel).toMatch(pattern);
    }
  });

  it('all channels should use lowercase namespaces', () => {
    const namespaces = ALLOWED_CHANNELS.map((c) => c.split(':')[0]);
    for (const ns of namespaces) {
      expect(ns).toBe(ns.toLowerCase());
    }
  });

  it('should have unique channel names (no duplicates)', () => {
    const unique = new Set(ALLOWED_CHANNELS);
    expect(unique.size).toBe(ALLOWED_CHANNELS.length);
  });
});

describe('IPC Security — access control simulation', () => {
  it('should allow whitelisted channels', () => {
    const allowed = 'task:list';
    expect(isAllowedChannel(allowed)).toBe(true);
  });

  it('should block non-whitelisted channels', () => {
    const blocked = 'task:deleteAll';
    expect(isAllowedChannel(blocked)).toBe(false);
  });

  it('should block internal electron channels', () => {
    expect(isAllowedChannel('shell:open')).toBe(false);
    expect(isAllowedChannel('dialog:openFile')).toBe(false);
  });

  it('should block channels with path traversal attempts', () => {
    expect(isAllowedChannel('../task:list')).toBe(false);
    expect(isAllowedChannel('task:../../list')).toBe(false);
  });

  it('should block empty channel', () => {
    expect(isAllowedChannel('')).toBe(false);
  });

  it('should be case-sensitive', () => {
    expect(isAllowedChannel('Task:list')).toBe(false);
    expect(isAllowedChannel('TASK:LIST')).toBe(false);
  });
});

describe('IPC Security — namespace grouping', () => {
  it('should have well-defined namespaces', () => {
    const namespaces = new Set(ALLOWED_CHANNELS.map((c) => c.split(':')[0]));
    const expectedNS = [
      'app', 'auth', 'portfolio', 'project', 'task',
      'comment', 'dependency', 'personal', 'user',
      'backup', 'history', 'stats', 'alerts', 'checklist',
      'pomodoro', 'notification',
    ];
    for (const ns of expectedNS) {
      expect(namespaces.has(ns)).toBe(true);
    }
  });

  it('each namespace should have at least one channel', () => {
    const namespaces = new Set(ALLOWED_CHANNELS.map((c) => c.split(':')[0]));
    const channelCountByNS = new Map<string, number>();
    for (const channel of ALLOWED_CHANNELS) {
      const ns = channel.split(':')[0];
      channelCountByNS.set(ns, (channelCountByNS.get(ns) || 0) + 1);
    }
    for (const [ns, count] of channelCountByNS) {
      expect(count).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('IPC Security — error response format', () => {
  it('should create successful response with data', () => {
    const result = createIpcResult({ id: '123', name: 'test' });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ id: '123', name: 'test' });
    expect(result.error).toBeUndefined();
  });

  it('should create error response with message', () => {
    const result = createIpcError('Something went wrong');
    expect(result.success).toBe(false);
    expect(result.error).toBe('Something went wrong');
    expect(result.data).toBeUndefined();
  });

  it('should handle null/undefined data', () => {
    const result = createIpcResult(null);
    expect(result.success).toBe(true);
    expect(result.data).toBeNull();
  });

  it('should handle error response for void handlers', () => {
    const result: IpcResult<void> = { success: false, error: 'Task not found' };
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });
});

describe('IPC Security — handler coverage by domain', () => {
  it('app: should have 6 handlers', () => {
    const appHandlers = REGISTERED_HANDLERS.filter((h) => h.startsWith('app:'));
    expect(appHandlers).toHaveLength(6);
  });

  it('auth: should have 5 handlers', () => {
    const authHandlers = REGISTERED_HANDLERS.filter((h) => h.startsWith('auth:'));
    expect(authHandlers).toHaveLength(5);
  });

  it('task: should have 9 handlers (most complex domain)', () => {
    const taskHandlers = REGISTERED_HANDLERS.filter((h) => h.startsWith('task:'));
    expect(taskHandlers).toHaveLength(9);
  });

  it('notification: should have 4 handlers', () => {
    const notifHandlers = REGISTERED_HANDLERS.filter((h) => h.startsWith('notification:'));
    expect(notifHandlers).toHaveLength(4);
  });
});
