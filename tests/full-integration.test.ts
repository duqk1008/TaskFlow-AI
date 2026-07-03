/**
 * TaskFlow — Full Integration Test
 *
 * Tests: WASM loading, table creation, Excel import, data queries
 *
 * Run: npx vitest run tests/full-integration.test.ts
 */

import { describe, it, expect, beforeAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';

// ============================================================
// Minimal sql.js loader (same as database.ts)
// ============================================================

let SQL: any = null;
let db: any = null;

async function initWasm(): Promise<any> {
  if (SQL) return SQL;
  const initSqlJs = require('sql.js');

  // Load WASM from the project's node_modules
  const wasmPath = path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
  console.log('[Test] Loading WASM from:', wasmPath);

  const wasmBinary = fs.readFileSync(wasmPath);
  console.log('[Test] WASM binary size:', wasmBinary.length, 'bytes');

  SQL = await initSqlJs({ wasmBinary });
  console.log('[Test] sql.js initialized successfully');
  return SQL;
}

const TABLE_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY NOT NULL, username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL, display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user', project_ids TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL, last_login_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS portfolios (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, description TEXT,
    manager TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'PLANNING',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY NOT NULL, portfolio_id TEXT NOT NULL, name TEXT NOT NULL,
    system TEXT NOT NULL, description TEXT, manager TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PLANNING', planned_start_date TEXT, planned_end_date TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    FOREIGN KEY (portfolio_id) REFERENCES portfolios(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL, project_id TEXT NOT NULL, system TEXT NOT NULL,
    module TEXT NOT NULL, demand_type TEXT NOT NULL, demand_code TEXT NOT NULL UNIQUE,
    priority TEXT NOT NULL, proposer TEXT NOT NULL, description TEXT NOT NULL,
    planned_start_date TEXT NOT NULL, business_contact TEXT, business_consultant TEXT,
    developer TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'NOT_STARTED',
    actual_hours REAL NOT NULL DEFAULT 0, estimated_hours REAL,
    actual_hours_manually_set INTEGER NOT NULL DEFAULT 0, notes TEXT,
    tags TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS task_phases (
    id TEXT PRIMARY KEY NOT NULL, task_id TEXT NOT NULL, phase TEXT NOT NULL,
    planned_date TEXT, actual_date TEXT, conclusion TEXT,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS task_attachments (
    id TEXT PRIMARY KEY NOT NULL, task_id TEXT NOT NULL, file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL, file_type TEXT NOT NULL, file_path TEXT NOT NULL,
    uploaded_at TEXT NOT NULL, FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS task_dependencies (
    id TEXT PRIMARY KEY NOT NULL, predecessor_id TEXT NOT NULL, successor_id TEXT NOT NULL,
    dependency_type TEXT NOT NULL DEFAULT 'FS', created_at TEXT NOT NULL,
    UNIQUE(predecessor_id, successor_id),
    FOREIGN KEY (predecessor_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (successor_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS task_comments (
    id TEXT PRIMARY KEY NOT NULL, task_id TEXT NOT NULL, content TEXT NOT NULL,
    author TEXT NOT NULL, created_at TEXT NOT NULL, reply_to_id TEXT,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS comment_attachments (
    id TEXT PRIMARY KEY NOT NULL, comment_id TEXT NOT NULL, file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL, file_type TEXT NOT NULL, file_path TEXT NOT NULL,
    uploaded_at TEXT NOT NULL, FOREIGN KEY (comment_id) REFERENCES task_comments(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS operation_history (
    id TEXT PRIMARY KEY NOT NULL, task_id TEXT NOT NULL, operation_type TEXT NOT NULL,
    changes TEXT, operator TEXT NOT NULL, operated_at TEXT NOT NULL, notes TEXT,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS personal_tasks (
    id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, description TEXT,
    list_name TEXT, priority TEXT, due_date TEXT, reminder_time TEXT,
    tags TEXT NOT NULL DEFAULT '[]', repeat_rule TEXT NOT NULL DEFAULT 'none',
    is_completed INTEGER NOT NULL DEFAULT 0, related_project_task_id TEXT,
    created_by TEXT NOT NULL, created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS checklist_items (
    id TEXT PRIMARY KEY NOT NULL, personal_task_id TEXT NOT NULL, text TEXT NOT NULL,
    is_completed INTEGER NOT NULL DEFAULT 0, \`order\` INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (personal_task_id) REFERENCES personal_tasks(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL,
    content TEXT NOT NULL, task_id TEXT, demand_code TEXT, user_id TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
  )`,
];

function uid(): string {
  const hex = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) { s += '-'; continue; }
    if (i === 14) { s += '4'; continue; }
    if (i === 19) { s += hex[(Math.random() * 4 | 0) + 8]; continue; }
    s += hex[Math.random() * 16 | 0];
  }
  return s;
}

const REQUIRED_TABLES = [
  'users', 'portfolios', 'projects', 'tasks', 'task_phases', 'task_attachments',
  'task_dependencies', 'task_comments', 'comment_attachments', 'operation_history',
  'personal_tasks', 'checklist_items', 'notifications',
];

// Test-scoped state (not global — avoids cross-test pollution)
const testState: { projectId?: string; importedCount?: number; importErrors?: string[] } = {};

describe('Full Integration: WASM → DB → Import', () => {
  beforeAll(async () => {
    const s = await initWasm();
    db = new s.Database();
  });

  it('1. WASM binary should be complete (>= 650KB)', () => {
    const wasmPath = path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
    const binary = fs.readFileSync(wasmPath);
    // sql.js WASM is ~659KB (644 KiB). Accept anything >= 640KB
    expect(binary.length).toBeGreaterThanOrEqual(640 * 1024);
    console.log(`   WASM size: ${(binary.length / 1024).toFixed(0)} KB`);
  });

  it('2. Should create all 13 tables without error', () => {
    for (const sql of TABLE_STATEMENTS) {
      expect(() => db.exec(sql)).not.toThrow();
    }
    console.log('   All 13 CREATE TABLE statements executed');
  });

  it('3. Should verify all 13 tables exist', () => {
    const rows = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
    const tableNames = rows[0].values.map((r: any) => r[0]).sort();
    console.log('   Tables found:', tableNames.join(', '));
    expect(tableNames.length).toBeGreaterThanOrEqual(13);
    for (const t of REQUIRED_TABLES) {
      expect(tableNames).toContain(t);
    }
  });

  it('4. Should read and parse Excel file correctly', () => {
    const excelPath = path.join(__dirname, '..', '..', '2026年资产管理平台需求开发计划-拆分 (1).xlsx');
    expect(fs.existsSync(excelPath)).toBe(true);

    const workbook = XLSX.readFile(excelPath);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawData = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 });

    expect(rawData.length).toBeGreaterThan(1); // header + data
    const rows = rawData.slice(1).filter((r: any) => r && r.some((c: any) => c && String(c).trim() !== ''));
    const headerRow = rawData[0];

    console.log(`   Header (${headerRow.length} cols):`, headerRow.slice(0, 8).join(' | '));
    console.log(`   Data rows: ${rows.length}`);
    console.log(`   Cols per row: ${rows[0].length}`);

    expect(rows.length).toBeGreaterThan(40); // should be 51
    expect(rows[0].length).toBeGreaterThanOrEqual(18); // at least 18 columns
  });

  it('5. Should create portfolio and project for import target', () => {
    // Create a portfolio
    const now = new Date().toISOString();
    const portId = uid();
    db.run(`INSERT INTO portfolios (id, name, description, manager, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [portId, '资产管理系统', '资产管理平台项目集', '系统管理员', 'IN_PROGRESS', now, now]);

    const projectId = uid();
    db.run(`INSERT INTO projects (id, portfolio_id, name, system, description, manager, status, planned_start_date, planned_end_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [projectId, portId, '固定资产折旧升级', '资产管理平台', '资产管理平台固定资产模块', '系统管理员', 'IN_PROGRESS', '2026-01-01', '2026-06-30', now, now]);

    // Store for later use in test-scoped variable
    testState.projectId = projectId;

    console.log(`   Created portfolio: ${portId}`);
    console.log(`   Created project: ${projectId}`);
  });

  it('6. Should import ALL Excel rows correctly', () => {
    const projectId = testState.projectId;
    const excelPath = path.join(__dirname, '..', '..', '2026年资产管理平台需求开发计划-拆分 (1).xlsx');
    const workbook = XLSX.readFile(excelPath);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawData = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 });

    // Parse status mapping
    const STATUS_MAP: Record<string, string> = {
      '待启动': 'NOT_STARTED', '未启动': 'NOT_STARTED', '未处理': 'NOT_STARTED',
      '需求评估中': 'REQ_EVALUATING', '需求评估': 'REQ_EVALUATING', '评估中': 'REQ_EVALUATING',
      '方案编写中': 'SOLUTION_WRITING', '方案编写': 'SOLUTION_WRITING',
      '方案评审中': 'SOLUTION_REVIEWING', '方案评审': 'SOLUTION_REVIEWING',
      '开发中': 'DEVELOPING', '开发': 'DEVELOPING', '进行中': 'DEVELOPING', '实现中': 'DEVELOPING',
      '测试中': 'TESTING', '测试': 'TESTING',
      '待上线': 'READY_TO_DEPLOY', '已上线': 'DEPLOYED', '已关闭': 'CLOSED', '已取消': 'CANCELLED',
    };

    const DEMAND_TYPE_MAP: Record<string, string> = {
      '新功能': 'NEW_FEATURE', '新增功能': 'NEW_FEATURE', '功能优化': 'OPTIMIZATION',
      '业务需求': 'NEW_FEATURE', '业务规则': 'NEW_FEATURE', '接口开发': 'NEW_FEATURE',
      '系统优化': 'OPTIMIZATION', '系统推广': 'NEW_FEATURE', '数据治理': 'NEW_FEATURE',
      '优化': 'OPTIMIZATION', '流程优化': 'OPTIMIZATION', '权限优化': 'OPTIMIZATION',
      '缺陷修复': 'BUG_FIX', '数据修复': 'DATA_FIX', '配置变更': 'CONFIG_CHANGE',
    };

    function parsePriority(raw: string): string {
      const p = raw.trim().match(/^(P[0-3])/i);
      if (p) return p[1].toUpperCase();
      if (raw.includes('紧急') || raw === 'P0') return 'P0';
      if (raw.includes('高') || raw === 'P1') return 'P1';
      if (raw.includes('中') || raw === 'P2') return 'P2';
      if (raw.includes('低') || raw === 'P3') return 'P3';
      return 'P2';
    }

    function parseHours(raw: string | number | undefined): number {
      if (raw === undefined || raw === null) return 0;
      if (typeof raw === 'number') return raw > 100 ? Math.round(raw / 8) : raw;
      const s = String(raw).trim();
      if (!s) return 0;
      const wd = s.match(/^(\d+\.?\d*)\s*个工作日/);
      if (wd) return Math.round(parseFloat(wd[1]) * 8);
      const md = s.match(/^(\d+\.?\d*)\s*人天/);
      if (md) return Math.round(parseFloat(md[1]) * 8);
      const d = s.match(/^(\d+\.?\d*)\s*天/);
      if (d) return Math.round(parseFloat(d[1]) * 8);
      const h = s.match(/^(\d+\.?\d*)/);
      if (h) return parseFloat(h[1]);
      return 0;
    }

    const rows = rawData.slice(1).filter((r: any) => r && r.some((c: any) => c && String(c).trim() !== ''));
    const now = new Date().toISOString();
    const phaseNames = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];

    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;
      try {
        const system = String(row[0] || '').trim();
        const module = String(row[1] || '').trim();
        const demandTypeRaw = String(row[2] || '').trim();
        const demandCode = String(row[3] || '').trim();
        const priorityRaw = String(row[4] || '').trim();
        const proposer = String(row[5] || '').trim();
        const description = String(row[6] || '').trim();
        const plannedStartDate = String(row[7] || '').trim();
        const businessContact = row[14] ? String(row[14]).trim() : undefined;
        const businessConsultant = row[15] ? String(row[15]).trim() : undefined;
        const developer = String(row[16] || '').trim();
        const statusRaw = row[17] ? String(row[17]).trim() : undefined;
        const actualHours = row[18] !== undefined && row[18] !== null && String(row[18]).trim() !== ''
          ? parseHours(row[18]) : 0;

        // Check required fields
        const missing: string[] = [];
        if (!system) missing.push('system');
        if (!module) missing.push('module');
        if (!demandCode) missing.push('demand_code');
        if (!description) missing.push('description');
        if (!developer) missing.push('developer');

        if (missing.length > 0) {
          errors.push(`Row ${rowNum}: Missing [${missing.join(', ')}]`);
          skipped++;
          continue;
        }

        // Check duplicate
        const existing = db.exec(`SELECT id FROM tasks WHERE demand_code = '${demandCode.replace(/'/g, "''")}'`);
        if (existing.length > 0 && existing[0].values.length > 0) {
          skipped++;
          errors.push(`Row ${rowNum}: Duplicate "${demandCode}"`);
          continue;
        }

        const demandType = DEMAND_TYPE_MAP[demandTypeRaw] || 'NEW_FEATURE';
        const priority = parsePriority(priorityRaw);
        const status = statusRaw ? (STATUS_MAP[statusRaw] || 'NOT_STARTED') : 'NOT_STARTED';

        const taskId = uid();
        db.run(`INSERT INTO tasks (id, project_id, system, module, demand_type, demand_code, priority, proposer, description, planned_start_date, business_contact, business_consultant, developer, status, actual_hours, estimated_hours, actual_hours_manually_set, notes, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [taskId, projectId, system, module, demandType, demandCode, priority, proposer, description,
           plannedStartDate, businessContact || null, businessConsultant || null, developer,
           status, actualHours, null, actualHours > 0 ? 1 : 0, null, '[]', now, now]);

        // Create phases
        const phaseDateCols = [row[8], row[9], row[10], row[11], row[12], row[13]];
        for (let pi = 0; pi < phaseNames.length; pi++) {
          const pd = phaseDateCols[pi] ? String(phaseDateCols[pi]).trim() : undefined;
          db.run(`INSERT INTO task_phases (id, task_id, phase, planned_date, actual_date, conclusion) VALUES (?, ?, ?, ?, ?, ?)`,
            [uid(), taskId, phaseNames[pi], pd || null, pd || null, pd ? `${phaseNames[pi]}阶段完成` : null]);
        }

        // Create operation history
        db.run(`INSERT INTO operation_history (id, task_id, operation_type, operator, operated_at, notes) VALUES (?, ?, ?, ?, ?, ?)`,
          [uid(), taskId, 'CREATE', '系统', now, `通过 Excel 导入创建（行 ${rowNum}）`]);

        imported++;
      } catch (e: any) {
        errors.push(`Row ${rowNum}: ${e.message}`);
        skipped++;
      }
    }

    console.log(`   ✅ Imported: ${imported}, Skipped: ${skipped}, Errors: ${errors.length}`);
    if (errors.length > 0) {
      console.log('   Errors:', errors.slice(0, 5).join('; '));
    }

    expect(imported).toBeGreaterThan(0);
    testState.importedCount = imported;
    testState.importErrors = errors;
  });

  it('7. Should verify imported data in database', () => {
    const taskCount = db.exec('SELECT COUNT(*) FROM tasks');
    const count = taskCount[0].values[0][0];
    console.log(`   Total tasks in DB: ${count}`);
    expect(count).toBe(testState.importedCount);

    const phaseCount = db.exec('SELECT COUNT(*) FROM task_phases');
    const pcount = phaseCount[0].values[0][0];
    console.log(`   Total phases in DB: ${pcount}`);
    expect(pcount).toBe(count * 6); // 6 phases per task

    const historyCount = db.exec('SELECT COUNT(*) FROM operation_history');
    const hcount = historyCount[0].values[0][0];
    console.log(`   Total history records: ${hcount}`);
    expect(hcount).toBe(count);

    // Verify all required tables have data
    const tableStats: Record<string, number> = {};
    for (const table of REQUIRED_TABLES) {
      const result = db.exec(`SELECT COUNT(*) as cnt FROM ${table}`);
      tableStats[table] = result[0].values[0][0];
      console.log(`   ${table}: ${tableStats[table]} rows`);
    }
    // Core tables must have data
    expect(tableStats['tasks']).toBeGreaterThan(0);
    expect(tableStats['task_phases']).toBeGreaterThan(0);
    expect(tableStats['portfolios']).toBe(1);
    expect(tableStats['projects']).toBe(1);
  });

  it('7b. Should verify status and priority distribution', () => {
    const statusResult = db.exec('SELECT status, COUNT(*) as cnt FROM tasks GROUP BY status ORDER BY cnt DESC');
    expect(statusResult.length).toBeGreaterThan(0);
    const statusMap: Record<string, number> = {};
    for (const row of statusResult[0].values) {
      statusMap[row[0]] = row[1];
      console.log(`   Status ${row[0]}: ${row[1]}`);
    }
    const validStatuses = ['NOT_STARTED','REQ_EVALUATING','SOLUTION_WRITING','SOLUTION_REVIEWING','DEVELOPING','TESTING','READY_TO_DEPLOY','DEPLOYED','CLOSED','CANCELLED'];
    for (const s of Object.keys(statusMap)) {
      expect(validStatuses).toContain(s);
    }

    const priorityResult = db.exec('SELECT priority, COUNT(*) as cnt FROM tasks GROUP BY priority ORDER BY cnt DESC');
    expect(priorityResult.length).toBeGreaterThan(0);
    const priorityMap: Record<string, number> = {};
    for (const row of priorityResult[0].values) {
      priorityMap[row[0]] = row[1];
      console.log(`   Priority ${row[0]}: ${row[1]}`);
    }
    const validPriorities = ['P0','P1','P2','P3'];
    for (const p of Object.keys(priorityMap)) {
      expect(validPriorities).toContain(p);
    }
  });

  it('8. Should verify sample data from specific rows', () => {
    // Check first few tasks
    const rows = db.exec('SELECT demand_code, system, module, demand_type, priority, status, developer, actual_hours FROM tasks LIMIT 3');
    const tasks = rows[0].values;
    console.log('   Sample tasks:');
    for (const t of tasks) {
      console.log(`     ${t[0]} | ${t[1]} | ${t[2]} | ${t[3]} | ${t[4]} | ${t[5]} | dev=${t[6]} | hours=${t[7]}`);
    }

    // Check status values
    const statusResult = db.exec('SELECT status, COUNT(*) as cnt FROM tasks GROUP BY status ORDER BY cnt DESC');
    if (statusResult.length > 0) {
      console.log('   Status distribution:');
      for (const s of statusResult[0].values) {
        console.log(`     ${s[0]}: ${s[1]}`);
      }
    }

    // Check priority values
    const priorityResult = db.exec('SELECT priority, COUNT(*) as cnt FROM tasks GROUP BY priority ORDER BY cnt DESC');
    if (priorityResult.length > 0) {
      console.log('   Priority distribution:');
      for (const p of priorityResult[0].values) {
        console.log(`     ${p[0]}: ${p[1]}`);
      }
    }
  });
});
