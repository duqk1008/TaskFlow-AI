/**
 * TaskFlow — Task Service (sql.js)
 */

import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';
import type { DemandType, Priority, TaskStatus } from '../../shared/types/common';
import { validateStatusTransition } from './dependency.service';

// Dependency type labels for error messages
const DEP_TYPE_LABEL: Record<string, string> = {
  FS: '完成→开始',
  SS: '开始→开始',
  FF: '完成→完成',
  SF: '开始→完成',
};

type PhaseName = 'reqEval' | 'solutionWrite' | 'solutionReview' | 'development' | 'testing' | 'deployment';

interface PhaseInput { phase: PhaseName; plannedDate?: string; actualDate?: string; conclusion?: string; }

export async function listTasks(filters?: {
  projectId?: string; status?: TaskStatus[]; priority?: Priority[]; demandType?: DemandType[];
  developer?: string; system?: string; module?: string; dateFrom?: string; dateTo?: string;
  search?: string; sortBy?: string; sortOrder?: 'asc' | 'desc'; page?: number; pageSize?: number;
  overdue?: boolean;
}): Promise<{ items: any[]; total: number; page: number; pageSize: number; totalPages: number }> {
  const db = getDb();
  const page = filters?.page || 1;
  const pageSize = filters?.pageSize || 20;

  const conditions: string[] = [];
  const params: any[] = [];

  if (filters?.projectId) { conditions.push('t.project_id = ?'); params.push(filters.projectId); }
  if (filters?.status?.length) { conditions.push(`t.status IN (${filters.status.map(() => '?').join(',')})`); params.push(...filters.status); }
  if (filters?.priority?.length) { conditions.push(`t.priority IN (${filters.priority.map(() => '?').join(',')})`); params.push(...filters.priority); }
  if (filters?.demandType?.length) { conditions.push(`t.demand_type IN (${filters.demandType.map(() => '?').join(',')})`); params.push(...filters.demandType); }
  if (filters?.developer) { conditions.push('t.developer = ?'); params.push(filters.developer); }
  if (filters?.system) { conditions.push('t.system = ?'); params.push(filters.system); }
  if (filters?.module) { conditions.push('t.module = ?'); params.push(filters.module); }
  if (filters?.dateFrom) { conditions.push('t.planned_start_date >= ?'); params.push(filters.dateFrom); }
  if (filters?.dateTo) { conditions.push('t.planned_start_date <= ?'); params.push(filters.dateTo); }
  if (filters?.search) { const p = `%${filters.search}%`; conditions.push('(t.demand_code LIKE ? OR t.description LIKE ? OR t.notes LIKE ? OR t.proposer LIKE ? OR t.developer LIKE ?)'); params.push(p, p, p, p, p); }
  if (filters?.overdue) {
    const today = new Date().toISOString().slice(0, 10);
    conditions.push("t.planned_start_date < ? AND t.status NOT IN ('DEPLOYED', 'CLOSED', 'CANCELLED')");
    params.push(today);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRow = await db.prepare(`SELECT COUNT(*) as cnt FROM tasks t ${whereClause}`).get(...params) as any;
  const total = countRow?.cnt || 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  let orderClause = '';
  if (filters?.sortBy) {
    const allowedSortCols: Record<string, string> = {
      demandCode: 't.demand_code', priority: 't.priority', status: 't.status', developer: 't.developer',
      plannedStartDate: 't.planned_start_date', plannedEndDate: 't.planned_end_date', actualHours: 't.actual_hours', estimatedHours: 't.estimated_hours',
      system: 't.system', module: 't.module', demandType: 't.demand_type', createdAt: 't.created_at', updatedAt: 't.updated_at',
    };
    const col = allowedSortCols[filters.sortBy];
    if (col) orderClause = `ORDER BY ${col} ${filters.sortOrder === 'asc' ? 'ASC' : 'DESC'}`;
  }

  const offset = (page - 1) * pageSize;
  const rows = await db.prepare(
    `SELECT t.*, p.name as projectName FROM tasks t LEFT JOIN projects p ON t.project_id = p.id ${whereClause} ${orderClause || 'ORDER BY t.created_at DESC'} LIMIT ? OFFSET ?`
  ).all(...params, pageSize, offset);

  // Batch-load phases and attachments
  let allPhases: any[] = [];
  let allAttachments: any[] = [];
  if (rows.length > 0) {
    const taskIds = rows.map((r: any) => r.id);
    const placeholders = taskIds.map(() => '?').join(',');
    allPhases = await db.prepare(`SELECT * FROM task_phases WHERE task_id IN (${placeholders})`).all(...taskIds);
    allAttachments = await db.prepare(`SELECT * FROM task_attachments WHERE task_id IN (${placeholders})`).all(...taskIds);
  }

  const phasesByTask = new Map<string, any[]>();
  for (const p of allPhases) { const ptId = p.taskId || p.task_id; if (!phasesByTask.has(ptId)) phasesByTask.set(ptId, []); phasesByTask.get(ptId)!.push(p); }
  const attByTask = new Map<string, any[]>();
  for (const a of allAttachments) { const atId = a.taskId || a.task_id; if (!attByTask.has(atId)) attByTask.set(atId, []); attByTask.get(atId)!.push(a); }

  const enrichedItems = rows.map((task: any) => {
    const taskTags = typeof task.tags === 'string' ? (() => { try { return JSON.parse(task.tags); } catch { return []; } })() : (task.tags || []);
    return { ...task, tags: taskTags, phases: phasesByTask.get(task.id) || [], attachments: attByTask.get(task.id) || [] };
  });

  return { items: enrichedItems, total, page, pageSize, totalPages };
}

export async function getTask(id: string): Promise<any> {
  const db = getDb();
  const task = await db.prepare('SELECT t.*, p.name as projectName FROM tasks t LEFT JOIN projects p ON t.project_id = p.id WHERE t.id = ?').get(id);
  if (!task) throw new Error('任务不存在');
  const phases = await db.prepare('SELECT * FROM task_phases WHERE task_id = ?').all(id);
  const attachments = await db.prepare('SELECT * FROM task_attachments WHERE task_id = ?').all(id);
  const taskTags = typeof task.tags === 'string' ? (() => { try { return JSON.parse(task.tags); } catch { return []; } })() : (task.tags || []);
  return { ...task, tags: taskTags, phases, attachments };
}

/**
 * 根据项目系统名和功能模块自动生成需求编码
 * 格式: REQ-{系统缩写}-{模块缩写}-{序号}
 * 例如: REQ-资产-折旧-001, REQ-财务-成本-002
 */
export async function generateDemandCode(system: string, module: string): Promise<string> {
  const db = getDb();

  // 取系统名前2个字符作为缩写（如"资产管理" → "资产"）
  const systemAbbr = (system || 'REQ').substring(0, 2);
  // 取模块名前2个字符作为缩写（如"折旧管理" → "折旧"）
  const moduleAbbr = (module || '需求').substring(0, 2);

  // 搜索模式
  const pattern = `REQ-${systemAbbr}-${moduleAbbr}-%`;

  // 查询该前缀下已有的最大序号（normalizeRow后字段为camelCase）
  const existing = db.prepare(
    "SELECT demand_code FROM tasks WHERE demand_code LIKE ? ORDER BY demand_code DESC LIMIT 1"
  ).get(pattern) as any;

  let nextNum = 1;
  if (existing) {
    // normalizeRow converts demand_code → demandCode
    const code = existing.demandCode || existing.demand_code;
    if (code) {
      const match = String(code).match(/-(\d+)$/);
      if (match) {
        nextNum = parseInt(match[1], 10) + 1;
      }
    }
  }

  console.log(`[TaskService] generateDemandCode: system="${system}" module="${module}" → REQ-${systemAbbr}-${moduleAbbr}-${String(nextNum).padStart(3, '0')}`);
  return `REQ-${systemAbbr}-${moduleAbbr}-${String(nextNum).padStart(3, '0')}`;
}

export async function createTask(data: {
  projectId: string; system: string; module: string; demandType: DemandType; demandCode: string;
  priority: Priority; proposer: string; description: string; plannedStartDate: string;
  plannedEndDate?: string;
  businessContact?: string; businessConsultant?: string; developer: string; status?: TaskStatus;
  estimatedHours?: number; notes?: string; tags?: string[]; operator: string; rdmLink?: string;
}, phaseInputs?: PhaseInput[]): Promise<any> {
  const db = getDb();
  const now = new Date().toISOString();

  if (await db.prepare('SELECT id FROM tasks WHERE demand_code = ?').get(data.demandCode)) {
    throw new Error(`需求编码 "${data.demandCode}" 已存在`);
  }

  const taskId = uuidv4();
  await db.prepare(`
    INSERT INTO tasks (id, project_id, system, module, demand_type, demand_code, priority, proposer, description,
      planned_start_date, planned_end_date, business_contact, business_consultant, developer, status, actual_hours, estimated_hours,
      actual_hours_manually_set, notes, tags, rdm_link, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, ?, ?, ?)
  `).run(taskId, data.projectId, data.system, data.module, data.demandType, data.demandCode,
    data.priority, data.proposer, data.description, data.plannedStartDate,
    data.plannedEndDate || null,
    data.businessContact || null, data.businessConsultant || null, data.developer,
    data.status || 'NOT_STARTED', data.estimatedHours || null,
    data.notes || null, JSON.stringify(data.tags || []), data.rdmLink || null, now, now);

  const phaseNames: PhaseName[] = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];
  const insPhase = db.prepare(
    'INSERT INTO task_phases (id, task_id, phase, planned_date, actual_date, conclusion) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const pn of phaseNames) {
    const input = phaseInputs?.find(p => p.phase === pn);
    await insPhase.run(uuidv4(), taskId, pn, input?.plannedDate || null, input?.actualDate || null, input?.conclusion || null);
  }

  await db.prepare(
    'INSERT INTO operation_history (id, task_id, operation_type, operator, operated_at, notes) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(uuidv4(), taskId, 'CREATE', data.operator, now, `创建任务: ${data.demandCode}`);

  return await getTask(taskId);
}

export async function updateTask(id: string, data: Partial<{
  projectId: string; system: string; module: string; demandType: DemandType; demandCode: string;
  priority: Priority; proposer: string; description: string; plannedStartDate: string;
  plannedEndDate: string;
  businessContact: string; businessConsultant: string; developer: string; status: TaskStatus;
  actualHours: number; estimatedHours: number; actualHoursManuallySet: boolean; notes: string; tags: string[];
  rdmLink: string;
}>, operator: string): Promise<any> {
  const db = getDb();
  const existing = await db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!existing) throw new Error('任务不存在');

  const changes: Record<string, { old: unknown; new: unknown }> = {};
  const fieldMap: Record<string, string> = {
    projectId: 'project_id', system: 'system', module: 'module', demandType: 'demand_type',
    demandCode: 'demand_code', priority: 'priority', proposer: 'proposer', description: 'description',
    plannedStartDate: 'planned_start_date', plannedEndDate: 'planned_end_date', businessContact: 'business_contact',
    businessConsultant: 'business_consultant', developer: 'developer', status: 'status',
    actualHours: 'actual_hours', estimatedHours: 'estimated_hours',
    actualHoursManuallySet: 'actual_hours_manually_set', notes: 'notes',
    rdmLink: 'rdm_link',
  };

  const sets: string[] = ['updated_at = ?'];
  const params: any[] = [new Date().toISOString()];

  for (const [jsKey, sqlCol] of Object.entries(fieldMap)) {
    const val = (data as any)[jsKey];
    const oldVal = (existing as any)[jsKey] ?? (existing as any)[sqlCol];
    if (val !== undefined && oldVal !== val) {
      changes[jsKey] = { old: oldVal, new: val };
      sets.push(`${sqlCol} = ?`);
      params.push(val);
    }
  }
  if (data.tags !== undefined) {
    const tagsJson = JSON.stringify(data.tags);
    if ((existing as any).tags !== tagsJson) {
      changes.tags = { old: (existing as any).tags, new: tagsJson };
      sets.push('tags = ?');
      params.push(tagsJson);
    }
  }

  // Validate dependency constraints before allowing a status change
  if (data.status && data.status !== (existing as any).status) {
    const validation = await validateStatusTransition(id, data.status);
    if (!validation.allowed && validation.blockingTasks && validation.blockingTasks.length > 0) {
      const blockMsgs = validation.blockingTasks.map(b =>
        `「${b.demandCode}」(${b.dependencyType ? DEP_TYPE_LABEL[b.dependencyType] || b.dependencyType : '未知依赖'})`
      ).join('; ');
      throw new Error(
        `状态变更被依赖关系阻止。以下前置任务未满足条件，请先完成或移除对应依赖：${blockMsgs}`
      );
    }
  }

  params.push(id);
  await db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`).run(...params);

  if (Object.keys(changes).length > 0) {
    const opType = data.status && data.status !== existing.status ? 'STATUS_CHANGE' : 'EDIT';
    await db.prepare(
      'INSERT INTO operation_history (id, task_id, operation_type, changes, operator, operated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(uuidv4(), id, opType, JSON.stringify(changes), operator, new Date().toISOString());
  }

  return await getTask(id);
}

export async function updateTaskPhase(taskId: string, phaseName: PhaseName, data: {
  plannedDate?: string; actualDate?: string; conclusion?: string;
}, operator: string): Promise<void> {
  const db = getDb();
  const phases = await db.prepare('SELECT * FROM task_phases WHERE task_id = ?').all(taskId);
  const phase = phases.find((p: any) => p.phase === phaseName);
  if (!phase) throw new Error(`阶段 "${phaseName}" 不存在`);

  const sets: string[] = [];
  const params: any[] = [];
  if (data.plannedDate !== undefined) { sets.push('planned_date = ?'); params.push(data.plannedDate); }
  if (data.actualDate !== undefined) { sets.push('actual_date = ?'); params.push(data.actualDate); }
  if (data.conclusion !== undefined) { sets.push('conclusion = ?'); params.push(data.conclusion); }

  if (sets.length > 0) {
    params.push(phase.id);
    await db.prepare(`UPDATE task_phases SET ${sets.join(', ')} WHERE id = ?`).run(...params);

    await db.prepare(
      'INSERT INTO operation_history (id, task_id, operation_type, changes, operator, operated_at, notes) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(uuidv4(), taskId, 'EDIT', JSON.stringify({ [`phase.${phaseName}`]: { old: phase, new: data } }), operator, new Date().toISOString(), `更新阶段: ${phaseName}`);
  }
}

export async function deleteTask(id: string, operator: string): Promise<void> {
  const db = getDb();
  const existing = await db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!existing) throw new Error('任务不存在');
  try {
    await db.prepare(
      'INSERT INTO operation_history (id, task_id, operation_type, operator, operated_at, notes) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(uuidv4(), id, 'DELETE', operator, new Date().toISOString(), `删除任务: ${(existing as any).demandCode || (existing as any).demand_code}`);
  } catch (e) { console.warn('[Task] Failed to record delete operation:', e); }
  await db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
}

export async function getTaskHistory(taskId: string): Promise<any[]> {
  const db = getDb();
  return await db.prepare('SELECT * FROM operation_history WHERE task_id = ? ORDER BY operated_at DESC').all(taskId);
}

export async function getFilterOptions(): Promise<{ developers: string[]; systems: string[]; modules: string[] }> {
  const db = getDb();
  const devRows = await db.prepare("SELECT DISTINCT developer FROM tasks WHERE developer IS NOT NULL AND developer != '' ORDER BY developer").all();
  const sysRows = await db.prepare("SELECT DISTINCT system FROM tasks WHERE system IS NOT NULL AND system != '' ORDER BY system").all();
  const modRows = await db.prepare("SELECT DISTINCT module FROM tasks WHERE module IS NOT NULL AND module != '' ORDER BY module").all();
  return {
    developers: devRows.map((r: any) => r.developer),
    systems: sysRows.map((r: any) => r.system),
    modules: modRows.map((r: any) => r.module),
  };
}
