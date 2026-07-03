/**
 * TaskFlow — AI Model Integration Service
 *
 * Handles AI model configuration, API calls to providers,
 * and model switching/preference management.
 *
 * Supported providers:
 *  - OpenAI (GPT-4o, GPT-4o-mini, GPT-3.5-turbo)
 *  - Anthropic (Claude 3.5 Sonnet, Claude 3 Haiku)
 *  - DeepSeek (DeepSeek V3, DeepSeek R1)
 *  - Custom OpenAI-compatible API
 */

import { safeStorage } from 'electron';
import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';
import type { AiConfig, AiModel } from '../../shared/ipc/types';

// ============================================================
// API Key encryption helpers (Electron safeStorage)
// ============================================================

/**
 * Encrypt an API key using Electron's safeStorage (DPAPI on Windows).
 * Falls back to plain text if safeStorage is not available.
 */
function encryptApiKey(plainKey: string): string {
  if (!plainKey) return '';
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return safeStorage.encryptString(plainKey).toString('base64');
    }
  } catch (e) {
    console.warn('[AI] safeStorage encryption unavailable, storing in plain text:', e);
  }
  return plainKey;
}

/**
 * Decrypt an API key previously encrypted with encryptApiKey().
 * Handles legacy plain-text keys gracefully (returns as-is).
 */
function decryptApiKey(encryptedBase64: string): string {
  if (!encryptedBase64) return '';
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      const buffer = Buffer.from(encryptedBase64, 'base64');
      return safeStorage.decryptString(buffer);
    }
  } catch (e) {
    console.warn('[AI] safeStorage decryption failed, returning raw value:', e);
  }
  return encryptedBase64;
}

// ============================================================
// Built-in model catalog
// ============================================================

export const BUILT_IN_MODELS: Array<Omit<AiModel, 'id'>> = [
  { provider: 'openai', model: 'gpt-4o', displayName: 'GPT-4o', isEnabled: true },
  { provider: 'openai', model: 'gpt-4o-mini', displayName: 'GPT-4o-mini', isEnabled: true },
  { provider: 'openai', model: 'gpt-3.5-turbo', displayName: 'GPT-3.5 Turbo', isEnabled: true },
  { provider: 'anthropic', model: 'claude-3-5-sonnet-20241022', displayName: 'Claude 3.5 Sonnet', isEnabled: true },
  { provider: 'anthropic', model: 'claude-3-haiku-20240307', displayName: 'Claude 3 Haiku', isEnabled: true },
  { provider: 'deepseek', model: 'deepseek-chat', displayName: 'DeepSeek V3', isEnabled: true },
  { provider: 'deepseek', model: 'deepseek-reasoner', displayName: 'DeepSeek R1', isEnabled: true },
  { provider: 'deepseek', model: 'deepseek-v4-flash', displayName: 'DeepSeek V4 Flash', isEnabled: true },
  { provider: 'mimo', model: 'MiMo-7B-RL', displayName: 'MiMo-7B-RL', isEnabled: true },
  { provider: 'mimo', model: 'MiMo-7B-SFT', displayName: 'MiMo-7B-SFT', isEnabled: true },
  { provider: 'mimo', model: 'MiMo-14B-RL', displayName: 'MiMo-14B-RL', isEnabled: true },
  { provider: 'mimo', model: 'MiMo-14B-SFT', displayName: 'MiMo-14B-SFT', isEnabled: true },
  { provider: 'mimo', model: 'MiMo-32B-RL', displayName: 'MiMo-32B-RL', isEnabled: true },
  { provider: 'mimo', model: 'MiMo-v2.5', displayName: 'MiMo-v2.5', isEnabled: true },
  { provider: 'mimo', model: 'MiMo-v2.5-pro', displayName: 'MiMo-v2.5-Pro', isEnabled: true },
  { provider: 'custom', model: 'custom-model', displayName: '自定义模型', isEnabled: true },
];

export const PROVIDER_INFO: Record<string, { label: string; defaultUrl: string }> = {
  openai: { label: 'OpenAI', defaultUrl: 'https://api.openai.com/v1' },
  anthropic: { label: 'Anthropic', defaultUrl: 'https://api.anthropic.com/v1' },
  deepseek: { label: 'DeepSeek', defaultUrl: 'https://api.deepseek.com' },
  mimo: { label: '小米 MiMo', defaultUrl: 'https://api.xiaomi.com/v1' },
  custom: { label: '自定义', defaultUrl: '' },
};

// ============================================================
// Seed default models on first load
// ============================================================

export async function seedDefaultModels(): Promise<void> {
  const db = getDb();
  const existing = await db.prepare('SELECT COUNT(*) as cnt FROM ai_models').all();
  const firstRow = existing?.[0];
  if (firstRow && firstRow.cnt > 0) return;

  const now = new Date().toISOString();
  for (const model of BUILT_IN_MODELS) {
    await db.prepare(
      'INSERT OR IGNORE INTO ai_models (id, provider, model, display_name, is_enabled) VALUES (?, ?, ?, ?, ?)'
    ).run(uuidv4(), model.provider, model.model, model.displayName, model.isEnabled ? 1 : 0);
  }
  db.save();
  console.log('[AI] Seeded default AI models');
}

// ============================================================
// Configuration CRUD
// ============================================================

export async function listConfigs(): Promise<AiConfig[]> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM ai_configs ORDER BY created_at DESC').all();
  return rows.map((r: any) => normalizeAiConfig(r));
}

export async function getConfig(id: string): Promise<AiConfig | null> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM ai_configs WHERE id = ?').all(id);
  const r = rows[0] as any;
  return r ? normalizeAiConfig(r) : null;
}

export async function createConfig(data: {
  provider: string;
  apiKey: string;
  apiUrl?: string;
  model: string;
  isPreferred?: boolean;
}): Promise<AiConfig> {
  const db = getDb();
  const id = uuidv4();
  const now = new Date().toISOString();

  // If setting as preferred, clear others
  if (data.isPreferred) {
    await db.prepare('UPDATE ai_configs SET is_preferred = 0').run();
  }

  const defaultUrl = PROVIDER_INFO[data.provider]?.defaultUrl || '';
  // Encrypt API key before storing
  const encryptedKey = encryptApiKey(data.apiKey);
  await db.prepare(
    'INSERT INTO ai_configs (id, provider, api_key, api_url, model, is_preferred, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, data.provider, encryptedKey, data.apiUrl || defaultUrl, data.model, data.isPreferred ? 1 : 0, now, now);
  db.save();

  return getConfig(id) as Promise<AiConfig>;
}

export async function updateConfig(id: string, data: Partial<{
  provider: string;
  apiKey: string;
  apiUrl: string;
  model: string;
  isPreferred: boolean;
}>): Promise<AiConfig | null> {
  const db = getDb();
  const now = new Date().toISOString();

  if (data.isPreferred) {
    await db.prepare('UPDATE ai_configs SET is_preferred = 0').run();
  }

  const sets: string[] = [];
  const params: any[] = [];

  if (data.provider !== undefined) { sets.push('provider = ?'); params.push(data.provider); }
  if (data.apiKey !== undefined) { sets.push('api_key = ?'); params.push(encryptApiKey(data.apiKey)); }
  if (data.apiUrl !== undefined) { sets.push('api_url = ?'); params.push(data.apiUrl); }
  if (data.model !== undefined) { sets.push('model = ?'); params.push(data.model); }
  if (data.isPreferred !== undefined) { sets.push('is_preferred = ?'); params.push(data.isPreferred ? 1 : 0); }
  if (sets.length === 0) return getConfig(id);

  sets.push('updated_at = ?');
  params.push(now);
  params.push(id);

  await db.prepare(`UPDATE ai_configs SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  db.save();
  return getConfig(id);
}

export async function deleteConfig(id: string): Promise<void> {
  const db = getDb();
  await db.prepare('DELETE FROM ai_configs WHERE id = ?').run(id);
  db.save();
}

// ============================================================
// Model catalog
// ============================================================

export async function listModels(): Promise<AiModel[]> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM ai_models ORDER BY provider, display_name').all();
  return rows.map((r: any) => normalizeAiModel(r));
}

export async function updateModel(id: string, data: Partial<{ isEnabled: boolean; model: string; displayName: string }>): Promise<void> {
  const db = getDb();
  const sets: string[] = [];
  const params: any[] = [];
  if (data.isEnabled !== undefined) { sets.push('is_enabled = ?'); params.push(data.isEnabled ? 1 : 0); }
  if (data.model !== undefined) { sets.push('model = ?'); params.push(data.model); }
  if (data.displayName !== undefined) { sets.push('display_name = ?'); params.push(data.displayName); }
  if (sets.length === 0) return;
  params.push(id);
  await db.prepare(`UPDATE ai_models SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  db.save();
}

// ============================================================
// Get preferred config
// ============================================================

export async function getPreferredConfig(): Promise<AiConfig | null> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM ai_configs WHERE is_preferred = 1 LIMIT 1').all();
  if (rows.length === 0) {
    // Fallback to latest config
    const allRows = await db.prepare('SELECT * FROM ai_configs ORDER BY created_at DESC LIMIT 1').all();
    if (allRows.length === 0) return null;
    return normalizeAiConfig(allRows[0]);
  }
  return normalizeAiConfig(rows[0]);
}

// ============================================================
// AI Chat completion (calls provider API)
// ============================================================

export const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';
export const ANTHROPIC_MESSAGES_URL = 'https://api.anthropic.com/v1/messages';
export const DEEPSEEK_CHAT_URL = 'https://api.deepseek.com/chat/completions';

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function aiChat(
  messages: ChatMessage[],
  configId?: string
): Promise<string> {
  // Get config
  let config: AiConfig | null = null;
  if (configId) {
    config = await getConfig(configId);
  } else {
    config = await getPreferredConfig();
  }
  if (!config) throw new Error('请先在系统设置中配置 AI 模型');

  const provider = config.provider;
  const apiUrl = config.apiUrl || PROVIDER_INFO[provider]?.defaultUrl || '';

  console.log(`[AI] Calling ${provider} model "${config.model}" with ${messages.length} messages`);

  const timer = setTimeout(() => {
    console.warn('[AI] Request is taking longer than 30s...');
  }, 30000);

  try {
    let result: string;

    switch (provider) {
      case 'openai': {
        const url = apiUrl ? `${apiUrl.replace(/\/+$/, '')}/chat/completions` : OPENAI_CHAT_URL;
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            messages,
            max_tokens: 4096,
            temperature: 0.7,
          }),
        });
        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          throw new Error(`API ${response.status}: ${errBody.substring(0, 200)}`);
        }
        const data = await response.json();
        result = data.choices?.[0]?.message?.content || '⚠️ 未获取到回复内容';
        break;
      }

      case 'anthropic': {
        const url = apiUrl ? `${apiUrl.replace(/\/+$/, '')}/messages` : ANTHROPIC_MESSAGES_URL;
        const systemMsg = messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
        const userMessages = messages.filter(m => m.role !== 'system');

        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': config.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: config.model,
            system: systemMsg || undefined,
            messages: userMessages.map(m => ({ role: m.role, content: m.content })),
            max_tokens: 4096,
            temperature: 0.7,
          }),
        });
        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          throw new Error(`API ${response.status}: ${errBody.substring(0, 200)}`);
        }
        const data = await response.json();
        result = data.content?.[0]?.text || '⚠️ 未获取到回复内容';
        break;
      }

      case 'deepseek': {
        const url = apiUrl ? `${apiUrl.replace(/\/+$/, '')}/chat/completions` : DEEPSEEK_CHAT_URL;
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            messages,
            max_tokens: 4096,
            temperature: 0.7,
          }),
        });
        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          throw new Error(`API ${response.status}: ${errBody.substring(0, 200)}`);
        }
        const data = await response.json();
        result = data.choices?.[0]?.message?.content || '⚠️ 未获取到回复内容';
        break;
      }

      default: {
        // OpenAI-compatible custom API
        const url = apiUrl ? `${apiUrl.replace(/\/+$/, '')}/chat/completions` : '';
        if (!url) throw new Error(`不支持的提供商: ${provider}，请填写 API 地址`);
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            messages,
            max_tokens: 4096,
            temperature: 0.7,
          }),
        });
        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          throw new Error(`API ${response.status}: ${errBody.substring(0, 200)}`);
        }
        const data = await response.json();
        result = data.choices?.[0]?.message?.content || '⚠️ 未获取到回复内容';
        break;
      }
    }

    return result;
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================
// Test connection
// ============================================================

export async function testConnection(configId: string): Promise<{ success: boolean; message: string }> {
  try {
    const result = await aiChat([
      { role: 'user', content: '回复"连接成功！"（仅回复这4个字，不要添加其他内容）' },
    ], configId);
    const isSuccess = result.includes('连接成功');
    return {
      success: isSuccess,
      message: isSuccess ? '✅ 连接成功！' : `⚠️ 响应异常: ${result.substring(0, 100)}`,
    };
  } catch (error: any) {
    return {
      success: false,
      message: `❌ 连接失败: ${error.message || String(error)}`,
    };
  }
}

// ============================================================
// Normalizers (snake_case from DB → camelCase for frontend)
// ============================================================

export function normalizeAiConfig(row: any): AiConfig {
  return {
    id: row.id,
    provider: row.provider,
    apiKey: decryptApiKey(row.apiKey ?? ''),
    apiUrl: row.apiUrl || null,
    model: row.model,
    isPreferred: !!row.isPreferred,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function normalizeAiModel(row: any): AiModel {
  return {
    id: row.id,
    provider: row.provider,
    model: row.model,
    displayName: row.displayName,
    isEnabled: !!row.isEnabled,
  };
}

// ============================================================
// AI Global Search — search all tasks + personal tasks, answer with AI
// ============================================================

/**
 * Extract meaningful keywords from a natural language query.
 * Strips question words and common stop words, returns unique Chinese/English tokens.
 */
function extractKeywords(query: string): string[] {
  // Remove question words and common stop words
  const cleaned = query
    .replace(/[？?！!，,。.、；;：:""''（）()【】\[\]{}《》<>「」]/g, ' ')
    .replace(/\b(有哪些|什么是|怎么样|如何|怎样|什么|怎么|为什么|能否|是否|有没有|多少|几个|哪些|哪个|谁|何时|何地)\b/g, ' ')
    .replace(/\b(the|a|an|is|are|was|were|what|how|why|when|where|which|who|can|do|does|did|have|has|had|will|would|shall|should|may|might|must|not|no|yes|please|tell|show|list|find|get|give|me|all|any|some|each|every|my|your|his|her|its|our|their|this|that|these|those|of|in|on|at|to|for|with|by|from|about|into|through|during|before|after|above|below|between|out|off|over|under|again|further|then|once|here|there|and|but|or|nor|yet|so|if|than|too|very|just|because|as|until|while)\b/gi, ' ')
    .trim();

  // Split into tokens (Chinese characters are kept as individual tokens if no space)
  const tokens: string[] = [];
  const parts = cleaned.split(/\s+/);
  for (const part of parts) {
    if (!part) continue;
    if (part.length > 1) tokens.push(part);
    // Also extract individual Chinese characters (length 2+ for better matching)
    const chineseChars = part.match(/[一-鿿]{2,}/g);
    if (chineseChars) {
      for (const cc of chineseChars) {
        if (!tokens.includes(cc)) tokens.push(cc);
      }
    }
  }

  // De-duplicate
  return [...new Set(tokens)].filter(t => t.length >= 2);
}

export async function aiSearchAndAnswer(
  query: string,
  configId?: string
): Promise<string> {
  const db = getDb();

  const statusLabels: Record<string, string> = {
    NOT_STARTED: '待启动', DEVELOPING: '开发中', TESTING: '测试中',
    ACCEPTED: '已验收', DEPLOYED: '已上线', DEFERRED: '已延期',
    COMPLETED: '已完成', IN_PROGRESS: '进行中',
  };

  // ── Phase 1: Direct query match ──
  const queryLike = `%${query}%`;
  let taskResults: any[] = await db.prepare(
    `SELECT t.demand_code as demandCode, t.description, t.status, t.module,
            t.demand_type as demandType, t.developer,
            t.planned_start_date as plannedStartDate,
            t.actual_hours as actualHours, t.notes, p.name as projectName
     FROM tasks t LEFT JOIN projects p ON t.project_id = p.id
     WHERE t.demand_code LIKE ? OR t.description LIKE ? OR t.module LIKE ?
        OR t.notes LIKE ? OR t.developer LIKE ? OR p.name LIKE ?
     LIMIT 30`
  ).all(queryLike, queryLike, queryLike, queryLike, queryLike, queryLike);

  let personalResults: any[] = await db.prepare(
    `SELECT title, description, list_name as listName, priority,
            due_date as dueDate, notes, is_completed as isCompleted, created_by as createdBy
     FROM personal_tasks
     WHERE title LIKE ? OR description LIKE ? OR notes LIKE ?
     LIMIT 20`
  ).all(queryLike, queryLike, queryLike);

  // ── Phase 2: Keyword extraction search (if Phase 1 gave < 3 results) ──
  if (taskResults.length + personalResults.length < 3) {
    const keywords = extractKeywords(query);

    // Search all keywords in one pass using OR of LIKEs
    if (keywords.length > 0) {
      const whereClauses: string[] = [];
      const params: string[] = [];
      for (const kw of keywords) {
        const kwLike = `%${kw}%`;
        whereClauses.push(`(t.demand_code LIKE ? OR t.description LIKE ? OR t.module LIKE ? OR t.notes LIKE ? OR t.developer LIKE ? OR p.name LIKE ?)`);
        params.push(kwLike, kwLike, kwLike, kwLike, kwLike, kwLike);
      }

      if (whereClauses.length > 0) {
        const kwTaskResults: any[] = await db.prepare(
          `SELECT t.demand_code as demandCode, t.description, t.status, t.module,
                  t.demand_type as demandType, t.developer,
                  t.planned_start_date as plannedStartDate,
                  t.actual_hours as actualHours, t.notes, p.name as projectName
           FROM tasks t LEFT JOIN projects p ON t.project_id = p.id
           WHERE ${whereClauses.join(' OR ')}
           LIMIT 40`
        ).all(...params);

        // Deduplicate
        const seenCodes = new Set((taskResults as any[]).map((r: any) => r.demandCode || r.demand_code));
        for (const r of kwTaskResults) {
          const code = r.demandCode || r.demand_code;
          if (!seenCodes.has(code)) {
            (taskResults as any[]).push(r);
            seenCodes.add(code);
          }
        }

        // Also search personal tasks with keywords
        const personalWhere: string[] = [];
        const personalParams: string[] = [];
        for (const kw of keywords) {
          const kwLike = `%${kw}%`;
          personalWhere.push(`(title LIKE ? OR description LIKE ? OR notes LIKE ?)`);
          personalParams.push(kwLike, kwLike, kwLike);
        }

        if (personalWhere.length > 0) {
          const kwPersonalResults: any[] = await db.prepare(
            `SELECT title, description, list_name as listName, priority,
                    due_date as dueDate, notes, is_completed as isCompleted, created_by as createdBy
             FROM personal_tasks
             WHERE ${personalWhere.join(' OR ')}
             LIMIT 30`
          ).all(...personalParams);

          const seenTitles = new Set((personalResults as any[]).map((r: any) => r.title));
          for (const r of kwPersonalResults) {
            if (!seenTitles.has(r.title)) {
              (personalResults as any[]).push(r);
              seenTitles.add(r.title);
            }
          }
        }
      }
    }
  }

  // ── Phase 3: If STILL no results, provide all tasks summary ──
  let allTasksFallback = false;
  let summary: any = null;
  let personalSummary: any = null;
  let allTasks: any[] = [];
  let allPersonal: any[] = [];

  if (taskResults.length === 0 && personalResults.length === 0) {
    // Get a summary of all tasks in the system
    summary = await db.prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'DEVELOPING' THEN 1 ELSE 0 END) as developing,
              SUM(CASE WHEN status = 'TESTING' THEN 1 ELSE 0 END) as testing,
              SUM(CASE WHEN status = 'DEPLOYED' OR status = 'COMPLETED' THEN 1 ELSE 0 END) as done,
              SUM(CASE WHEN status = 'DEFERRED' THEN 1 ELSE 0 END) as deferred
       FROM tasks`
    ).get();

    personalSummary = await db.prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN is_completed = 1 THEN 1 ELSE 0 END) as done
       FROM personal_tasks`
    ).get();

    allTasksFallback = true;

    // Get all available data for AI context
    allTasks = await db.prepare(
      `SELECT t.demand_code as demandCode, t.description, t.status, t.module,
              t.demand_type as demandType, t.developer,
              t.planned_start_date as plannedStartDate,
              t.actual_hours as actualHours, p.name as projectName
       FROM tasks t LEFT JOIN projects p ON t.project_id = p.id
       ORDER BY t.created_at DESC
       LIMIT 50`
    ).all();

    allPersonal = await db.prepare(
      `SELECT title, description, list_name as listName, priority,
              due_date as dueDate, is_completed as isCompleted
       FROM personal_tasks
       ORDER BY created_at DESC
       LIMIT 30`
    ).all();
  }

  // ── Build context ──
  let contextParts: string[] = [];

  if (allTasksFallback) {
    // Fallback: show all tasks overview
    if (allTasks.length > 0) {
      contextParts.push(`【全部项目任务 (共 ${summary?.total || allTasks.length} 条)】`);
      contextParts.push(`状态分布: 开发中 ${summary?.developing || 0} | 测试中 ${summary?.testing || 0} | 已完成 ${summary?.done || 0} | 已延期 ${summary?.deferred || 0}`);
      allTasks.forEach((r: any) => {
        contextParts.push(`- ${r.demandCode || r.demand_code || '-'} | 项目: ${r.projectName || r.project_name || '-'} | ${(r.description || '').substring(0, 100)} | 状态: ${statusLabels[r.status] || r.status} | 模块: ${r.module || '-'} | 负责人: ${r.developer || '-'}`);
      });
    }
    if (allPersonal.length > 0) {
      contextParts.push('');
      contextParts.push(`【全部个人任务 (共 ${personalSummary?.total || allPersonal.length} 条)】`);
      allPersonal.forEach((r: any) => {
        contextParts.push(`- ${r.title} | 清单: ${r.listName || r.list_name || '-'} | 优先级: ${r.priority || '-'} | 截止: ${r.dueDate || r.due_date || '-'} | ${r.isCompleted || r.is_completed ? '✅ 已完成' : '⏳ 未完成'}`);
      });
    }
  } else {
    // Regular: show matched results
    if (taskResults.length > 0) {
      contextParts.push(`【项目任务 (${taskResults.length} 条)】`);
      taskResults.forEach((r: any) => {
        contextParts.push(`- ${r.demandCode || r.demand_code || '-'} | 项目: ${r.projectName || r.project_name || '-'} | 描述: ${(r.description || '').substring(0, 100)} | 模块: ${r.module || '-'} | 类型: ${r.demandType || r.demand_type || '-'} | 状态: ${statusLabels[r.status] || r.status} | 负责人: ${r.developer || '-'} | 计划: ${r.plannedStartDate || r.planned_start_date || '-'} | 工时: ${r.actualHours || r.actual_hours || 0}h | 备注: ${(r.notes || '').substring(0, 100)}`);
      });
      contextParts.push('');
    }

    if (personalResults.length > 0) {
      contextParts.push(`【个人任务 (${personalResults.length} 条)】`);
      personalResults.forEach((r: any) => {
        contextParts.push(`- ${r.title} | 清单: ${r.listName || r.list_name || '-'} | 优先级: ${r.priority || '-'} | 截止: ${r.dueDate || r.due_date || '-'} | 状态: ${r.isCompleted || r.is_completed ? '✅ 已完成' : '⏳ 未完成'} | 创建人: ${r.createdBy || r.created_by || '-'} | 备注: ${(r.notes || '').substring(0, 100)}`);
      });
      contextParts.push('');
    }
  }

  if (contextParts.length === 0) {
    return `关于"${query}"，在当前系统的任务中心和个人任务中均未找到相关数据。您可以尝试：\n1. 使用更精确的关键词\n2. 检查是否已导入任务数据\n3. 在任务中心搜索其他内容`;
  }

  const queryNote = allTasksFallback
    ? `注意：用户的问题 "${query}" 没有精确匹配到任务数据，以下为系统中的全部任务概览，请根据这些数据回答用户的问题。\n\n`
    : '';

  const contextStr = queryNote + contextParts.join('\n');

  const aiPrompt = allTasksFallback
    ? `你是 TaskFlow-AI 智能助手。用户的查询没有直接匹配到关键词，但以下是系统中的所有任务数据。

请根据这些数据回答用户的问题。如果数据不足以回答问题，请如实告知并给出系统当前的数据概览。

引用具体任务时，带上需求编码或任务名称。
请使用中文回复，简洁明了。`
    : `你是 TaskFlow-AI 智能助手。您可以根据搜索到的任务数据回答用户的问题。
请使用中文回复，简洁明了。
引用具体任务时，带上需求编码或任务名称。
如果数据不足，如实告知。`;

  const messages = [
    { role: 'system' as const, content: aiPrompt },
    { role: 'user' as const, content: `用户问题：${query}

以下是在任务系统中搜索到的相关数据：

${contextStr}

请根据以上数据回答用户的问题。如果数据和问题不相关，也请说明。` },
  ];

  try {
    return await aiChat(messages, configId);
  } catch (e: any) {
    // Fallback: return raw data summary
    let fallback = `关于"${query}"的搜索结果：\n\n`;
    if (taskResults.length > 0) {
      fallback += `项目任务 (${taskResults.length} 条)：\n`;
      taskResults.forEach((r: any) => {
        fallback += `  - ${r.demandCode || r.demand_code || '-'} [${statusLabels[r.status] || r.status}] ${(r.description || '').substring(0, 60)}\n`;
      });
    }
    if (personalResults.length > 0) {
      fallback += `\n个人任务 (${personalResults.length} 条)：\n`;
      personalResults.forEach((r: any) => {
        fallback += `  - ${r.title} [${r.isCompleted || r.is_completed ? '✅ 已完成' : '⏳ 未完成'}]\n`;
      });
    }
    if (!taskResults.length && !personalResults.length && summary) {
      fallback += `系统中共有 ${summary?.total || 0} 条项目任务，${personalSummary?.total || 0} 条个人任务。\n`;
    }
    fallback += `\n（AI 不可用，已展示原始搜索结果）`;
    return fallback;
  }
}

/**
 * Seed a default AI configuration for first-time setup.
 * Pre-configures DeepSeek with the key from TASKFLOW_DEEPSEEK_KEY env var,
 * and/or MiMo with the key from TASKFLOW_MIMO_KEY env var.
 * Also fixes configs with empty/invalid keys on every startup.
 *
 * If both keys are present, MiMo is set as the preferred config.
 * ⚠️ Set env vars: TASKFLOW_DEEPSEEK_KEY and/or TASKFLOW_MIMO_KEY
 */
export async function seedDefaultAiConfig(): Promise<void> {
  const db = getDb();
  const deepseekKey = process.env.TASKFLOW_DEEPSEEK_KEY || '';
  const mimoKey = process.env.TASKFLOW_MIMO_KEY || '';

  // Check existing configs
  const existingRows = await db.prepare('SELECT id, api_key, provider FROM ai_configs ORDER BY created_at DESC').all() as any[];
  const existingCount = existingRows.length;

  if (existingCount === 0) {
    // No configs at all — create from env vars
    let hasCreated = false;

    // Create DeepSeek config if key is set
    if (deepseekKey) {
      const id = uuidv4();
      const now = new Date().toISOString();
      // If MiMo key also present, DeepSeek is not preferred
      const isPreferred = mimoKey ? 0 : 1;
      await db.prepare(
        'INSERT INTO ai_configs (id, provider, api_key, api_url, model, is_preferred, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(id, 'deepseek', encryptApiKey(deepseekKey), 'https://api.deepseek.com', 'deepseek-v4-flash', isPreferred, now, now);
      hasCreated = true;
      console.log('[AI] ✅ DeepSeek config created from environment key');
    }

    // Create MiMo config if key is set (always preferred when present)
    if (mimoKey) {
      const id = uuidv4();
      const now = new Date().toISOString();
      await db.prepare(
        'INSERT INTO ai_configs (id, provider, api_key, api_url, model, is_preferred, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
      ).run(id, 'mimo', encryptApiKey(mimoKey), 'https://api.xiaomi.com/v1', 'MiMo-v2.5-pro', now, now);
      hasCreated = true;
      console.log('[AI] ✅ MiMo config created from environment key (default)');
    }

    if (!hasCreated) {
      console.log('[AI] ⏭️ No API key configured (TASKFLOW_DEEPSEEK_KEY / TASKFLOW_MIMO_KEY not set). User should set up AI config in Settings.');
    }
    if (hasCreated) db.save();
    return;
  }

  // ── Existing configs — update keys if env vars are set ──
  let hasUpdate = false;

  // Update DeepSeek configs
  if (deepseekKey) {
    for (const row of existingRows) {
      const existingKey = row.apiKey ?? '';
      const rowId = row.id;
      const provider = row.provider ?? '';
      if (provider === 'deepseek' && existingKey !== deepseekKey) {
        await db.prepare(
          'UPDATE ai_configs SET api_key = ?, model = ?, api_url = ?, updated_at = ? WHERE id = ?'
        ).run(encryptApiKey(deepseekKey), 'deepseek-v4-flash', 'https://api.deepseek.com', new Date().toISOString(), rowId);
        hasUpdate = true;
        console.log(`[AI] 🔄 Updated DeepSeek config ${rowId.substring(0, 8)} with latest API key`);
      }
    }
  }

  // Update MiMo configs
  if (mimoKey) {
    const existingMimo = existingRows.filter((r: any) => r.provider === 'mimo');
    if (existingMimo.length === 0) {
      // No MiMo config exists — create one as preferred
      const id = uuidv4();
      const now = new Date().toISOString();
      // Clear other preferred first
      await db.prepare('UPDATE ai_configs SET is_preferred = 0').run();
      await db.prepare(
        'INSERT INTO ai_configs (id, provider, api_key, api_url, model, is_preferred, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
      ).run(id, 'mimo', encryptApiKey(mimoKey), 'https://api.xiaomi.com/v1', 'MiMo-v2.5-pro', now, now);
      hasUpdate = true;
      console.log('[AI] ✅ MiMo config created (default)');
    } else {
      // Update existing MiMo configs
      for (const row of existingMimo) {
        const existingKey = row.apiKey ?? '';
        const rowId = row.id;
        if (existingKey !== mimoKey) {
          await db.prepare(
            'UPDATE ai_configs SET api_key = ?, model = ?, api_url = ?, updated_at = ? WHERE id = ?'
          ).run(encryptApiKey(mimoKey), 'MiMo-v2.5-pro', 'https://api.xiaomi.com/v1', new Date().toISOString(), rowId);
          hasUpdate = true;
          console.log(`[AI] 🔄 Updated MiMo config ${rowId.substring(0, 8)} with latest API key`);
        }
      }
      // Ensure MiMo is preferred
      await db.prepare('UPDATE ai_configs SET is_preferred = 0').run();
      for (const row of existingMimo) {
        await db.prepare('UPDATE ai_configs SET is_preferred = 1 WHERE id = ?').run(row.id);
        break; // Only first one
      }
    }
  }

  if (hasUpdate) {
    db.save();
    console.log('[AI] ✅ AI config(s) updated');
  } else if (!deepseekKey && !mimoKey) {
    console.log('[AI] ⏭️ No TASKFLOW_DEEPSEEK_KEY or TASKFLOW_MIMO_KEY env vars — preserving existing configs');
  }
}

// ============================================================
// AI Knowledge Base — Writing & Creative
// ============================================================

export interface AiKbWriteParams {
  prompt: string;
  context?: string;
  action: 'write' | 'brainstorm' | 'continue' | 'summarize' | 'translate' | 'grammar' | 'tone';
  tone?: string;
  language?: string;
  configId?: string;
}

export async function aiKbWrite(data: AiKbWriteParams): Promise<string> {
  const { prompt, context, action, tone, language, configId } = data;

  const systemPrompts: Record<string, string> = {
    write: `你是 TaskFlow-AI 知识库 AI 写作助手。请根据用户的提示撰写内容。
使用中文撰写，Markdown 格式。
保持专业、清晰、准确。`,

    brainstorm: `你是 TaskFlow-AI 知识库 AI 头脑风暴助手。请根据用户的话题生成创意想法和思路。
提供 5-10 个创意点，每个点用简短的标题和简要说明组织。
使用中文，Markdown 格式。
格式：
## 头脑风暴：{话题}
1. **创意点一**：说明...
2. **创意点二**：说明...
...`,

    continue: `你是 TaskFlow-AI 知识库 AI 续写助手。请根据用户提供的上下文，自然地续写内容。
保持与上文一致的风格、语气和专业水平。
直接输出续写内容，不要添加开场白或解释。`,

    summarize: `你是 TaskFlow-AI 知识库 AI 概括助手。请将用户提供的内容进行精炼概括。
提取核心要点，保留关键信息。
如果内容较长，用结构化方式呈现（标题 + 要点列表）。
使用中文，Markdown 格式。`,

    translate: `你是 TaskFlow-AI 知识库 AI 翻译助手。请将用户提供的内容翻译为目标语言。
${language ? `目标语言：${language}` : '如果内容是中文则翻译为英文，如果是英文则翻译为中文。'}
保持原文的格式和结构。
直接输出翻译结果，不要添加解释。`,

    grammar: `你是 TaskFlow-AI 知识库 AI 语法修正助手。请修正用户提供内容中的语法、拼写和标点错误。
保持原文的语调和风格，仅修正错误。
直接输出修正后的内容，并在末尾用"---"分隔后列出修改说明。`,

    tone: `你是 TaskFlow-AI 知识库 AI 语气调整助手。请将用户提供的内容调整为${tone || '更专业正式'}的语气。
${tone ? `目标语气：${tone}` : ''}
保持原文的核心信息和结构。
直接输出调整后的内容。`,
  };

  const userMessages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: systemPrompts[action] || systemPrompts.write },
  ];

  if (context && (action === 'continue' || action === 'summarize' || action === 'grammar' || action === 'tone' || action === 'translate')) {
    userMessages.push({ role: 'user', content: `上下文内容：\n\n${context}\n\n${action === 'continue' ? '请续写：' : action === 'summarize' ? '请概括以上内容。' : action === 'grammar' ? '请修正以上内容的语法错误。' : action === 'translate' ? `请将以上内容翻译为${language || '英文'}。` : `请将以上内容调整为${tone || '更专业正式'}的语气。`}` });
  } else {
    userMessages.push({ role: 'user', content: prompt });
  }

  return await aiChat(userMessages, configId);
}

// ============================================================
// AI Knowledge Base — Analyze Selection
// ============================================================

export interface AiKbAnalyzeParams {
  text: string;
  action: 'explain' | 'qa' | 'summarize' | 'translate';
  question?: string;
  language?: string;
  configId?: string;
}

export async function aiKbAnalyze(data: AiKbAnalyzeParams): Promise<string> {
  const { text, action, question, language, configId } = data;

  const systemPrompts: Record<string, string> = {
    explain: `你是 TaskFlow-AI 知识库 AI 解释助手。请用通俗易懂的中文解释用户选中的内容。
如果内容涉及专业术语，请提供术语解释。
用分点或段落形式清晰呈现。
回答要简明扼要，直击要点。`,

    qa: `你是 TaskFlow-AI 知识库 AI 问答助手。请根据用户选中的上下文内容回答用户的问题。
如果上下文不足以回答问题，请如实告知。
用中文回答，清晰准确。`,

    summarize: `你是 TaskFlow-AI 知识库 AI 概括助手。请将用户选中的内容精炼概括为 3-5 个要点。
使用中文，Markdown 格式。`,

    translate: `你是 TaskFlow-AI 知识库 AI 翻译助手。请将用户选中的内容翻译为${language || '英文'}。
直接输出翻译结果，不要添加解释。`,
  };

  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: systemPrompts[action] || systemPrompts.explain },
  ];

  if (action === 'qa' && question) {
    messages.push({ role: 'user', content: `参考以下内容：\n\n${text}\n\n问题：${question}` });
  } else {
    messages.push({ role: 'user', content: `${text}` });
  }

  return await aiChat(messages, configId);
}

// ============================================================
// AI Knowledge Base — Deep Semantic Search
// ============================================================

export async function aiKbDeepSearch(data: { query: string; configId?: string }): Promise<string> {
  const db = getDb();
  const { query, configId } = data;

  // Collect all knowledge base content for semantic context
  const pages = await db.prepare(
    `SELECT id, title, icon FROM kb_pages ORDER BY updated_at DESC LIMIT 50`
  ).all() as any[];

  const blocks = await db.prepare(
    `SELECT b.id, b.type, b.content, b.page_id as pageId, p.title as pageTitle
     FROM kb_blocks b LEFT JOIN kb_pages p ON b.page_id = p.id
     ORDER BY b.updated_at DESC LIMIT 100`
  ).all() as any[];

  // Build context for AI
  let contextParts: string[] = [];

  if (pages.length > 0) {
    contextParts.push(`【知识库页面 (${pages.length} 个)】`);
    for (const p of pages) {
      contextParts.push(`- 页面: ${p.title} (ID: ${p.id})`);
    }
    contextParts.push('');
  }

  if (blocks.length > 0) {
    contextParts.push(`【知识库内容块 (${blocks.length} 个)】`);
    for (const b of blocks) {
      let contentPreview = '';
      try {
        const parsed = typeof b.content === 'string' ? JSON.parse(b.content) : b.content;
        const textContent = parsed?.text || parsed?.code || parsed?.rows?.flat()?.join(' ') || JSON.stringify(parsed).substring(0, 200);
        contentPreview = typeof textContent === 'string' ? textContent.substring(0, 120) : String(textContent).substring(0, 120);
      } catch (e) {
        console.warn('[AI] Failed to parse block content for preview:', e);
        contentPreview = String(b.content || '').substring(0, 120);
      }
      if (contentPreview.trim()) {
        contextParts.push(`- [${b.type}] 页面"${b.pageTitle || '未知'}"：${contentPreview}`);
      }
    }
  }

  if (contextParts.length === 0) {
    return `知识库中暂无内容。请先创建页面和添加内容。`;
  }

  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    {
      role: 'system',
      content: `你是 TaskFlow-AI 知识库 AI 深度搜索助手。你可以访问知识库中的所有页面和内容。
请根据用户的问题，在知识库内容中进行语义搜索和匹配。
即使关键词不完全匹配，也尝试理解用户的意图，找到最相关的内容。

回答格式：
1. 先简要回答用户的问题
2. 列出相关的知识库页面和内容块（带上页面名称），按相关性排序
3. 如果未找到相关内容，建议用户补充哪些信息

使用中文，Markdown 格式。`,
    },
    {
      role: 'user',
      content: `用户问题：${query}\n\n知识库全部内容：\n\n${contextParts.join('\n')}`,
    },
  ];

  return await aiChat(messages, configId);
}

// ============================================================
// AI Knowledge Base — File Analysis
// ============================================================

export async function aiKbAnalyzeFile(data: {
  filePath: string;
  action?: 'summarize' | 'extractTerms' | 'qa';
  question?: string;
  configId?: string;
}): Promise<string> {
  const fs = await import('fs');
  const path = await import('path');
  const { app } = await import('electron');
  const { filePath, action = 'summarize', question, configId } = data;

  // Check file exists
  try {
    await fs.promises.access(filePath);
  } catch {
    throw new Error(`文件不存在: ${filePath}`);
  }

  // Path validation: only allow reading from home directory and userData directory
  const resolvedPath = path.resolve(filePath);
  const homeDir = app.getPath('home');
  const userDataDir = app.getPath('userData');
  const isUnderHome = resolvedPath.startsWith(homeDir + path.sep) || resolvedPath.startsWith(homeDir);
  const isUnderUserData = resolvedPath.startsWith(userDataDir + path.sep) || resolvedPath.startsWith(userDataDir);
  if (!isUnderHome && !isUnderUserData) {
    throw new Error('Access denied: file path outside allowed directories');
  }

  const ext = path.extname(filePath).toLowerCase();
  const fileName = path.basename(filePath);
  let fileContent = '';

  // Read file based on type
  if (['.txt', '.md', '.json', '.csv', '.log', '.xml', '.html', '.htm', '.yml', '.yaml', '.js', '.ts', '.py', '.java', '.c', '.cpp', '.h', '.css', '.sql'].includes(ext)) {
    // Plain text files
    fileContent = await fs.promises.readFile(filePath, 'utf-8');
    // Truncate to prevent token overflow
    if (fileContent.length > 50000) {
      fileContent = fileContent.substring(0, 50000) + '\n\n... (内容已截断，文件过大)';
    }
  } else if (['.xlsx', '.xls'].includes(ext)) {
    // Excel files — use existing xlsx library
    try {
      const XLSX = await import('xlsx');
      const workbook = XLSX.readFile(filePath);
      const sheetNames = workbook.SheetNames;
      const parts: string[] = [];
      for (const sheetName of sheetNames.slice(0, 5)) { // Max 5 sheets
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet);
        parts.push(`【工作表: ${sheetName}】\n${csv.substring(0, 8000)}`);
      }
      fileContent = parts.join('\n\n');
      if (fileContent.length > 50000) {
        fileContent = fileContent.substring(0, 50000) + '\n\n... (内容已截断)';
      }
    } catch (e: any) {
      throw new Error(`Excel 文件读取失败: ${e.message}`);
    }
  } else {
    // Try reading as text for unknown types
    try {
      fileContent = await fs.promises.readFile(filePath, 'utf-8');
      if (fileContent.length > 30000) {
        fileContent = fileContent.substring(0, 30000) + '\n\n... (内容已截断)';
      }
    } catch {
      throw new Error(`不支持的文件类型: ${ext}。支持的文件：文本文件(.txt/.md/.csv/.json)、Excel(.xlsx/.xls)、代码文件`);
    }
  }

  if (!fileContent.trim()) {
    throw new Error('文件内容为空');
  }

  // Build prompt based on action
  const actionPrompts: Record<string, string> = {
    summarize: `你是 TaskFlow-AI 知识库 AI 文件分析助手。请对以下文件内容进行全面总结：
1. 文件概览（类型、主题）
2. 核心要点（3-5 个）
3. 关键数据或发现
4. 建议关注的重点

文件名：${fileName}
请使用中文，Markdown 格式。`,

    extractTerms: `你是 TaskFlow-AI 知识库 AI 术语提取助手。请从以下文件内容中提取关键术语和概念：
1. 列出所有专业术语及其简要解释
2. 按类别分组（如：业务术语、技术术语、流程术语等）
3. 标注出现频率较高的核心术语

文件名：${fileName}
请使用中文，Markdown 格式。`,

    qa: `你是 TaskFlow-AI 知识库 AI 文件分析助手。请根据文件内容回答用户的问题。
如果文件内容不足以回答问题，请如实告知。

文件名：${fileName}
请使用中文，清晰准确地回答。`,
  };

  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: actionPrompts[action] || actionPrompts.summarize },
    { role: 'user', content: action === 'qa' && question
      ? `文件内容：\n\n${fileContent}\n\n问题：${question}`
      : `文件内容：\n\n${fileContent}`
    },
  ];

  return await aiChat(messages, configId);
}

export const PROVIDER_OPTIONS = PROVIDER_INFO;

// ============================================================
// AI Quick Create Task — parse natural language and create tasks
// ============================================================

export async function quickCreateTask(data: {
  text: string;
  type?: string;
  projectId?: string;
  operator: string;
  attachmentPath?: string;
  attachmentName?: string;
}): Promise<{ success: boolean; task?: any; message: string; taskType: string }> {
  const text = data.text.trim();
  if (!text && !data.attachmentPath) return { success: false, message: '请输入任务描述或上传附件', taskType: 'personal' };

  // Build context with attachment info if present
  let contextText = text;
  if (data.attachmentPath && data.attachmentName) {
    if (contextText) {
      contextText += `\n\n[附件: ${data.attachmentName} (${data.attachmentPath})]`;
    } else {
      contextText = `创建任务并关联附件: ${data.attachmentName} (路径: ${data.attachmentPath})`;
    }
  }

  const config = await getPreferredConfig();
  if (!config) return { success: false, message: '请先在系统设置中配置 AI 模型', taskType: 'personal' };

  // Determine task type
  let taskType = data.type || 'personal';
  if (!data.type) {
    // Ask AI to determine the type
    try {
      const typeResult = await aiChat([
        {
          role: 'system',
          content: `判断用户输入的任务应该创建为"项目任务"还是"个人任务"。
规则：
- "项目任务"：属于某个项目的工作需求（如"在资产管理平台项目中创建一个人工智能评估功能需求"）
- "个人任务"：个人日常事务（如"购买办公用品"、"写周报"、"学习IFRS16"）
请只回复"personal"或"project"，不要其他内容。`,
        },
        { role: 'user', content: contextText },
      ], config.id);
      const trimmed = typeResult.trim().toLowerCase();
      if (trimmed.includes('project') || trimmed.includes('项目')) {
        taskType = 'project';
      }
    } catch (e) {
      console.warn('[AI] Failed to determine task type, defaulting to personal:', e);
      taskType = 'personal';
    }
  }

  if (taskType === 'project') {
    // Project tasks need a projectId
    if (!data.projectId) {
      // Try to let AI auto-detect from available projects
      try {
        const db = getDb();
        const projects = await db.prepare('SELECT id, name, system FROM projects ORDER BY created_at DESC LIMIT 10').all();
        const projectContext = projects.map((p: any) => `${p.name} (${p.system || '-'}) [ID: ${p.id}]`).join('\n');

        const guessResult = await aiChat([
          {
            role: 'system',
            content: `根据用户输入和可用项目列表，判断该任务应该属于哪个项目。
如果无法确定，请回复"UNKNOWN"。
可用项目列表：
${projectContext}
请只回复项目ID或"UNKNOWN"，不要其他内容。`,
          },
          { role: 'user', content: contextText },
        ], config.id);

        const projectId = guessResult.trim();
        const matchedProject = projects.find((p: any) => p.id === projectId || p.name.includes(projectId));
        if (matchedProject) {
          data.projectId = matchedProject.id;
        }
      } catch (e) {
        console.warn('[AI] Failed to auto-detect project:', e);
      }
    }

    if (!data.projectId) {
      // Get available projects for the error message
      const db = getDb();
      const projects = await db.prepare('SELECT id, name, system FROM projects ORDER BY created_at DESC LIMIT 10').all();
      const projectList = projects.map((p: any) => `  - ${p.name} (${p.system || '-'}) — ID: ${p.id}`).join('\n');
      return {
        success: false,
        message: `创建项目任务需要指定所属项目。当前可用项目：\n${projectList}\n\n请重新输入，开头加上项目ID，例如："在项目ID为xxx的项目中创建一个任务..."`,
        taskType: 'project',
      };
    }

    // AI extracts structured data for project task
    try {
      const db = getDb();
      const project = await db.prepare('SELECT * FROM projects WHERE id = ?').get(data.projectId);
      if (!project) return { success: false, message: '所选项目不存在', taskType: 'project' };

      const result = await aiChat([
        {
          role: 'system',
          content: `你是 TaskFlow-AI 智能助手。请从用户输入中提取项目任务信息，以JSON格式返回。

项目信息（供参考）：
名称：${project.name || ''}
系统：${project.system || ''}

请解析以下字段（全部用中文值，不要翻译）：
1. demandCode — 需求编码（如有，否则生成一个如 "REQ-${(project.name || '').substring(0,4).toUpperCase()}-001"）
2. description — 需求描述（必填，从输入中提取或生成）
3. module — 功能模块（从输入中提取，可空）
4. demandType — 需求类型（从：NEW_FEATURE/OPTIMIZATION/BUG_FIX/TECHNICAL_REQUIREMENT/TRAINING/OTHERS 中选择）
5. priority — 优先级（从：P0/P1/P2/P3 中选择，P0=紧急/P1=高/P2=中/P3=低）
6. developer — 开发负责人（如有）
7. proposer — 提出人（可空）
8. plannedStartDate — 计划开始时间（YYYY-MM-DD格式，如有）
9. plannedEndDate — 计划完成时间（YYYY-MM-DD格式，如有）
10. estimatedHours — 预估耗时（小时，数字，如有）
11. notes — 备注（可空）

请只回复JSON，不要其他内容。格式：
{"demandCode":"...","description":"...","module":"...","demandType":"...","priority":"...","developer":"...","proposer":"...","plannedStartDate":"...","plannedEndDate":"...","estimatedHours":数字,"notes":"..."}`,
        },
        { role: 'user', content: contextText },
      ], config.id);

      let parsed: any;
      try {
        // Extract JSON from the response (handle markdown code blocks)
        const jsonStr = result.replace(/```json\s*|\s*```/g, '').trim();
        parsed = JSON.parse(jsonStr);
      } catch (e) {
        console.warn('[AI] Failed to parse project task JSON:', e);
        return { success: false, message: `AI 解析失败，请重试。原始响应：${result.substring(0, 200)}`, taskType: 'project' };
      }

      if (!parsed.description) {
        return { success: false, message: 'AI 未能提取任务描述，请补充更多信息后重试', taskType: 'project' };
      }

      // Ensure demandCode
      if (!parsed.demandCode) {
        const prefix = (project.name || 'REQ').substring(0, 4).toUpperCase();
        const count = await db.prepare('SELECT COUNT(*) as cnt FROM tasks WHERE demand_code LIKE ?').get(`${prefix}-%`) as any;
        parsed.demandCode = `${prefix}-${String((count?.cnt || 0) + 1).padStart(3, '0')}`;
      }

      // Validate priority
      const validPriorities = ['P0', 'P1', 'P2', 'P3'];
      if (!validPriorities.includes(parsed.priority)) {
        parsed.priority = 'P2';
      }

      // Validate demandType
      const validTypes = ['NEW_FEATURE', 'OPTIMIZATION', 'BUG_FIX', 'TECHNICAL_REQUIREMENT', 'TRAINING', 'OTHERS'];
      if (!validTypes.includes(parsed.demandType)) {
        parsed.demandType = 'NEW_FEATURE';
      }

      // Auto-increment demand code if collision
      let currentDemandCode = parsed.demandCode;
      let createdTask = null;
      let attempt = 0;
      const maxAttempts = 20;

      while (!createdTask && attempt < maxAttempts) {
        try {
          // Include attachment info in notes if present
          let taskNotes = parsed.notes || undefined;
          if (data.attachmentPath && data.attachmentName) {
            const attachmentNote = `[附件: ${data.attachmentName}]\n路径: ${data.attachmentPath}`;
            taskNotes = taskNotes ? taskNotes + '\n' + attachmentNote : attachmentNote;
          }

          createdTask = await (await import('./task.service')).createTask({
            projectId: data.projectId,
            system: project.system || '',
            module: parsed.module || '',
            demandType: parsed.demandType || 'NEW_FEATURE',
            demandCode: currentDemandCode,
            priority: parsed.priority || 'P2',
            proposer: parsed.proposer || '',
            description: parsed.description,
            plannedStartDate: parsed.plannedStartDate || '',
            plannedEndDate: parsed.plannedEndDate || undefined,
            developer: parsed.developer || data.operator,
            operator: data.operator,
            estimatedHours: parsed.estimatedHours || undefined,
            notes: taskNotes,
            tags: [],
          });
        } catch (e: any) {
          if (e.message?.includes('已存在') || e.message?.includes('UNIQUE constraint')) {
            // Auto-increment demand code
            attempt++;
            const match = currentDemandCode.match(/^(.*?)(\d+)$/);
            if (match) {
              const prefix = match[1];
              const num = parseInt(match[2], 10) + attempt;
              currentDemandCode = `${prefix}${String(num).padStart(match[2].length, '0')}`;
            } else {
              currentDemandCode = `${currentDemandCode}-${String(attempt).padStart(3, '0')}`;
            }
            if (attempt >= maxAttempts) {
              return { success: false, message: `创建失败: 需求编码已存在，尝试 ${maxAttempts} 次自动递增后仍无法创建，请手动指定需求编码`, taskType: 'project' };
            }
          } else {
            throw e;
          }
        }
      }

      let projMsgAttachment = '';
      if (data.attachmentName) {
        projMsgAttachment = `\n📎 附件: ${data.attachmentName}`;
      }

      return {
        success: true,
        task: createdTask,
        taskType: 'project',
        message: `✅ 项目任务 "${currentDemandCode}" 创建成功！\n项目: ${project.name}\n描述: ${parsed.description?.substring(0, 100)}${projMsgAttachment}`,
      };
    } catch (e: any) {
      console.warn('[AI] Project task creation failed:', e);
      return { success: false, message: `创建失败: ${e.message || String(e)}`, taskType: 'project' };
    }
  }

  // ---- Personal Task creation ----
  try {
    const result = await aiChat([
      {
        role: 'system',
        content: `你是 TaskFlow-AI 智能助手。请从用户输入中提取个人任务信息，以JSON格式返回。

请解析以下字段（全部用中文值）：
1. title — 任务标题（必填，简短的标题）
2. description — 任务描述（可空）
3. listName — 清单分类名称（如"工作"、"个人"、"学习"、"收集箱"等。从输入中提取）
4. priority — 优先级（从：P0/P1/P2/P3 中选择，P0=紧急/P1=高/P2=中/P3=低）
5. dueDate — 截止日期（YYYY-MM-DD格式。如果是"明天"、"后天"等下相对日期，请计算出具体日期。今天是${new Date().toISOString().slice(0, 10)}）
6. notes — 备注（可空）
7. tags — 标签数组（如["工作","紧急"]，可空）

请只回复JSON，不要其他内容。格式：
{"title":"...","description":"...","listName":"...","priority":"P2","dueDate":"YYYY-MM-DD","notes":"...","tags":[]}`,
      },
      { role: 'user', content: contextText },
    ], config.id);

    let parsed: any;
    try {
      const jsonStr = result.replace(/```json\s*|\s*```/g, '').trim();
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.warn('[AI] Failed to parse personal task JSON:', e);
      return { success: false, message: `AI 解析失败，请重试。原始响应：${result.substring(0, 200)}`, taskType: 'personal' };
    }

    if (!parsed.title) {
      return { success: false, message: 'AI 未能提取任务标题，请补充更多信息后重试', taskType: 'personal' };
    }

    // Include attachment info in notes if present
    let notes = parsed.notes || '';
    if (data.attachmentPath && data.attachmentName) {
      const attachmentNote = `\n[附件: ${data.attachmentName}]\n路径: ${data.attachmentPath}`;
      notes = notes ? notes + attachmentNote : attachmentNote;
    }

    const createdTask = await (await import('./personal-task.service')).createPersonalTask({
      title: parsed.title,
      description: parsed.description || '',
      listName: parsed.listName || '收集箱',
      priority: parsed.priority || 'P2',
      dueDate: parsed.dueDate || undefined,
      notes,
      tags: parsed.tags || [],
      createdBy: data.operator,
    });

    let msgAttachment = '';
    if (data.attachmentName) {
      msgAttachment = `\n📎 附件: ${data.attachmentName}`;
    }

    return {
      success: true,
      task: createdTask,
      taskType: 'personal',
      message: `✅ 个人任务 "${parsed.title}" 创建成功！\n优先级: ${parsed.priority || 'P2'} | 截止: ${parsed.dueDate || '无'} | 清单: ${parsed.listName || '收集箱'}${msgAttachment}`,
    };
  } catch (e: any) {
    console.warn('[AI] Personal task creation failed:', e);
    return { success: false, message: `创建失败: ${e.message || String(e)}`, taskType: 'personal' };
  }
}
