import { contextBridge, ipcRenderer } from 'electron';

/**
 * TaskFlow — Preload Script
 *
 * Exposes a type-safe API to the renderer process via contextBridge.
 * The renderer accesses this API through `window.electronAPI`.
 *
 * Security:
 *   - contextIsolation: true (default)
 *   - nodeIntegration: false (default)
 *   - Only specific channels are exposed via whitelist
 */

// Allowed IPC channels (whitelist for security)
const ALLOWED_CHANNELS = [
  // App
  'app:getVersion',
  'app:getPath',
  'app:getDbPath',
  'app:checkDbIntegrity',
  'app:hasAnyUser',
  'app:getDbStatus',
  'app:selectFile',
  'app:selectAttachmentFile',
  'app:selectImageFile',
  'app:readImageFile',
  'app:downloadTemplate',
  'app:clearAllData',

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
  'task:generateCode',
  'task:getFilterOptions',

  // Comment
  'comment:list',
  'comment:create',
  'comment:delete',

  // Dependency
  'dependency:list',
  'dependency:create',
  'dependency:delete',
  'dependency:checkCycle',
  'dependency:validateTransition',

  // Personal Task
  'personal:list',
  'personal:create',
  'personal:update',
  'personal:delete',
  'personal:batchDelete',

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

  // Recorder
  'recorder:start',
  'recorder:stop',
  'recorder:saveBlob',

  // Personal Lists
  'personal:lists',

  // Personal Stats
  'personal:stats',

  // Personal Create List
  'personal:createList',

  // Task Phase Updates
  'task:updatePhase',

  // Pomodoro
  'pomodoro:getStats',

  // Notifications
  'notification:list',
  'notification:unreadCount',
  'notification:markRead',
  'notification:markAllRead',

  // AI Model
  'ai:listConfigs',
  'ai:getConfig',
  'ai:createConfig',
  'ai:updateConfig',
  'ai:deleteConfig',
  'ai:listModels',
  'ai:updateModel',
  'ai:chat',
  'ai:testConnection',
  'ai:getPreferredConfig',

  // Weekly Report
  'weeklyReport:generate',
  'weeklyReport:export',

  // AI Global Search
  'ai:searchAll',

  // AI Quick Create Task
  'ai:quickCreate',

  // Knowledge Base
  'kb:listPages',
  'kb:getPage',
  'kb:createPage',
  'kb:updatePage',
  'kb:deletePage',
  'kb:reorderPage',
  'kb:searchPages',
  'kb:listBlocks',
  'kb:saveBlocks',
  'kb:reorderBlocks',
  'kb:createDatabase',
  'kb:getDatabase',
  'kb:updateDatabase',
  'kb:deleteDatabase',
  'kb:listRecords',
  'kb:createRecord',
  'kb:updateRecord',
  'kb:deleteRecord',
  'kb:reorderRecords',
  'kb:exportPage',
  'kb:importFile',
  'kb:listTags',
  'kb:createTag',
  'kb:deleteTag',
  'kb:getPageTags',
  'kb:setPageTags',

  // AI Knowledge Base
  'ai:kbWrite',
  'ai:kbAnalyze',
  'ai:kbDeepSearch',
  'ai:kbAnalyzeFile',

  // Meeting Minutes
  'meeting:list',
  'meeting:get',
  'meeting:create',
  'meeting:update',
  'meeting:delete',
  'meeting:aiSummarize',
  'meeting:exportWord',
  'meeting:startRecording',
  'meeting:stopRecording',
  'meeting:funasrTranscribe',
  'progress:list',
  'progress:save',

  // Skill System
  'skill:list',
  'skill:get',
  'skill:getByName',
  'skill:create',
  'skill:update',
  'skill:delete',
  'skill:toggle',
  'skill:upload',
  'skill:export',
  'skill:execute',
] as const;

const allowedChannelSet = new Set<string>(ALLOWED_CHANNELS);

function isAllowedChannel(channel: string): boolean {
  return allowedChannelSet.has(channel);
}

contextBridge.exposeInMainWorld('electronAPI', {
  /**
   * Invoke an IPC handler on the main process.
   * Returns a Promise with the result.
   */
  invoke: (channel: string, ...args: unknown[]) => {
    if (!isAllowedChannel(channel)) {
      return Promise.reject(new Error(`IPC channel not allowed: ${channel}`));
    }
    return ipcRenderer.invoke(channel, ...args);
  },

  /**
   * Send a one-way message to the main process (no response).
   */
  send: (channel: string, ...args: unknown[]) => {
    if (!isAllowedChannel(channel)) {
      console.error(`IPC channel not allowed: ${channel}`);
      return;
    }
    ipcRenderer.send(channel, ...args);
  },

  /**
   * Listen for messages from the main process.
   * Returns an unsubscribe function.
   * @throws If channel is not in the whitelist.
   */
  on: (channel: string, callback: (...args: unknown[]) => void) => {
    if (!isAllowedChannel(channel)) {
      console.error(`[Preload] Blocked on() for unauthorized channel: ${channel}`);
      return () => {};
    }
    const subscription = (_event: Electron.IpcRendererEvent, ...args: unknown[]) =>
      callback(...args);
    ipcRenderer.on(channel, subscription);
    return () => {
      ipcRenderer.removeListener(channel, subscription);
    };
  },

  /**
   * Listen for a single message, then auto-remove.
   * @throws If channel is not in the whitelist.
   */
  once: (channel: string, callback: (...args: unknown[]) => void) => {
    if (!isAllowedChannel(channel)) {
      console.error(`[Preload] Blocked once() for unauthorized channel: ${channel}`);
      return;
    }
    ipcRenderer.once(channel, (_event, ...args) => callback(...args));
  },

  /**
   * Remove all listeners for a channel.
   * Only works for whitelisted channels.
   */
  removeAllListeners: (channel: string) => {
    if (!isAllowedChannel(channel)) {
      console.error(`[Preload] Blocked removeAllListeners() for unauthorized channel: ${channel}`);
      return;
    }
    ipcRenderer.removeAllListeners(channel);
  },

  // Platform info
  platform: process.platform,
});
