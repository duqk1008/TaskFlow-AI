/**
 * TaskFlow — Import Service (sql.js)
 *
 * Handles Excel import of tasks.
 * Supports 19-column template (A-S) used in production.
 */

import * as XLSX from 'xlsx';
import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';
import type { DemandType, Priority, TaskStatus } from '../../shared/types/common';

interface ImportRow {
  system: string; module: string; demandType: string; demandCode: string; priority: string;
  proposer: string; description: string; plannedStartDate: string;
  reqEvalDate?: string; solutionWriteDate?: string; solutionReviewDate?: string;
  devDate?: string; testDate?: string; deployDate?: string;
  businessContact?: string; businessConsultant?: string;
  developer: string; status?: string; actualHours?: number; estimatedHours?: number;
}

const DEMAND_TYPE_MAP: Record<string, DemandType> = {
  '新功能': 'NEW_FEATURE', '新增功能': 'NEW_FEATURE', '功能优化': 'OPTIMIZATION',
  '业务需求': 'NEW_FEATURE', '业务规则': 'NEW_FEATURE',
  '接口开发': 'NEW_FEATURE', '系统优化': 'OPTIMIZATION', '系统推广': 'NEW_FEATURE',
  '优化': 'OPTIMIZATION', '流程优化': 'OPTIMIZATION', '权限优化': 'OPTIMIZATION',
  '缺陷修复': 'BUG_FIX', '数据修复': 'DATA_FIX', '数据治理': 'NEW_FEATURE',
  '配置变更': 'CONFIG_CHANGE',
};

// Priority: handle both "P0-紧急" and "紧急" formats
function parsePriority(raw: string): Priority {
  const trimmed = raw.trim();
  // "P0-紧急" → extract "P0"
  const prefix = trimmed.match(/^(P[0-3])/i);
  if (prefix) return prefix[1].toUpperCase() as Priority;
  // "紧急" → P0
  if (trimmed.includes('紧急') || trimmed === 'P0') return 'P0';
  if (trimmed.includes('高') || trimmed === 'P1') return 'P1';
  if (trimmed.includes('中') || trimmed === 'P2') return 'P2';
  if (trimmed.includes('低') || trimmed === 'P3') return 'P3';
  return 'P2';
}

// Status mapping — expanded
const STATUS_MAP: Record<string, TaskStatus> = {
  '待处理': 'PENDING', '待启动': 'NOT_STARTED', '未启动': 'NOT_STARTED', '未处理': 'NOT_STARTED',
  '需求评估中': 'REQ_EVALUATING', '需求评估': 'REQ_EVALUATING', '评估中': 'REQ_EVALUATING',
  '方案编写中': 'SOLUTION_WRITING', '方案编写': 'SOLUTION_WRITING',
  '方案评审中': 'SOLUTION_REVIEWING', '方案评审': 'SOLUTION_REVIEWING',
  '开发中': 'DEVELOPING', '开发': 'DEVELOPING',
  '进行中': 'DEVELOPING', '实现中': 'DEVELOPING', '处理中': 'PROCESSING',
  '测试中': 'TESTING', '测试': 'TESTING',
  '待上线': 'READY_TO_DEPLOY',
  '已完成': 'COMPLETED', '已上线': 'DEPLOYED', '已关闭': 'CLOSED', '已取消': 'CANCELLED',
};

// Parse "耗时" column — handles "29个工作日", "29人天", "8h", "29.5" etc.
function parseHours(raw: string | number): number {
  if (typeof raw === 'number') return raw > 100 ? Math.round(raw / 8) : raw; // if >100, might be raw hours
  if (!raw) return 0;
  const s = String(raw).trim();
  // "29个工作日" → 29 * 8 = 232 hours
  const workDay = s.match(/^(\d+\.?\d*)\s*个工作日/);
  if (workDay) return Math.round(parseFloat(workDay[1]) * 8);
  // "29人天" → 29 * 8 = 232 hours
  const manDay = s.match(/^(\d+\.?\d*)\s*人天/);
  if (manDay) return Math.round(parseFloat(manDay[1]) * 8);
  // "29天" → 29 * 8
  const day = s.match(/^(\d+\.?\d*)\s*天/);
  if (day) return Math.round(parseFloat(day[1]) * 8);
  // "8h" or "8" → 8
  const hours = s.match(/^(\d+\.?\d*)/);
  if (hours) return parseFloat(hours[1]);
  return 0;
}

export async function importFromExcel(filePath: string, projectId: string, operator: string): Promise<{
  imported: number; skipped: number; errors: string[];
}> {
  const db = getDb();

  // Verify project exists
  const project = await db.prepare('SELECT id, name FROM projects WHERE id = ?').get(projectId);
  if (!project) throw new Error(`项目不存在: ${projectId}`);

  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rawData = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 });

  if (rawData.length < 2) throw new Error('Excel 文件为空或只有表头');

  const headerRow = rawData[0];
  const rows = rawData.slice(1);
  const errors: string[] = [];
  let imported = 0;
  let skipped = 0;

  console.log(`[Import] File: ${filePath}, Project: ${projectId}, Rows: ${rows.length}`);
  console.log(`[Import] Header:`, headerRow);

  // sql.js handles each run() as its own transaction — use BEGIN for explicit txn
  await db.exec('BEGIN');

  try {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      // Skip entirely empty rows
      if (!row || row.every((c: any) => !c || String(c).trim() === '')) continue;

      try {
        // Map Excel columns (0-18) to ImportRow
        const system = String(row[0] || '').trim();
        const module = String(row[1] || '').trim();
        const demandTypeRaw = String(row[2] || '').trim();
        const demandCode = String(row[3] || '').trim();
        const priorityRaw = String(row[4] || '').trim();
        const proposer = String(row[5] || '').trim();
        const description = String(row[6] || '').trim();
        const plannedStartDate = String(row[7] || '').trim();
        // Col 8-13: phase dates
        const reqEvalDate = row[8] ? String(row[8]).trim() : undefined;
        const solutionWriteDate = row[9] ? String(row[9]).trim() : undefined;
        const solutionReviewDate = row[10] ? String(row[10]).trim() : undefined;
        const devDate = row[11] ? String(row[11]).trim() : undefined;
        const testDate = row[12] ? String(row[12]).trim() : undefined;
        const deployDate = row[13] ? String(row[13]).trim() : undefined;
        // Col 14-17: contacts
        const businessContact = row[14] ? String(row[14]).trim() : undefined;
        const businessConsultant = row[15] ? String(row[15]).trim() : undefined;
        const developer = String(row[16] || '').trim();
        // Col 17: status
        const statusRaw = row[17] ? String(row[17]).trim() : undefined;
        // Col 18: 耗时 (person-days or hours)
        const actualHours = row[18] !== undefined && row[18] !== null && String(row[18]).trim() !== ''
          ? parseHours(row[18]) : 0;

        // Validate required fields
        const missing: string[] = [];
        if (!system) missing.push('所属系统');
        if (!module) missing.push('功能模块');
        if (!demandTypeRaw) missing.push('需求类型');
        if (!demandCode) missing.push('需求编码');
        if (!priorityRaw) missing.push('需求优先级');
        if (!proposer) missing.push('需求提出人');
        if (!description) missing.push('需求描述');
        if (!plannedStartDate) missing.push('计划开始时间');
        if (!developer) missing.push('开发负责人');

        if (missing.length > 0) {
          errors.push(`第 ${rowNum} 行: 缺少必填字段 [${missing.join(', ')}]`);
          skipped++;
          continue;
        }

        // Check for duplicate demand code
        const existing = await db.prepare('SELECT id FROM tasks WHERE demand_code = ?').get(demandCode);
        if (existing) {
          skipped++;
          errors.push(`第 ${rowNum} 行: 需求编码 "${demandCode}" 已存在，跳过`);
          continue;
        }

        // Parse mapped values
        const demandType = DEMAND_TYPE_MAP[demandTypeRaw] || 'NEW_FEATURE';
        const priority = parsePriority(priorityRaw);
        const status = statusRaw ? (STATUS_MAP[statusRaw] || 'NOT_STARTED') : 'NOT_STARTED';

        const now = new Date().toISOString();
        const taskId = uuidv4();

        await db.prepare(`
          INSERT INTO tasks (id, project_id, system, module, demand_type, demand_code, priority, proposer, description,
            planned_start_date, business_contact, business_consultant, developer, status, actual_hours, estimated_hours,
            actual_hours_manually_set, notes, tags, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          taskId, projectId, system, module, demandType, demandCode,
          priority, proposer, description, plannedStartDate,
          businessContact || null, businessConsultant || null, developer,
          status, actualHours, null,
          actualHours > 0 ? 1 : 0, null, '[]', now, now,
        );

        // Create phases
        const phaseDates: Record<string, string | undefined> = {
          reqEval: reqEvalDate, solutionWrite: solutionWriteDate,
          solutionReview: solutionReviewDate, development: devDate,
          testing: testDate, deployment: deployDate,
        };
        const phaseNames = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];
        const insPhase = db.prepare(
          'INSERT INTO task_phases (id, task_id, phase, planned_date, actual_date, conclusion) VALUES (?, ?, ?, ?, ?, ?)'
        );
        for (const pn of phaseNames) {
          const pd = phaseDates[pn];
          await insPhase.run(uuidv4(), taskId, pn, pd || null, pd || null, pd ? `${pn}阶段完成` : null);
        }

        // Record operation history
        await db.prepare(
          'INSERT INTO operation_history (id, task_id, operation_type, operator, operated_at, notes) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(uuidv4(), taskId, 'CREATE', operator, now, `通过 Excel 导入创建（导入时间: ${now}）`);

        imported++;
      } catch (rowError: any) {
        errors.push(`第 ${rowNum} 行: ${rowError.message}`);
        skipped++;
      }
    }

    await db.exec('COMMIT');
    console.log(`[Import] ✅ Done — imported: ${imported}, skipped: ${skipped}, errors: ${errors.length}`);
  } catch (txError) {
    try { await db.exec('ROLLBACK'); } catch (_) { /* best-effort rollback during error handling */ }
    console.error('[Import] ❌ Transaction failed:', txError);
    throw txError;
  }

  return { imported, skipped, errors };
}
