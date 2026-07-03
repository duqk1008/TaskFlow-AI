/**
 * TaskFlow — Dependency Service (sql.js)
 *
 * Supports 4 dependency types:
 *   FS (Finish-to-Start): 前置任务完成后，后续任务才能开始
 *   SS (Start-to-Start):  前置任务开始后，后续任务才能开始
 *   FF (Finish-to-Finish):  前置任务完成后，后续任务才能完成
 *   SF (Start-to-Finish):  前置任务开始后，后续任务才能完成
 *
 * Dependencies are soft constraints — users can override by removing the dependency.
 */

import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';
import type { DependencyType, TaskStatus } from '../../shared/types/common';

// ============================================================
// Status classification constants for dependency validation
// ============================================================

/** Statuses that count as "finished" for FS/FF validation */
const FINISHED_STATUSES: ReadonlySet<TaskStatus> = new Set<TaskStatus>([
  'DEPLOYED', 'CLOSED', 'COMPLETED', 'CANCELLED',
]);

/** Statuses that count as "started" for SS/SF validation */
const STARTED_STATUSES: ReadonlySet<TaskStatus> = new Set<TaskStatus>([
  'REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING',
  'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY',
  'DEPLOYED', 'CLOSED', 'CANCELLED', 'PROCESSING', 'COMPLETED',
]);

// ============================================================
// Dependency CRUD
// ============================================================

export async function listDependencies(taskId: string): Promise<any[]> {
  const db = getDb();
  return await db.prepare('SELECT * FROM task_dependencies WHERE predecessor_id = ? OR successor_id = ?').all(taskId, taskId);
}

export async function listPredecessors(taskId: string): Promise<any[]> {
  const db = getDb();
  return await db.prepare('SELECT * FROM task_dependencies WHERE successor_id = ?').all(taskId);
}

export async function listSuccessors(taskId: string): Promise<any[]> {
  const db = getDb();
  return await db.prepare('SELECT * FROM task_dependencies WHERE predecessor_id = ?').all(taskId);
}

export async function createDependency(data: {
  predecessorId: string; successorId: string; dependencyType?: DependencyType;
}): Promise<any> {
  const db = getDb();
  if (data.predecessorId === data.successorId) throw new Error('任务不能依赖自己');

  const existing = await db.prepare(
    'SELECT id FROM task_dependencies WHERE predecessor_id = ? AND successor_id = ?'
  ).get(data.predecessorId, data.successorId);
  if (existing) throw new Error('该依赖关系已存在');

  const cycleCheck = await detectCycle(data.predecessorId, data.successorId);
  if (cycleCheck.hasCycle) throw new Error(`添加此依赖会形成循环: ${cycleCheck.cyclePath?.join(' → ')}`);

  if ((await listPredecessors(data.successorId)).length >= 10) throw new Error('单个任务最多设置 10 个前置依赖');
  if ((await listSuccessors(data.predecessorId)).length >= 10) throw new Error('单个任务最多设置 10 个后续依赖');

  const now = new Date().toISOString();
  const newId = uuidv4();
  await db.prepare(
    'INSERT INTO task_dependencies (id, predecessor_id, successor_id, dependency_type, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(newId, data.predecessorId, data.successorId, data.dependencyType || 'FS', now);

  return { id: newId, predecessorId: data.predecessorId, successorId: data.successorId, dependencyType: data.dependencyType || 'FS', createdAt: now };
}

export async function deleteDependency(id: string): Promise<void> {
  const db = getDb();
  await db.prepare('DELETE FROM task_dependencies WHERE id = ?').run(id);
}

// ============================================================
// Cycle detection (DFS)
// ============================================================

export async function detectCycle(predecessorId: string, successorId: string): Promise<{ hasCycle: boolean; cyclePath?: string[] }> {
  const db = getDb();
  const allDeps: any[] = await db.prepare('SELECT * FROM task_dependencies').all();

  const adjacency: Record<string, string[]> = {};
  for (const dep of allDeps) {
    const predId = dep.predecessorId || dep.predecessor_id;
    const succId = dep.successorId || dep.successor_id;
    if (!adjacency[predId]) adjacency[predId] = [];
    adjacency[predId].push(succId);
  }

  const visited = new Set<string>();
  const path: string[] = [];

  function dfs(current: string): boolean {
    if (current === predecessorId) { path.push(current); return true; }
    if (visited.has(current)) return false;
    visited.add(current); path.push(current);
    const neighbors = adjacency[current] || [];
    for (const n of neighbors) if (dfs(n)) return true;
    path.pop(); return false;
  }

  const hasCycle = dfs(successorId);
  return { hasCycle, cyclePath: hasCycle ? [...path, predecessorId] : undefined };
}

// ============================================================
// Dependency constraint validation (FS/SS/FF/SF)
// ============================================================

/**
 * Validate whether a task is allowed to transition to the given status
 * based on its dependency constraints.
 *
 * Dependency type → validation rule:
 *   FS (Finish-to-Start):  Predecessor must be finished before successor can START
 *   SS (Start-to-Start):   Predecessor must have started before successor can START
 *   FF (Finish-to-Finish): Predecessor must be finished before successor can FINISH
 *   SF (Start-to-Finish):  Predecessor must have started before successor can FINISH
 *
 * @returns `{ allowed: true }` or `{ allowed: false, blockingTasks: [...] }`
 */
export async function validateStatusTransition(
  taskId: string,
  newStatus: TaskStatus,
): Promise<{
  allowed: boolean;
  blockingTasks?: Array<{
    id: string;
    demandCode: string;
    status: TaskStatus;
    dependencyType: string;
    description?: string;
  }>;
}> {
  const db = getDb();

  // Always allow cancellation regardless of dependencies
  if (newStatus === 'CANCELLED') return { allowed: true };

  // Fetch current task status
  const task = await db.prepare('SELECT status FROM tasks WHERE id = ?').get(taskId) as any;
  if (!task) throw new Error('任务不存在');
  const oldStatus: TaskStatus = task.status || task.Status || 'NOT_STARTED';

  // Skip if status is not actually changing
  if (oldStatus === newStatus) return { allowed: true };

  // Determine the transition type
  const wasIdle = oldStatus === 'NOT_STARTED' || oldStatus === 'PENDING';
  const becomingActive = wasIdle && !['NOT_STARTED', 'PENDING', 'CANCELLED'].includes(newStatus);
  const becomingFinished = ['DEPLOYED', 'CLOSED', 'COMPLETED'].includes(newStatus) && oldStatus !== newStatus;

  // Only validate if the transition is meaningful for dependencies
  if (!becomingActive && !becomingFinished) return { allowed: true };

  // Get all dependencies where this task is the successor (predecessors block this task)
  const deps = await db.prepare(`
    SELECT d.dependency_type, d.predecessor_id,
           t.demand_code AS pred_demand_code,
           t.status       AS pred_status,
           t.description  AS pred_description
    FROM task_dependencies d
    JOIN tasks t ON d.predecessor_id = t.id
    WHERE d.successor_id = ?
  `).all(taskId);

  if (deps.length === 0) return { allowed: true };

  const blockingTasks: Array<{
    id: string;
    demandCode: string;
    status: TaskStatus;
    dependencyType: string;
    description?: string;
  }> = [];

  for (const dep of deps) {
    const depType: string = dep.dependencyType || dep.dependency_type || 'FS';
    const predStatus: TaskStatus = dep.predStatus || dep.pred_status;

    if (becomingActive) {
      // FS: predecessor must be finished
      if (depType === 'FS' && !FINISHED_STATUSES.has(predStatus)) {
        blockingTasks.push({
          id: dep.predecessor_id,
          demandCode: dep.pred_demand_code,
          status: predStatus,
          dependencyType: 'FS',
          description: dep.pred_description,
        });
      }
      // SS: predecessor must have started
      if (depType === 'SS' && !STARTED_STATUSES.has(predStatus)) {
        blockingTasks.push({
          id: dep.predecessor_id,
          demandCode: dep.pred_demand_code,
          status: predStatus,
          dependencyType: 'SS',
          description: dep.pred_description,
        });
      }
    }

    if (becomingFinished) {
      // FF: predecessor must be finished
      if (depType === 'FF' && !FINISHED_STATUSES.has(predStatus)) {
        blockingTasks.push({
          id: dep.predecessor_id,
          demandCode: dep.pred_demand_code,
          status: predStatus,
          dependencyType: 'FF',
          description: dep.pred_description,
        });
      }
      // SF: predecessor must have started
      if (depType === 'SF' && !STARTED_STATUSES.has(predStatus)) {
        blockingTasks.push({
          id: dep.predecessor_id,
          demandCode: dep.pred_demand_code,
          status: predStatus,
          dependencyType: 'SF',
          description: dep.pred_description,
        });
      }
    }
  }

  if (blockingTasks.length > 0) {
    return { allowed: false, blockingTasks };
  }

  return { allowed: true };
}
