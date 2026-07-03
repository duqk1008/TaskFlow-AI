/**
 * TaskFlow — Personal Task Service (sql.js)
 */

import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';

export async function listPersonalTasks(filters?: {
  listName?: string; isCompleted?: boolean; createdBy?: string; viewMode?: 'today' | 'week' | 'all';
}): Promise<any[]> {
  const db = getDb();
  const conditions: string[] = [];
  const params: any[] = [];

  if (filters?.listName) { conditions.push('list_name = ?'); params.push(filters.listName); }
  if (filters?.isCompleted !== undefined) { conditions.push('is_completed = ?'); params.push(filters.isCompleted ? 1 : 0); }
  if (filters?.createdBy) { conditions.push('created_by = ?'); params.push(filters.createdBy); }

  const today = new Date().toISOString().slice(0, 10);
  if (filters?.viewMode === 'today') {
    conditions.push('is_completed = 0');
    conditions.push('(due_date IS NULL OR due_date <= ?)');
    params.push(today);
  } else if (filters?.viewMode === 'week') {
    const nextWeek = new Date(); nextWeek.setDate(nextWeek.getDate() + 7);
    conditions.push('is_completed = 0');
    conditions.push('due_date IS NOT NULL');
    conditions.push('due_date >= ?');
    conditions.push('due_date <= ?');
    params.push(today, nextWeek.toISOString().slice(0, 10));
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  let result: any[] = await db.prepare(`SELECT * FROM personal_tasks ${where} ORDER BY created_at DESC`).all(...params);

  // Parse tags from JSON string to array
  for (const task of result) {
    if (typeof task.tags === 'string') {
      try { task.tags = JSON.parse(task.tags); } catch { task.tags = []; }
    }
  }
  return result;
}

export async function getPersonalTask(id: string): Promise<any> {
  const db = getDb();
  const task = await db.prepare('SELECT * FROM personal_tasks WHERE id = ?').get(id);
  if (!task) throw new Error('个人任务不存在');
  const checklist = await db.prepare('SELECT * FROM checklist_items WHERE personal_task_id = ? ORDER BY "order"').all(id);
  return { ...task, checklist };
}

export async function createPersonalTask(data: {
  title: string; description?: string; listName?: string; priority?: string;
  dueDate?: string; reminderTime?: string; tags?: string[]; repeatRule?: string;
  relatedProjectTaskId?: string; createdBy: string;
  startTime?: string; endTime?: string; notes?: string;
}): Promise<any> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = uuidv4();
  await db.prepare(`
    INSERT INTO personal_tasks (id, title, description, list_name, priority, due_date, reminder_time, tags, repeat_rule, is_completed, related_project_task_id, created_by, created_at, start_time, end_time, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
  `).run(id, data.title, data.description || null, data.listName || null, data.priority || null,
    data.dueDate || null, data.reminderTime || null, JSON.stringify(data.tags || []),
    data.repeatRule || 'none', data.relatedProjectTaskId || null, data.createdBy, now,
    data.startTime || null, data.endTime || null, data.notes || null);
  const createdRow = await db.prepare('SELECT * FROM personal_tasks WHERE id = ?').get(id) as any;
  if (createdRow && typeof createdRow.tags === 'string') { try { createdRow.tags = JSON.parse(createdRow.tags); } catch { createdRow.tags = []; } }
  return createdRow;
}

export async function updatePersonalTask(id: string, data: Partial<{
  title: string; description: string; listName: string; priority: string; dueDate: string;
  reminderTime: string; tags: string[]; repeatRule: string; isCompleted: boolean; relatedProjectTaskId: string;
  startTime: string; endTime: string; notes: string;
}>): Promise<any> {
  const db = getDb();
  if (!await db.prepare('SELECT id FROM personal_tasks WHERE id = ?').get(id)) throw new Error('个人任务不存在');

  const fieldMap: Record<string, string> = {
    title: 'title', description: 'description', listName: 'list_name', priority: 'priority',
    dueDate: 'due_date', reminderTime: 'reminder_time', repeatRule: 'repeat_rule',
    isCompleted: 'is_completed', relatedProjectTaskId: 'related_project_task_id',
    startTime: 'start_time', endTime: 'end_time', notes: 'notes',
  };
  const sets: string[] = [];
  const params: any[] = [];
  for (const [jsKey, sqlCol] of Object.entries(fieldMap)) {
    if ((data as any)[jsKey] !== undefined) { sets.push(`${sqlCol} = ?`); params.push((data as any)[jsKey]); }
  }
  if (data.tags !== undefined) { sets.push('tags = ?'); params.push(JSON.stringify(data.tags)); }
  if (sets.length > 0) { params.push(id); await db.prepare(`UPDATE personal_tasks SET ${sets.join(', ')} WHERE id = ?`).run(...params); }
  const updatedRow = await db.prepare('SELECT * FROM personal_tasks WHERE id = ?').get(id) as any;
  if (updatedRow && typeof updatedRow.tags === 'string') { try { updatedRow.tags = JSON.parse(updatedRow.tags); } catch { updatedRow.tags = []; } }
  return updatedRow;
}

export async function deletePersonalTask(id: string): Promise<void> {
  const db = getDb();
  if (!await db.prepare('SELECT id FROM personal_tasks WHERE id = ?').get(id)) throw new Error('个人任务不存在');
  await db.prepare('DELETE FROM personal_tasks WHERE id = ?').run(id);
}

export async function batchDeletePersonalTasks(ids: string[]): Promise<{ deleted: number }> {
  const db = getDb();
  let deleted = 0;
  for (const id of ids) {
    try {
      await db.prepare('DELETE FROM personal_tasks WHERE id = ?').run(id);
      deleted++;
    } catch (e: any) {
      console.warn(`[PersonalTask] Failed to batch delete ${id}: ${e.message}`);
    }
  }
  db.save();
  console.log(`[PersonalTask] Batch delete complete — ${deleted}/${ids.length} tasks deleted`);
  return { deleted };
}

export async function addChecklistItem(data: { personalTaskId: string; text: string; order?: number }): Promise<any> {
  const db = getDb();
  if (!await db.prepare('SELECT id FROM personal_tasks WHERE id = ?').get(data.personalTaskId)) throw new Error('个人任务不存在');
  const items: any[] = await db.prepare('SELECT "order" FROM checklist_items WHERE personal_task_id = ?').all(data.personalTaskId);
  const maxOrder = items.reduce((max: number, item: any) => Math.max(max, item.order), -1);
  const id = uuidv4();
  await db.prepare('INSERT INTO checklist_items (id, personal_task_id, text, is_completed, "order") VALUES (?, ?, ?, 0, ?)').run(id, data.personalTaskId, data.text, data.order ?? maxOrder + 1);
  return await db.prepare('SELECT * FROM checklist_items WHERE id = ?').get(id);
}

export async function updateChecklistItem(id: string, data: Partial<{ text: string; isCompleted: boolean; order: number }>): Promise<any> {
  const db = getDb();
  if (!await db.prepare('SELECT id FROM checklist_items WHERE id = ?').get(id)) throw new Error('清单项不存在');
  const sets: string[] = [];
  const params: any[] = [];
  if (data.text !== undefined) { sets.push('text = ?'); params.push(data.text); }
  if (data.isCompleted !== undefined) { sets.push('is_completed = ?'); params.push(data.isCompleted ? 1 : 0); }
  if (data.order !== undefined) { sets.push('"order" = ?'); params.push(data.order); }
  if (sets.length > 0) { params.push(id); await db.prepare(`UPDATE checklist_items SET ${sets.join(', ')} WHERE id = ?`).run(...params); }
  return await db.prepare('SELECT * FROM checklist_items WHERE id = ?').get(id);
}

export async function deleteChecklistItem(id: string): Promise<void> {
  const db = getDb();
  await db.prepare('DELETE FROM checklist_items WHERE id = ?').run(id);
}

export async function getChecklist(personalTaskId: string): Promise<any[]> {
  const db = getDb();
  return await db.prepare('SELECT * FROM checklist_items WHERE personal_task_id = ? ORDER BY "order"').all(personalTaskId);
}

export async function getPersonalTaskStats(createdBy?: string): Promise<{
  todayCompleted: number; todayTotal: number; weekCompleted: number; weekTotal: number;
  monthCompleted: number; monthTotal: number; completionRate: number;
  listBreakdown: Array<{ listName: string; total: number; completed: number }>;
  periodData: Array<{ period: string; completed: number; total: number }>;
}> {
  const db = getDb();
  const tasks: any[] = await db.prepare('SELECT * FROM personal_tasks').all();
  const filtered = createdBy ? tasks.filter(t => (t.createdBy || t.created_by) === createdBy) : tasks;
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

  const todayTasks = filtered.filter(t => (t.dueDate || t.due_date || '').slice(0, 10) === today);
  const weekTasks = filtered.filter(t => (t.dueDate || t.due_date || '') >= weekAgo);
  const monthTasks = filtered.filter(t => (t.createdAt || t.created_at || '').slice(0, 10) >= monthAgo);

  const listNames = [...new Set(filtered.map(t => t.listName || t.list_name || '收集箱'))];
  const listBreakdown = listNames.map(name => {
    const items = filtered.filter(t => (t.listName || t.list_name || '收集箱') === name);
    return { listName: name, total: items.length, completed: items.filter(t => !!(t.isCompleted || t.is_completed)).length };
  });

  // Generate period data (last 5 weeks)
  const periodData = [];
  for (let w = 4; w >= 0; w--) {
    const start = new Date(Date.now() - (w + 1) * 7 * 86400000).toISOString().slice(0, 10);
    const end = new Date(Date.now() - w * 7 * 86400000).toISOString().slice(0, 10);
    const periodTasks = filtered.filter(t => {
      const d = (t.dueDate || t.due_date || '');
      return d >= start && d < end;
    });
    periodData.push({
      period: `第${5-w}周`,
      completed: periodTasks.filter(t => !!(t.isCompleted || t.is_completed)).length,
      total: periodTasks.length,
    });
  }

  return {
    todayCompleted: todayTasks.filter(t => !!(t.isCompleted || t.is_completed)).length,
    todayTotal: todayTasks.length,
    weekCompleted: weekTasks.filter(t => !!(t.isCompleted || t.is_completed)).length,
    weekTotal: weekTasks.length,
    monthCompleted: monthTasks.filter(t => !!(t.isCompleted || t.is_completed)).length,
    monthTotal: monthTasks.length,
    completionRate: filtered.length > 0 ? Math.round(filtered.filter(t => !!(t.isCompleted || t.is_completed)).length / filtered.length * 100) : 0,
    listBreakdown,
    periodData,
  };
}

export async function createList(listName: string, createdBy: string): Promise<string> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = uuidv4();

  // Check if list already exists
  const existing = await db.prepare('SELECT id FROM personal_lists WHERE name = ? AND created_by = ?').get(listName, createdBy);
  if (existing) return listName;

  // Get max sort order for this user
  const maxRow = await db.prepare('SELECT MAX(sort_order) as max_order FROM personal_lists WHERE created_by = ?').get(createdBy) as any;
  const sortOrder = (maxRow?.max_order ?? -1) + 1;

  await db.prepare('INSERT INTO personal_lists (id, name, created_by, sort_order, created_at) VALUES (?, ?, ?, ?, ?)').run(id, listName, createdBy, sortOrder, now);
  db.save();
  console.log(`[PersonalTask] Created list "${listName}" for user ${createdBy}`);
  return listName;
}

export async function getLists(createdBy?: string): Promise<string[]> {
  const db = getDb();
  let result: any[];
  if (createdBy) {
    // Get lists from personal_lists table
    result = await db.prepare('SELECT name FROM personal_lists WHERE created_by = ? ORDER BY sort_order').all(createdBy);
  } else {
    result = await db.prepare('SELECT name FROM personal_lists ORDER BY sort_order').all();
  }

  // Also collect list names from existing tasks (for backward compatibility)
  const taskLists = createdBy
    ? await db.prepare('SELECT DISTINCT list_name FROM personal_tasks WHERE list_name IS NOT NULL AND created_by = ?').all(createdBy)
    : await db.prepare('SELECT DISTINCT list_name FROM personal_tasks WHERE list_name IS NOT NULL').all();

  const allNames = new Set([
    ...result.map((r: any) => r.name).filter(Boolean),
    ...taskLists.map((t: any) => t.listName || t.list_name).filter(Boolean),
  ]);

  return [...allNames].sort();
}
