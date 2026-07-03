/**
 * TaskFlow — Statistics Service (sql.js)
 */

import { getDb } from '../database';
import type { TaskStatus } from '../../shared/types/common';
import { TASK_STATUS_LABELS as STATUS_LABELS, PRIORITY_LABELS, PRIORITY_COLORS, STATUS_COLORS, PHASE_LABELS } from '../../shared/types/common';
import { computeAlertLevel, getAlertSummary } from './alert.service';

async function loadAllPhasesForTasks(taskIds: string[]): Promise<Map<string, any[]>> {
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

export interface DashboardStats {
  totalTasks: number; inProgress: number; overdue: number; completed: number; completedRate: number;
  byStatus: Record<string, number>; byPriority: Record<string, number>; recentActivities: any[];
  alertSummary: { total: number; warning: number; overdue: number; severeOverdue: number }; todayDue: number;
  weekDue: number; monthDue: number;
}

export interface ChartData {
  statusDistribution: Array<{ status: string; label: string; count: number; color: string }>;
  priorityDistribution: Array<{ priority: string; label: string; count: number; color: string }>;
  ganttData: Array<{ taskId: string; demandCode: string; developer: string; phases: Array<{ phase: string; label: string; startDate: string | null; endDate: string | null; color: string }> }>;
  effortAnalysis: Array<{ phase: string; label: string; avgHours: number; taskCount: number }>;
  burndownData: Array<{ date: string; remaining: number }>;
}

const PHASE_COLORS: Record<string, string> = { reqEval: '#91caff', solutionWrite: '#4096ff', solutionReview: '#1677ff', development: '#faad14', testing: '#fa8c16', deployment: '#52c41a' };

export async function getDashboardStats(projectId?: string): Promise<DashboardStats> {
  const db = getDb();
  let allTasks = await db.prepare('SELECT * FROM tasks').all();
  if (projectId) allTasks = allTasks.filter((t: any) => (t.projectId || t.project_id) === projectId);

  const totalTasks = allTasks.length;
  const activeStatuses: TaskStatus[] = ['REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING', 'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY', 'PROCESSING'];
  const completedStatuses: TaskStatus[] = ['DEPLOYED', 'CLOSED', 'COMPLETED'];
  const inProgress = allTasks.filter((t: any) => activeStatuses.includes(t.status as TaskStatus)).length;
  const completed = allTasks.filter((t: any) => completedStatuses.includes(t.status as TaskStatus)).length;
  const completedRate = totalTasks > 0 ? Math.round((completed / totalTasks) * 100) : 0;

  let overdue = 0;
  const today = new Date().toISOString().slice(0, 10);
  for (const task of allTasks) {
    const level = computeAlertLevel((task as any).plannedStartDate || (task as any).planned_start_date, (task as any).status as TaskStatus, today);
    if (level === 'OVERDUE' || level === 'SEVERE_OVERDUE') overdue++;
  }

  const todayPhases = await loadAllPhasesForTasks(allTasks.map((t: any) => t.id));
  const todayDue = allTasks.filter((t: any) => {
    if (['DEPLOYED', 'CLOSED', 'CANCELLED'].includes(t.status)) return false;
    const phases = todayPhases.get(t.id) || [];
    return phases.some((p: any) => {
      const pd = p.plannedDate || p.planned_date;
      return pd?.slice(0, 10) === today;
    });
  }).length;

  // Week due: phases with planned date within this week (Mon-Sun)
  const now = new Date();
  const dayOfWeek = now.getDay();
  const weekStart = new Date(now); weekStart.setDate(now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1)); weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart); weekEnd.setDate(weekStart.getDate() + 6); weekEnd.setHours(23, 59, 59, 999);
  const weekStartStr = weekStart.toISOString().slice(0, 10);
  const weekEndStr = weekEnd.toISOString().slice(0, 10);
  const weekDue = allTasks.filter((t: any) => {
    if (['DEPLOYED', 'CLOSED', 'CANCELLED'].includes(t.status)) return false;
    const phases = todayPhases.get(t.id) || [];
    return phases.some((p: any) => {
      const pd = (p.plannedDate || p.planned_date || '').slice(0, 10);
      return pd >= weekStartStr && pd <= weekEndStr;
    });
  }).length;

  // Month due: phases with planned date within this month
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthEnd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const monthDue = allTasks.filter((t: any) => {
    if (['DEPLOYED', 'CLOSED', 'CANCELLED'].includes(t.status)) return false;
    const phases = todayPhases.get(t.id) || [];
    return phases.some((p: any) => {
      const pd = (p.plannedDate || p.planned_date || '').slice(0, 10);
      return pd >= monthStart && pd <= monthEnd;
    });
  }).length;

  const byStatus: Record<string, number> = {};
  for (const task of allTasks) { byStatus[(task as any).status] = (byStatus[(task as any).status] || 0) + 1; }
  const byPriority: Record<string, number> = {};
  for (const task of allTasks) { byPriority[(task as any).priority] = (byPriority[(task as any).priority] || 0) + 1; }

  const recentActivities = await db.prepare('SELECT * FROM operation_history ORDER BY operated_at DESC LIMIT 20').all();
  const alertSummary = await getAlertSummary(projectId);

  return { totalTasks, inProgress, overdue, completed, completedRate, byStatus, byPriority, recentActivities, alertSummary, todayDue, weekDue, monthDue };
}

export async function getChartData(projectId?: string, taskId?: string): Promise<ChartData> {
  const db = getDb();
  let allTasks = await db.prepare('SELECT * FROM tasks').all();
  if (projectId) allTasks = allTasks.filter((t: any) => (t.projectId || t.project_id) === projectId);
  if (taskId) allTasks = allTasks.filter((t: any) => t.id === taskId);

  const statusCount: Record<string, number> = {};
  for (const t of allTasks) { const s = (t as any).status; statusCount[s] = (statusCount[s] || 0) + 1; }
  const labelMap = STATUS_LABELS as Record<string, string>;
  const colorMap = STATUS_COLORS as Record<string, string>;
  const statusDistribution = Object.entries(statusCount).map(([status, count]) => ({ status, label: labelMap[status] || status, count, color: colorMap[status] || '#d9d9d9' }));

  const priorityCount: Record<string, number> = {};
  for (const t of allTasks) { const p = (t as any).priority; priorityCount[p] = (priorityCount[p] || 0) + 1; }
  const pLabelMap = PRIORITY_LABELS as Record<string, string>;
  const pColorMap = PRIORITY_COLORS as Record<string, string>;
  const priorityDistribution = Object.entries(priorityCount).map(([priority, count]) => ({ priority, label: pLabelMap[priority] || priority, count, color: pColorMap[priority] || '#d9d9d9' }));

  const sortedTasks = [...allTasks].sort((a: any, b: any) => (a.plannedStartDate || a.planned_start_date || '').localeCompare(b.plannedStartDate || b.planned_start_date || '')).slice(0, 50);
  const ganttPhaseMap = await loadAllPhasesForTasks(sortedTasks.map((t: any) => t.id));
  const ganttData = sortedTasks.map((task: any) => ({
    taskId: task.id, demandCode: task.demandCode || task.demand_code, developer: task.developer,
    phases: (ganttPhaseMap.get(task.id) || []).map((p: any) => ({
      phase: p.phase, label: PHASE_LABELS[p.phase] || p.phase,
      startDate: p.plannedDate || p.planned_date || p.actualDate || p.actual_date || task.plannedStartDate || task.planned_start_date,
      endDate: p.actualDate || p.actual_date || p.plannedDate || p.planned_date || null, color: PHASE_COLORS[p.phase] || '#d9d9d9',
    })),
  }));

  const allPhaseMap = await loadAllPhasesForTasks(allTasks.map((t: any) => t.id));
  const phaseEffort: Record<string, { total: number; count: number }> = {};
  for (const task of allTasks) {
    if ((task as any).actualHours > 0) {
      const phases = allPhaseMap.get((task as any).id) || [];
      const completedPhases = phases.filter((p: any) => p.actualDate || p.actual_date);
      if (completedPhases.length > 0) {
        const hoursPerPhase = (task as any).actualHours / completedPhases.length;
        for (const p of completedPhases) {
          if (!phaseEffort[p.phase]) phaseEffort[p.phase] = { total: 0, count: 0 };
          phaseEffort[p.phase].total += hoursPerPhase;
          phaseEffort[p.phase].count++;
        }
      }
    }
  }
  const effortAnalysis = Object.entries(phaseEffort).map(([phase, data]) => ({ phase, label: PHASE_LABELS[phase] || phase, avgHours: Math.round((data.total / data.count) * 10) / 10, taskCount: data.count }));

  const thirtyDaysAgo = new Date(); thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const burndownData: Array<{ date: string; remaining: number }> = [];
  let remaining = allTasks.filter((t: any) => !['DEPLOYED', 'CLOSED', 'CANCELLED'].includes(t.status)).length;
  for (let i = 29; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const completedOnDate = allTasks.filter((t: any) => {
      if (!['DEPLOYED', 'CLOSED'].includes(t.status)) return false;
      const updatedAt = (t as any).updatedAt || (t as any).updated_at;
      return updatedAt?.slice(0, 10) === dateStr;
    }).length;
    remaining = Math.max(0, remaining - completedOnDate);
    burndownData.push({ date: dateStr, remaining: remaining + completedOnDate });
  }

  return { statusDistribution, priorityDistribution, ganttData, effortAnalysis, burndownData };
}
