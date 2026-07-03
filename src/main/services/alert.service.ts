/**
 * TaskFlow — Alert Service (sql.js)
 */

import { getDb } from '../database';
import type { AlertLevel, TaskStatus, Priority } from '../../shared/types/common';

const COMPLETED_STATUSES: TaskStatus[] = ['DEPLOYED', 'CLOSED', 'CANCELLED', 'COMPLETED'];

export function computeAlertLevel(plannedDate: string | null | undefined, status: TaskStatus, today?: string): AlertLevel {
  if (!plannedDate) return 'NORMAL';
  if (COMPLETED_STATUSES.includes(status)) return 'NORMAL';

  const now = today || new Date().toISOString().slice(0, 10);
  const planned = plannedDate.slice(0, 10);

  if (now <= planned) {
    const daysUntil = Math.ceil((new Date(planned).getTime() - new Date(now).getTime()) / (1000 * 60 * 60 * 24));
    return daysUntil <= 3 ? 'WARNING' : 'NORMAL';
  } else {
    const daysOverdue = Math.ceil((new Date(now).getTime() - new Date(planned).getTime()) / (1000 * 60 * 60 * 24));
    return daysOverdue > 7 ? 'SEVERE_OVERDUE' : 'OVERDUE';
  }
}

export interface TaskAlertInfo {
  taskId: string; demandCode: string; description: string; developer: string;
  priority: Priority; status: TaskStatus; projectId: string; plannedStartDate: string;
  overallAlert: AlertLevel; phaseAlerts: PhaseAlertInfo[]; daysOverdue: number;
  estimatedHours: number | null; actualHours: number;
}

export interface PhaseAlertInfo {
  phase: string; phaseLabel: string; plannedDate: string | null;
  alertLevel: AlertLevel; daysOverdue: number;
}

const PHASE_LABELS: Record<string, string> = {
  reqEval: '需求评估', solutionWrite: '方案编写', solutionReview: '方案评审',
  development: '开发', testing: '测试', deployment: '上线',
};

async function batchLoadPhases(taskIds: string[]): Promise<Map<string, any[]>> {
  const db = getDb();
  const result = new Map<string, any[]>();
  if (taskIds.length === 0) return result;
  for (const id of taskIds) result.set(id, []);

  const placeholders = taskIds.map(() => '?').join(',');
  const allPhases = await db.prepare(`SELECT * FROM task_phases WHERE task_id IN (${placeholders})`).all(...taskIds);

  for (const p of allPhases) {
    const taskId = p.taskId || p.task_id;
    if (!result.has(taskId)) result.set(taskId, []);
    result.get(taskId)!.push(p);
  }
  return result;
}

function buildTaskAlert(task: any, phases: any[]): TaskAlertInfo {
  const phaseAlerts: PhaseAlertInfo[] = phases.map((p: any) => {
    const plannedDate = p.plannedDate || p.planned_date;
    const level = computeAlertLevel(plannedDate, task.status as TaskStatus);
    const daysOverdue = plannedDate && !COMPLETED_STATUSES.includes(task.status as TaskStatus)
      ? Math.max(0, Math.ceil((new Date().getTime() - new Date(plannedDate).getTime()) / (1000 * 60 * 60 * 24)))
      : 0;
    return { phase: p.phase, phaseLabel: PHASE_LABELS[p.phase] || p.phase, plannedDate, alertLevel: level, daysOverdue: level === 'OVERDUE' || level === 'SEVERE_OVERDUE' ? daysOverdue : 0 };
  });

  const tpsd = task.plannedStartDate || task.planned_start_date;
  const startAlert = computeAlertLevel(tpsd, task.status as TaskStatus);
  let overallAlert: AlertLevel = startAlert;
  const order: Record<AlertLevel, number> = { SEVERE_OVERDUE: 3, OVERDUE: 2, WARNING: 1, NORMAL: 0 };
  for (const pa of phaseAlerts) { if (order[pa.alertLevel] > order[overallAlert]) overallAlert = pa.alertLevel; }

  let daysOverdue = 0;
  if (!COMPLETED_STATUSES.includes(task.status as TaskStatus)) {
    daysOverdue = tpsd ? Math.max(0, Math.ceil((new Date().getTime() - new Date(tpsd).getTime()) / (1000 * 60 * 60 * 24))) : 0;
  }

  return {
    taskId: task.id, demandCode: task.demandCode || task.demand_code, description: task.description,
    developer: task.developer, priority: task.priority as Priority, status: task.status as TaskStatus,
    projectId: task.projectId || task.project_id, plannedStartDate: tpsd,
    overallAlert, phaseAlerts, daysOverdue, estimatedHours: task.estimatedHours || task.estimated_hours, actualHours: task.actualHours || task.actual_hours,
  };
}

export async function getAlerts(projectId?: string): Promise<TaskAlertInfo[]> {
  const db = getDb();
  const allTasks = await db.prepare('SELECT * FROM tasks').all();
  const filtered = projectId ? allTasks.filter((t: any) => (t.projectId || (t.projectId || t.project_id)) === projectId) : allTasks;

  const phasesByTask = await batchLoadPhases(allTasks.map((t: any) => t.id));
  return filtered
    .map((task: any) => buildTaskAlert(task, phasesByTask.get(task.id) || []))
    .filter((info: TaskAlertInfo) => info.overallAlert !== 'NORMAL')
    .sort((a: TaskAlertInfo, b: TaskAlertInfo) => {
      const o: Record<AlertLevel, number> = { SEVERE_OVERDUE: 3, OVERDUE: 2, WARNING: 1, NORMAL: 0 };
      return o[b.overallAlert] - o[a.overallAlert];
    });
}

export async function getAlertSummary(projectId?: string): Promise<{ total: number; warning: number; overdue: number; severeOverdue: number }> {
  const db = getDb();
  const allTasks = await db.prepare('SELECT * FROM tasks').all();
  const filtered = projectId ? allTasks.filter((t: any) => (t.projectId || t.project_id) === projectId) : allTasks;

  const phasesByTask = await batchLoadPhases(allTasks.map((t: any) => t.id));
  let warning = 0, overdue = 0, severeOverdue = 0;

  for (const task of allTasks) {
    const info = buildTaskAlert(task, phasesByTask.get((task as any).id) || []);
    switch (info.overallAlert) {
      case 'WARNING': warning++; break;
      case 'OVERDUE': overdue++; break;
      case 'SEVERE_OVERDUE': severeOverdue++; break;
    }
  }

  return { total: warning + overdue + severeOverdue, warning, overdue, severeOverdue };
}
