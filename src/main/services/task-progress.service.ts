/**
 * TaskFlow — Task Progress Service
 *
 * Stores weekly progress and next-week plan per task.
 * Each save creates a NEW record (append-only, no overwrite).
 * Weekly report reads the latest record per task for the selected week.
 */

import { getDb } from '../database';

function generateId(): string {
  return `tp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Get ISO week start (Monday) and end (Sunday) for a given date */
function getWeekRange(dateStr?: string): { weekStart: string; weekEnd: string } {
  const d = dateStr ? new Date(dateStr) : new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
  const monday = new Date(d);
  monday.setDate(diff);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    weekStart: monday.toISOString().slice(0, 10),
    weekEnd: sunday.toISOString().slice(0, 10),
  };
}

/**
 * List all progress records for a task (newest first)
 */
export async function listProgress(taskId: string): Promise<any[]> {
  const db = getDb();
  const rows = await db.prepare(
    'SELECT * FROM task_progress WHERE task_id = ? ORDER BY created_at DESC'
  ).all(taskId);
  return rows.map((r: any) => ({
    id: r.id,
    taskId: r.task_id,
    weekStart: r.week_start,
    weekEnd: r.week_end,
    progress: r.progress || '',
    plan: r.plan || '',
    operator: r.operator,
    createdAt: r.created_at,
  }));
}

/**
 * Save progress — always creates a NEW record (append-only).
 * If the current week already has a record, it creates an updated record.
 */
export async function saveProgress(data: {
  taskId: string;
  progress?: string;
  plan?: string;
  operator?: string;
}): Promise<any> {
  const db = getDb();
  const id = generateId();
  const now = new Date().toISOString();
  const { weekStart, weekEnd } = getWeekRange();

  await db.prepare(
    `INSERT INTO task_progress (id, task_id, week_start, week_end, progress, plan, operator, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, data.taskId, weekStart, weekEnd, data.progress || '', data.plan || '', data.operator || null, now);

  return {
    id,
    taskId: data.taskId,
    weekStart,
    weekEnd,
    progress: data.progress || '',
    plan: data.plan || '',
    operator: data.operator || null,
    createdAt: now,
  };
}

/**
 * Get latest progress for a task — finds any record whose week overlaps the given date range.
 * This handles both exact week matches and arbitrary date ranges (e.g., a full month).
 */
export async function getLatestProgressForWeek(
  taskId: string,
  startDate: string,
  endDate: string
): Promise<{ progress: string; plan: string } | null> {
  const db = getDb();
  // Overlap: stored week_start <= endDate AND stored week_end >= startDate
  const row = await db.prepare(
    `SELECT * FROM task_progress WHERE task_id = ? AND week_start <= ? AND week_end >= ?
     ORDER BY created_at DESC LIMIT 1`
  ).get(taskId, endDate, startDate) as any;
  if (!row) return null;
  return { progress: row.progress || '', plan: row.plan || '' };
}
