/**
 * TaskFlow — Skill Service
 *
 * Manages AI skill definitions (prompt templates) that can be invoked
 * from the AI chat panel. Supports CRUD, file upload, and execution.
 *
 * A skill is a reusable AI prompt template that users can create,
 * upload, or use built-in. Invoking a skill injects its prompt as
 * a system message into the AI conversation.
 */

import { getDb } from '../database/index';
import { v4 as uuidv4 } from 'uuid';
import { normalizeRow } from '../database/database';
import type { Skill, SkillParameter } from '../../shared/ipc/types';

// ============================================================
// Built-in skills
// ============================================================

const BUILT_IN_SKILLS: Array<Omit<Skill, 'id' | 'createdAt' | 'updatedAt'>> = [
  {
    name: 'summarize',
    displayName: '智能总结',
    description: '对任意文本进行结构化总结，提取关键信息、要点和结论',
    version: '1.0.0',
    author: 'TaskFlow',
    prompt: `你是一个专业的文本总结助手。请对用户提供的文本进行结构化总结，包含以下内容（以中文返回）：

1. **核心摘要**：2-3句话概括主要内容
2. **关键要点**：用序号列出最重要的 3-5 个要点
3. **结论/建议**：如果有结论或建议，请提炼出来

注意：保持客观，不要添加原文中没有的信息。`,
    parameters: [
      { name: 'text', description: '需要总结的文本内容', required: true },
    ],
    triggers: ['总结', '摘要', 'summarize'],
    enabled: true,
    builtIn: true,
    icon: 'FileTextOutlined',
  },
  {
    name: 'translate',
    displayName: '翻译',
    description: '将文本翻译成指定语言',
    version: '1.0.0',
    author: 'TaskFlow',
    prompt: `你是一个专业翻译助手。请将用户提供的文本翻译成指定目标语言。

如果用户指定了目标语言（如"翻译成英文"），则按指定语言翻译。
如果用户没有指定，默认翻译成简体中文。

要求：
- 翻译准确、自然、符合目标语言表达习惯
- 保留原文的格式和排版
- 对于专业术语，在括号中标注原文`,
    parameters: [
      { name: 'text', description: '需要翻译的文本', required: true },
      { name: 'targetLang', description: '目标语言（如"英文"、"日文"），可选', required: false },
    ],
    triggers: ['翻译', 'translate', '译'],
    enabled: true,
    builtIn: true,
    icon: 'TranslationOutlined',
  },
  {
    name: 'brainstorm',
    displayName: '头脑风暴',
    description: '针对某个主题生成创意想法和解决方案',
    version: '1.0.0',
    author: 'TaskFlow',
    prompt: `你是一个创意激发助手。请针对用户提出的主题或问题进行头脑风暴。

要求：
1. 从多个角度（技术、用户、商业、创新等）提出想法
2. 每个想法附带简要说明
3. 优先考虑实用性和创新性的平衡
4. 最后给出 1-2 个推荐方向

鼓励大胆、有创意的想法，不受常规约束。`,
    parameters: [
      { name: 'topic', description: '头脑风暴的主题或问题', required: true },
    ],
    triggers: ['头脑风暴', '创意', 'brainstorm', '想法'],
    enabled: true,
    builtIn: true,
    icon: 'BulbOutlined',
  },
  {
    name: 'meeting-minutes',
    displayName: '会议纪要生成',
    description: '将会议录音转写或笔记整理为结构化会议纪要',
    version: '1.0.0',
    author: 'TaskFlow',
    prompt: `你是一个会议纪要助手。请将提供的会议内容整理为结构化的会议纪要。

格式如下：
---
## 会议摘要
（2-3句话概括会议核心内容）

## 讨论要点
1. ...
2. ...
3. ...

## 决议事项
| 序号 | 决议内容 | 责任人 |
|------|---------|--------|

## 行动项
| 序号 | 行动内容 | 责任人 | 完成时间 |
|------|---------|--------|---------|

## 待跟进问题
...

请确保信息准确完整，不要编造内容。`,
    parameters: [
      { name: 'content', description: '会议录音转写文本或会议笔记', required: true },
    ],
    triggers: ['会议纪要', 'meeting minutes', '纪要'],
    enabled: true,
    builtIn: true,
    icon: 'ScheduleOutlined',
  },
  {
    name: 'write-report',
    displayName: '撰写报告',
    description: '根据要点生成结构化的工作报告或周报',
    version: '1.0.0',
    author: 'TaskFlow',
    prompt: `你是一个工作报告撰写助手。请根据用户提供的工作内容要点，生成结构化的工作报告。

要求：
- 语言正式、专业
- 突出成果和进展
- 对问题和风险要客观描述
- 按以下结构组织：工作概述 → 完成事项 → 进行中事项 → 问题与风险 → 下一步计划`,
    parameters: [
      { name: 'points', description: '工作内容要点或关键词', required: true },
    ],
    triggers: ['报告', '周报', '月报', 'report'],
    enabled: true,
    builtIn: true,
    icon: 'SolutionOutlined',
  },
  {
    name: 'write-task',
    displayName: '任务拆解',
    description: '将需求或目标拆解为可执行的任务列表',
    version: '1.0.0',
    author: 'TaskFlow',
    prompt: `你是一个任务拆解助手。请将用户描述的需求或目标拆解为具体的可执行任务。

输出格式：
---
## 目标
（复述用户的目标）

## 拆解任务
1. **任务名称** - 描述（预估工时）
2. **任务名称** - 描述（预估工时）
...

## 依赖关系
- 任务A → 任务B（A完成后才能开始B）
...

## 建议优先级
- 🔴 高优先级：...
- 🟡 中优先级：...
- 🟢 低优先级：...

请确保任务足够具体、可执行。`,
    parameters: [
      { name: 'goal', description: '需要拆解的目标或需求描述', required: true },
    ],
    triggers: ['任务拆解', '分解任务', 'task breakdown', '拆解'],
    enabled: true,
    builtIn: true,
    icon: 'CheckSquareOutlined',
  },
];

// ============================================================
// Skill CRUD
// ============================================================

/**
 * Get all skills, ordered by built_in desc then name asc.
 */
export async function listSkills(): Promise<Skill[]> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM skills ORDER BY built_in DESC, name ASC').all();
  return rows.map((r: any) => normalizeSkillRow(r));
}

/**
 * Get a single skill by ID.
 */
export async function getSkill(id: string): Promise<Skill | null> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM skills WHERE id = ?').all(id);
  return rows.length > 0 ? normalizeSkillRow(rows[0]) : null;
}

/**
 * Find a skill by its name (unique).
 */
export async function getSkillByName(name: string): Promise<Skill | null> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM skills WHERE name = ?').all(name);
  return rows.length > 0 ? normalizeSkillRow(rows[0]) : null;
}

/**
 * Create a new skill.
 */
export async function createSkill(data: {
  name: string;
  displayName: string;
  description?: string;
  version?: string;
  author?: string;
  prompt: string;
  parameters?: SkillParameter[];
  triggers?: string[];
  icon?: string;
}): Promise<Skill> {
  const db = getDb();
  const id = uuidv4();
  const now = new Date().toISOString();

  // Validate name format
  if (!/^[a-zA-Z0-9_-]+$/.test(data.name)) {
    throw new Error('技能名称只能包含英文、数字、下划线和连字符');
  }

  // Check uniqueness
  const existing = await db.prepare('SELECT id FROM skills WHERE name = ?').all(data.name);
  if (existing.length > 0) {
    throw new Error(`技能名称 "${data.name}" 已存在`);
  }

  await db.prepare(
    `INSERT INTO skills (id, name, display_name, description, version, author, prompt, parameters, triggers, enabled, built_in, icon, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?)`
  ).run(
    id,
    data.name,
    data.displayName,
    data.description || '',
    data.version || '1.0.0',
    data.author || '',
    data.prompt,
    JSON.stringify(data.parameters || []),
    JSON.stringify(data.triggers || []),
    data.icon || '',
    now,
    now,
  );
  db.save();

  return (await getSkill(id))!;
}

/**
 * Update an existing skill.
 */
export async function updateSkill(id: string, data: Partial<{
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
}>): Promise<Skill | null> {
  const db = getDb();
  const now = new Date().toISOString();
  const sets: string[] = [];
  const params: any[] = [];

  const fieldMap: Record<string, any> = {
    name: data.name,
    display_name: data.displayName,
    description: data.description,
    version: data.version,
    author: data.author,
    prompt: data.prompt,
    parameters: data.parameters != null ? JSON.stringify(data.parameters) : undefined,
    triggers: data.triggers != null ? JSON.stringify(data.triggers) : undefined,
    enabled: data.enabled != null ? (data.enabled ? 1 : 0) : undefined,
    icon: data.icon,
  };

  for (const [col, val] of Object.entries(fieldMap)) {
    if (val !== undefined) {
      sets.push(`${col} = ?`);
      params.push(val);
    }
  }

  if (sets.length === 0) return getSkill(id);

  // If name is being changed, check uniqueness
  if (data.name) {
    const existing = await db.prepare('SELECT id FROM skills WHERE name = ? AND id != ?').all(data.name, id);
    if (existing.length > 0) {
      throw new Error(`技能名称 "${data.name}" 已存在`);
    }
  }

  sets.push('updated_at = ?');
  params.push(now);
  params.push(id);

  await db.prepare(`UPDATE skills SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  db.save();
  return getSkill(id);
}

/**
 * Delete a skill by ID (cannot delete built-in skills).
 */
export async function deleteSkill(id: string): Promise<void> {
  const db = getDb();
  const skill = await getSkill(id);
  if (!skill) throw new Error('技能不存在');
  if (skill.builtIn) throw new Error('内置技能不能删除，但可以禁用');

  await db.prepare('DELETE FROM skills WHERE id = ?').run(id);
  db.save();
}

/**
 * Toggle skill enabled/disabled state.
 */
export async function toggleSkill(id: string): Promise<Skill | null> {
  const db = getDb();
  const skill = await getSkill(id);
  if (!skill) throw new Error('技能不存在');

  await db.prepare('UPDATE skills SET enabled = ?, updated_at = ? WHERE id = ?')
    .run(skill.enabled ? 0 : 1, new Date().toISOString(), id);
  db.save();
  return getSkill(id);
}

// ============================================================
// Skill Upload
// ============================================================

/**
 * Parse and import a skill from a JSON file.
 * Expected JSON format:
 * {
 *   "name": "skill-name",
 *   "displayName": "技能名称",
 *   "description": "...",
 *   "version": "1.0.0",
 *   "author": "...",
 *   "prompt": "...",
 *   "parameters": [...],
 *   "triggers": [...],
 *   "icon": "..."
 * }
 */
export async function importSkillFromFile(filePath: string): Promise<Skill> {
  const fs = require('fs');
  const path = require('path');

  // Security: only allow files from userData/skills or user home
  const { app } = require('electron');
  const userDataPath = app.getPath('userData');
  const homePath = require('os').homedir();
  const resolved = path.resolve(filePath);

  const allowed = resolved.startsWith(userDataPath) || resolved.startsWith(homePath);
  if (!allowed) {
    throw new Error('只能从用户目录导入技能文件');
  }

  if (!fs.existsSync(filePath)) {
    throw new Error(`文件不存在: ${filePath}`);
  }

  const ext = path.extname(filePath).toLowerCase();
  if (ext !== '.json' && ext !== '.md') {
    throw new Error('仅支持 .json 和 .md 格式的技能文件');
  }

  const content = fs.readFileSync(filePath, 'utf-8');

  if (ext === '.json') {
    const data = JSON.parse(content);
    validateSkillData(data);
    return await createSkill({
      name: data.name,
      displayName: data.displayName || data.name,
      description: data.description || '',
      version: data.version || '1.0.0',
      author: data.author || '',
      prompt: data.prompt,
      parameters: data.parameters || [],
      triggers: data.triggers || [],
      icon: data.icon || '',
    });
  } else {
    // .md format: frontmatter (YAML/JSON) + prompt body
    return await importSkillFromMarkdown(content);
  }
}

/**
 * Import skill from Markdown with frontmatter.
 *
 * ---
 * name: my-skill
 * displayName: 我的技能
 * description: 描述
 * ---
 * Prompt content here...
 */
function importSkillFromMarkdown(content: string): Promise<Skill> {
  // Parse YAML-like frontmatter between --- markers
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!frontmatterMatch) {
    throw new Error('Markdown 格式错误：需要 --- 包裹的 frontmatter');
  }

  const frontmatterText = frontmatterMatch[1];
  const promptBody = frontmatterMatch[2].trim();

  if (!promptBody) {
    throw new Error('Markdown 格式错误：缺少提示词内容');
  }

  // Parse frontmatter (simple key: value parsing)
  const data: Record<string, any> = {};
  for (const line of frontmatterText.split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    let value: any = line.slice(colonIdx + 1).trim();

    // Try to parse JSON arrays
    if (value.startsWith('[') && value.endsWith(']')) {
      try { value = JSON.parse(value); } catch { /* keep as string */ }
    } else if (value === 'true' || value === 'false') {
      value = value === 'true';
    }
    // Remove surrounding quotes if present
    if (typeof value === 'string' && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }

    data[key] = value;
  }

  if (!data.name) throw new Error('技能文件缺少 name 字段');
  if (!data.prompt) data.prompt = promptBody;

  const skillData = {
    name: data.name,
    displayName: data.displayName || data.name,
    description: data.description || '',
    version: String(data.version || '1.0.0'),
    author: data.author || '',
    prompt: data.prompt,
    parameters: data.parameters || [],
    triggers: data.triggers || [],
    icon: data.icon || '',
  };

  validateSkillData(skillData);
  return createSkill(skillData);
}

/**
 * Export a skill to a JSON file.
 */
export async function exportSkillToFile(id: string, outputPath?: string): Promise<string> {
  const skill = await getSkill(id);
  if (!skill) throw new Error('技能不存在');

  const { app } = require('electron');
  const path = require('path');
  const fs = require('fs');

  const exportDir = outputPath || app.getPath('desktop');
  const filePath = path.join(exportDir, `skill-${skill.name}.json`);

  const exportData = {
    name: skill.name,
    displayName: skill.displayName,
    description: skill.description,
    version: skill.version,
    author: skill.author,
    prompt: skill.prompt,
    parameters: skill.parameters,
    triggers: skill.triggers,
    icon: skill.icon,
  };

  fs.writeFileSync(filePath, JSON.stringify(exportData, null, 2), 'utf-8');
  return filePath;
}

// ============================================================
// Skill Execution
// ============================================================

/**
 * Build the messages array for executing a skill.
 *
 * Returns a system message (skill prompt) + user message (args).
 */
export function buildSkillMessages(
  skill: Skill,
  userInput: string
): Array<{ role: 'system' | 'user'; content: string }> {
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];

  // Skill prompt as system message
  messages.push({ role: 'system', content: skill.prompt });

  // User input as user message
  messages.push({ role: 'user', content: userInput });

  return messages;
}

/**
 * Execute a skill: find skill by name, build messages, and call AI.
 * Returns the AI response text.
 */
export async function executeSkill(
  skillName: string,
  userInput: string,
  configId?: string
): Promise<string> {
  const skill = await getSkillByName(skillName);
  if (!skill) {
    throw new Error(`未找到技能 "${skillName}"，请确认技能名称是否正确`);
  }
  if (!skill.enabled) {
    throw new Error(`技能 "${skill.displayName}" 当前已禁用`);
  }

  const messages = buildSkillMessages(skill, userInput);

  // Import aiService dynamically to avoid circular dependency
  const aiService = await import('./ai.service');
  return await aiService.aiChat(messages, configId);
}

// ============================================================
// Seed built-in skills
// ============================================================

/**
 * Seed built-in skills on first launch.
 */
export async function seedDefaultSkills(): Promise<void> {
  const db = getDb();
  const existing = await db.prepare('SELECT COUNT(*) as cnt FROM skills').all();
  const firstRow = existing?.[0];
  if (firstRow && firstRow.cnt > 0) return;

  const now = new Date().toISOString();
  for (const skill of BUILT_IN_SKILLS) {
    await db.prepare(
      `INSERT OR IGNORE INTO skills (id, name, display_name, description, version, author, prompt, parameters, triggers, enabled, built_in, icon, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    ).run(
      uuidv4(),
      skill.name,
      skill.displayName,
      skill.description,
      skill.version,
      skill.author,
      skill.prompt,
      JSON.stringify(skill.parameters || []),
      JSON.stringify(skill.triggers || []),
      skill.icon || '',
      now,
      now,
    );
  }
  db.save();
  console.log(`[Skill] Seeded ${BUILT_IN_SKILLS.length} built-in skills`);
}

// ============================================================
// Validation & Normalization
// ============================================================

function validateSkillData(data: any): void {
  if (!data.name || typeof data.name !== 'string') {
    throw new Error('技能名称 (name) 是必填项');
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(data.name)) {
    throw new Error('技能名称只能包含英文、数字、下划线和连字符');
  }
  if (!data.prompt || typeof data.prompt !== 'string') {
    throw new Error('技能提示词 (prompt) 是必填项');
  }
  if (!data.displayName || typeof data.displayName !== 'string') {
    throw new Error('技能显示名称 (displayName) 是必填项');
  }
}

function normalizeSkillRow(row: any): Skill {
  const r = normalizeRow(row) as any;
  return {
    id: r.id,
    name: r.name,
    displayName: r.display_name ?? r.displayName ?? r.name,
    description: r.description ?? '',
    version: r.version ?? '1.0.0',
    author: r.author ?? '',
    prompt: r.prompt,
    parameters: parseJsonField2(r.parameters, []),
    triggers: parseJsonField2(r.triggers, []),
    enabled: r.enabled ? !!r.enabled : false,
    builtIn: !!r.built_in ?? !!r.builtIn ?? false,
    icon: r.icon ?? '',
    createdAt: r.created_at ?? r.createdAt,
    updatedAt: r.updated_at ?? r.updatedAt,
  };
}

function parseJsonField2<T>(val: unknown, fallback: T): T {
  if (val == null) return fallback;
  if (typeof val === 'string') {
    try { return JSON.parse(val); } catch { return fallback; }
  }
  return val as T;
}
