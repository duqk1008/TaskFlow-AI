/**
 * TaskFlow — Project Service (sql.js)
 */

import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';
import type { PortfolioStatus } from '../../shared/types/common';

export async function listProjects(filters?: { portfolioId?: string; status?: PortfolioStatus }): Promise<any[]> {
  const db = getDb();
  const conditions: string[] = [];
  const params: any[] = [];
  if (filters?.portfolioId) { conditions.push('portfolio_id = ?'); params.push(filters.portfolioId); }
  if (filters?.status) { conditions.push('status = ?'); params.push(filters.status); }
  const sql = conditions.length > 0 ? `SELECT * FROM projects WHERE ${conditions.join(' AND ')}` : 'SELECT * FROM projects';
  return await db.prepare(sql).all(...params);
}

export async function getProject(id: string): Promise<any> {
  const db = getDb();
  const p = await db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!p) throw new Error('项目不存在');
  return p;
}

export async function createProject(data: {
  portfolioId: string; name: string; system: string; description?: string;
  manager: string; status?: PortfolioStatus; plannedStartDate?: string; plannedEndDate?: string;
}): Promise<any> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = uuidv4();
  await db.prepare(`
    INSERT INTO projects (id, portfolio_id, name, system, description, manager, status, planned_start_date, planned_end_date, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, data.portfolioId, data.name, data.system, data.description || null,
    data.manager, data.status || 'PLANNING', data.plannedStartDate || null, data.plannedEndDate || null, now, now);
  return await db.prepare('SELECT * FROM projects WHERE id = ?').get(id)!;
}

export async function updateProject(id: string, data: {
  name?: string; system?: string; description?: string; manager?: string;
  status?: PortfolioStatus; plannedStartDate?: string; plannedEndDate?: string;
}): Promise<any> {
  const db = getDb();
  if (!await db.prepare('SELECT id FROM projects WHERE id = ?').get(id)) throw new Error('项目不存在');
  const sets: string[] = ['updated_at = ?'];
  const params: any[] = [new Date().toISOString()];
  if (data.name !== undefined) { sets.push('name = ?'); params.push(data.name); }
  if (data.system !== undefined) { sets.push('system = ?'); params.push(data.system); }
  if (data.description !== undefined) { sets.push('description = ?'); params.push(data.description); }
  if (data.manager !== undefined) { sets.push('manager = ?'); params.push(data.manager); }
  if (data.status !== undefined) { sets.push('status = ?'); params.push(data.status); }
  if (data.plannedStartDate !== undefined) { sets.push('planned_start_date = ?'); params.push(data.plannedStartDate); }
  if (data.plannedEndDate !== undefined) { sets.push('planned_end_date = ?'); params.push(data.plannedEndDate); }
  params.push(id);
  await db.prepare(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return await db.prepare('SELECT * FROM projects WHERE id = ?').get(id)!;
}

export async function deleteProject(id: string): Promise<void> {
  const db = getDb();
  if (!await db.prepare('SELECT id FROM projects WHERE id = ?').get(id)) throw new Error('项目不存在');
  await db.prepare('DELETE FROM projects WHERE id = ?').run(id);
}

export async function getProjectStats(id: string): Promise<{
  totalTasks: number; completedTasks: number; inProgressTasks: number; overdueTasks: number;
}> {
  const db = getDb();
  const projectTasks = await db.prepare('SELECT status, planned_start_date FROM tasks WHERE project_id = ?').all(id);
  const total = projectTasks.length;
  const completed = projectTasks.filter((t: any) => t.status === 'DEPLOYED' || t.status === 'CLOSED').length;
  const inProgress = projectTasks.filter((t: any) => !['NOT_STARTED', 'DEPLOYED', 'CLOSED', 'CANCELLED'].includes(t.status)).length;
  const now = new Date().toISOString().split('T')[0];
  const psd = (t: any) => t.plannedStartDate || t.planned_start_date;
  const overdue = projectTasks.filter((t: any) =>
    psd(t) && psd(t) < now && !['DEPLOYED', 'CLOSED', 'CANCELLED'].includes(t.status)
  ).length;
  return { totalTasks: total, completedTasks: completed, inProgressTasks: inProgress, overdueTasks: overdue };
}
