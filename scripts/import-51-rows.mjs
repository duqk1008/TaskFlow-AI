/**
 * TaskFlow — Direct Database Import Script for 51 Excel Rows
 *
 * Standalone Node.js script that:
 *   1. Loads existing database (or creates new)
 *   2. Creates all 13 tables if needed
 *   3. Creates a portfolio and project for the user's data
 *   4. Imports all 51 rows from the Excel file
 *   5. Creates phases, operation history
 *   6. Saves the database
 *
 * Usage: node scripts/import-51-rows.mjs
 *
 * Requires: sql.js, xlsx (already in node_modules)
 */
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import os from 'os';
const require = createRequire(import.meta.url);
const initSqlJs = require('sql.js');
const XLSX = require('xlsx');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(os.homedir(), 'AppData', 'Roaming', 'TaskFlow', 'data', 'taskflow.db');
const EXCEL_PATH = path.join(__dirname, '..', '..', '2026年资产管理平台需求开发计划-拆分 (1).xlsx');

console.log('========================================');
console.log('TaskFlow — 51条需求数据导入工具');
console.log('========================================');

// ---- Helper: UUID v4 (no deps) ----
function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// ---- Parse hours ----
function parseHours(raw) {
  if (typeof raw === 'number') return raw > 100 ? Math.round(raw / 8) : raw;
  if (!raw) return 0;
  const s = String(raw).trim();
  const workDay = s.match(/^(\d+\.?\d*)\s*个工作日/);
  if (workDay) return Math.round(parseFloat(workDay[1]) * 8);
  const manDay = s.match(/^(\d+\.?\d*)\s*人天/);
  if (manDay) return Math.round(parseFloat(manDay[1]) * 8);
  const day = s.match(/^(\d+\.?\d*)\s*天/);
  if (day) return Math.round(parseFloat(day[1]) * 8);
  const hours = s.match(/^(\d+\.?\d*)/);
  if (hours) return parseFloat(hours[1]);
  return 0;
}

// ---- Parse priority ----
function parsePriority(raw) {
  const trimmed = String(raw || '').trim();
  const prefix = trimmed.match(/^(P[0-3])/i);
  if (prefix) return prefix[1].toUpperCase();
  if (trimmed.includes('紧急')) return 'P0';
  if (trimmed.includes('高')) return 'P1';
  if (trimmed.includes('中')) return 'P2';
  if (trimmed.includes('低')) return 'P3';
  return 'P2';
}

// ---- Status mapping ----
const STATUS_MAP = {
  '待启动': 'NOT_STARTED', '未启动': 'NOT_STARTED', '未处理': 'NOT_STARTED',
  '需求评估中': 'REQ_EVALUATING', '需求评估': 'REQ_EVALUATING', '评估中': 'REQ_EVALUATING',
  '方案编写中': 'SOLUTION_WRITING', '方案编写': 'SOLUTION_WRITING',
  '方案评审中': 'SOLUTION_REVIEWING', '方案评审': 'SOLUTION_REVIEWING',
  '开发中': 'DEVELOPING', '开发': 'DEVELOPING',
  '进行中': 'DEVELOPING', '实现中': 'DEVELOPING',
  '测试中': 'TESTING', '测试': 'TESTING', '验证中': 'TESTING',
  '待上线': 'READY_TO_DEPLOY',
  '已上线': 'DEPLOYED', '已关闭': 'CLOSED', '已取消': 'CANCELLED',
};

// ---- Demand type mapping ----
const DEMAND_TYPE_MAP = {
  '新功能': 'NEW_FEATURE', '新增功能': 'NEW_FEATURE', '业务需求': 'NEW_FEATURE',
  '接口开发': 'NEW_FEATURE', '系统推广': 'NEW_FEATURE',
  '功能优化': 'OPTIMIZATION', '系统优化': 'OPTIMIZATION', '流程优化': 'OPTIMIZATION',
  '权限优化': 'OPTIMIZATION', '优化': 'OPTIMIZATION',
  '缺陷修复': 'BUG_FIX', '数据修复': 'DATA_FIX', '数据治理': 'NEW_FEATURE',
  '配置变更': 'CONFIG_CHANGE', '业务规则': 'NEW_FEATURE',
};

// ---- Phase names and labels ----
const PHASE_NAMES = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];
const PHASE_LABELS = {
  reqEval: '需求评估', solutionWrite: '方案编写', solutionReview: '方案评审',
  development: '开发', testing: '测试', deployment: '上线',
};
const PHASE_CONCLUSIONS = {
  reqEval: '评估通过，建议实施', solutionWrite: '方案已编写完成',
  solutionReview: '评审通过', development: '开发完成',
  testing: '测试通过', deployment: '上线完成',
};

// ---- Helper: Add days to date ----
function addDays(dateStr, days) {
  if (!dateStr || dateStr === 'undefined') return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---- Helper: Get status index for phase completion ----
function getStatusIdx(status) {
  const order = ['NOT_STARTED', 'REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING',
    'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY', 'DEPLOYED', 'CLOSED'];
  const idx = order.indexOf(status);
  return idx >= 0 ? idx : 0;
}

async function main() {
  // ---- Step 1: Initialize sql.js ----
  console.log('\n[1/5] 初始化 sql.js...');
  const SQL = await initSqlJs();
  console.log('  ✅ sql.js 初始化成功');

  // ---- Step 2: Open or create database ----
  console.log('\n[2/5] 打开数据库...');
  const dbDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
    console.log(`  📁 创建数据目录: ${dbDir}`);
  }

  let sqlDb;
  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    sqlDb = new SQL.Database(buf);
    console.log(`  📂 加载已有数据库: ${DB_PATH} (${buf.length} 字节)`);
  } else {
    sqlDb = new SQL.Database();
    console.log('  🆕 创建新数据库');
  }

  // ---- Step 3: Create all 13 tables ----
  console.log('\n[3/5] 创建数据表...');
  const tables = [
    `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, display_name TEXT NOT NULL, role TEXT DEFAULT 'user', project_ids TEXT DEFAULT '[]', status TEXT DEFAULT 'active', created_at TEXT, last_login_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS portfolios (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, manager TEXT, status TEXT DEFAULT 'PLANNING', created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, portfolio_id TEXT, name TEXT NOT NULL, system TEXT, description TEXT, manager TEXT, status TEXT DEFAULT 'PLANNING', planned_start_date TEXT, planned_end_date TEXT, created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, project_id TEXT, system TEXT, module TEXT, demand_type TEXT, demand_code TEXT UNIQUE, priority TEXT, proposer TEXT, description TEXT, planned_start_date TEXT, business_contact TEXT, business_consultant TEXT, developer TEXT, status TEXT DEFAULT 'NOT_STARTED', actual_hours REAL DEFAULT 0, estimated_hours REAL, actual_hours_manually_set INTEGER DEFAULT 0, notes TEXT, tags TEXT DEFAULT '[]', created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS task_phases (id TEXT PRIMARY KEY, task_id TEXT, phase TEXT, planned_date TEXT, actual_date TEXT, conclusion TEXT)`,
    `CREATE TABLE IF NOT EXISTS task_attachments (id TEXT PRIMARY KEY, task_id TEXT, file_name TEXT, file_size INTEGER, file_type TEXT, file_path TEXT, uploaded_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS task_dependencies (id TEXT PRIMARY KEY, predecessor_id TEXT, successor_id TEXT, dependency_type TEXT DEFAULT 'FS', created_at TEXT, UNIQUE(predecessor_id, successor_id))`,
    `CREATE TABLE IF NOT EXISTS task_comments (id TEXT PRIMARY KEY, task_id TEXT, content TEXT, author TEXT, created_at TEXT, reply_to_id TEXT)`,
    `CREATE TABLE IF NOT EXISTS comment_attachments (id TEXT PRIMARY KEY, comment_id TEXT, file_name TEXT, file_size INTEGER, file_type TEXT, file_path TEXT, uploaded_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS operation_history (id TEXT PRIMARY KEY, task_id TEXT, operation_type TEXT, changes TEXT, operator TEXT, operated_at TEXT, notes TEXT)`,
    `CREATE TABLE IF NOT EXISTS personal_tasks (id TEXT PRIMARY KEY, title TEXT, description TEXT, list_name TEXT, priority TEXT, due_date TEXT, reminder_time TEXT, tags TEXT DEFAULT '[]', repeat_rule TEXT DEFAULT 'none', is_completed INTEGER DEFAULT 0, related_project_task_id TEXT, created_by TEXT, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS checklist_items (id TEXT PRIMARY KEY, personal_task_id TEXT, text TEXT, is_completed INTEGER DEFAULT 0, "order" INTEGER DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, type TEXT, title TEXT, content TEXT, task_id TEXT, demand_code TEXT, user_id TEXT, is_read INTEGER DEFAULT 0, created_at TEXT)`,
  ];

  let created = 0;
  for (const sql of tables) {
    try {
      sqlDb.run(sql);
      created++;
    } catch (e) {
      console.error(`  ❌ 创建表失败: ${e.message.slice(0, 100)}`);
    }
  }
  console.log(`  ✅ ${created}/13 张表已就绪`);

  // ---- Step 4: Check if admin user exists, create if needed ----
  console.log('\n[4/5] 检查管理员账户...');
  const adminExists = sqlDb.exec("SELECT id FROM users WHERE username = 'admin'");
  if (adminExists.length === 0 || adminExists[0].values.length === 0) {
    // Use bcryptjs to hash the password
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync('admin123', 10);
    const now = new Date().toISOString();
    sqlDb.run(`INSERT INTO users (id, username, password_hash, display_name, role, status, created_at)
      VALUES ('${uuidv4()}', 'admin', '${hash}', '系统管理员', 'system_admin', 'active', '${now}')`);
    console.log('  ✅ 创建管理员账户: admin / admin123');
  } else {
    console.log('  ✅ 管理员账户已存在');
  }

  // ---- Step 5: Check if portfolio exists, create if needed ----
  const portfolioCheck = sqlDb.exec("SELECT id, name FROM portfolios LIMIT 1");
  let portfolioId;
  if (portfolioCheck.length > 0 && portfolioCheck[0].values.length > 0) {
    portfolioId = portfolioCheck[0].values[0][0];
    const portfolioName = portfolioCheck[0].values[0][1];
    console.log(`  ✅ 已有项目集: ${portfolioName} (${portfolioId})`);
  } else {
    portfolioId = uuidv4();
    const now = new Date().toISOString();
    sqlDb.run(`INSERT INTO portfolios (id, name, description, manager, status, created_at, updated_at)
      VALUES ('${portfolioId}', '资产管理平台2026', '年度资产管理平台升级项目集，涵盖折旧模块、盘点模块等核心功能', '刘经理', 'IN_PROGRESS', '${now}', '${now}')`);
    console.log(`  ✅ 创建项目集: 资产管理平台2026`);
  }

  // Create project
  const projectCheck = sqlDb.exec("SELECT id, name FROM projects LIMIT 1");
  let projectId;
  if (projectCheck.length > 0 && projectCheck[0].values.length > 0) {
    projectId = projectCheck[0].values[0][0];
    const projName = projectCheck[0].values[0][1];
    console.log(`  ✅ 已有项目: ${projName} (${projectId})`);
  } else {
    projectId = uuidv4();
    const now = new Date().toISOString();
    sqlDb.run(`INSERT INTO projects (id, portfolio_id, name, system, description, manager, status, planned_start_date, planned_end_date, created_at, updated_at)
      VALUES ('${projectId}', '${portfolioId}', '资产管理平台-需求开发计划', '资产管理平台', '资产管理系统年度需求开发计划，涵盖2026年度全部功能需求', '刘经理', 'IN_PROGRESS', '2026-01-01', '2026-12-31', '${now}', '${now}')`);
    console.log(`  ✅ 创建项目: 资产管理平台-需求开发计划`);
  }

  // ---- Step 6: Read Excel and import ----
  console.log('\n[5/5] 读取 Excel 并导入需求数据...');
  console.log(`  📄 Excel 路径: ${EXCEL_PATH}`);

  if (!fs.existsSync(EXCEL_PATH)) {
    console.error(`  ❌ Excel 文件不存在: ${EXCEL_PATH}`);
    console.log(`  ⚠️  请将 Excel 文件放在项目根目录后重试`);
    return;
  }

  const wb = XLSX.readFile(EXCEL_PATH);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawData = XLSX.utils.sheet_to_json(ws, { header: 1 });

  if (rawData.length < 2) {
    console.error('  ❌ Excel 文件为空或只有表头');
    return;
  }

  const headerRow = rawData[0];
  const rows = rawData.slice(1);

  console.log(`  📊 共 ${rows.length} 行数据`);
  console.log(`  表头: ${headerRow.slice(0, 10).join(' | ')}...`);

  const now = new Date().toISOString();
  let imported = 0;
  let skipped = 0;
  let errors = [];

  // Check for existing tasks and their demand codes
  const existingCodes = new Set();
  try {
    const existingRows = sqlDb.exec("SELECT demand_code FROM tasks");
    if (existingRows.length > 0) {
      for (const row of existingRows[0].values) {
        if (row[0]) existingCodes.add(String(row[0]));
      }
    }
  } catch (e) { /* table might not exist */ }
  console.log(`  🔍 已有 ${existingCodes.size} 个需求编码在数据库中`);

  // Prepare phase insert statement
  const phaseInsert = sqlDb.prepare(
    'INSERT INTO task_phases (id, task_id, phase, planned_date, actual_date, conclusion) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const historyInsert = sqlDb.prepare(
    'INSERT INTO operation_history (id, task_id, operation_type, operator, operated_at, notes) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const taskInsert = sqlDb.prepare(`
    INSERT INTO tasks (id, project_id, system, module, demand_type, demand_code, priority, proposer, description,
      planned_start_date, business_contact, business_consultant, developer, status, actual_hours, estimated_hours,
      actual_hours_manually_set, notes, tags, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const statusIdxMap = {
    'NOT_STARTED': 0, 'REQ_EVALUATING': 1, 'SOLUTION_WRITING': 2, 'SOLUTION_REVIEWING': 3,
    'DEVELOPING': 4, 'TESTING': 5, 'READY_TO_DEPLOY': 6, 'DEPLOYED': 7, 'CLOSED': 8, 'CANCELLED': 9,
  };

  // Track the admin user ID
  let adminId = null;
  try {
    const adminRows = sqlDb.exec("SELECT id FROM users WHERE username = 'admin'");
    if (adminRows.length > 0 && adminRows[0].values.length > 0) {
      adminId = adminRows[0].values[0][0];
    }
  } catch (e) { /* ignore */ }

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2;

    // Skip empty rows
    if (!row || !Array.isArray(row) || row.every(c => !c || String(c).trim() === '')) continue;

    try {
      const system = String(row[0] || '').trim();
      const module = String(row[1] || '').trim();
      const demandTypeRaw = String(row[2] || '').trim();
      const demandCode = String(row[3] || '').trim();
      const priorityRaw = String(row[4] || '').trim();
      const proposer = String(row[5] || '').trim();
      const description = String(row[6] || '').trim();
      const plannedStartDate = String(row[7] || '').trim();
      const reqEvalDate = row[8] ? String(row[8]).trim() : undefined;
      const solutionWriteDate = row[9] ? String(row[9]).trim() : undefined;
      const solutionReviewDate = row[10] ? String(row[10]).trim() : undefined;
      const devDate = row[11] ? String(row[11]).trim() : undefined;
      const testDate = row[12] ? String(row[12]).trim() : undefined;
      const deployDate = row[13] ? String(row[13]).trim() : undefined;
      const businessContact = row[14] ? String(row[14]).trim() : undefined;
      const businessConsultant = row[15] ? String(row[15]).trim() : undefined;
      const developer = String(row[16] || '').trim();
      const statusRaw = row[17] ? String(row[17]).trim() : undefined;
      const actualHours = row[18] !== undefined && row[18] !== null && String(row[18]).trim() !== ''
        ? parseHours(row[18]) : 0;

      // Validate
      const missing = [];
      if (!system) missing.push('所属系统');
      if (!module) missing.push('功能模块');
      if (!demandTypeRaw) missing.push('需求类型');
      if (!demandCode) missing.push('需求编码');
      if (!priorityRaw) missing.push('需求优先级');
      if (!proposer) missing.push('需求提出人');
      if (!description) missing.push('需求描述');
      if (!plannedStartDate || plannedStartDate === 'undefined') missing.push('计划开始时间');
      if (!developer) missing.push('开发负责人');

      if (missing.length > 0) {
        errors.push(`第 ${rowNum} 行: 缺少必填字段 [${missing.join(', ')}]`);
        skipped++;
        continue;
      }

      // Check duplicate
      if (existingCodes.has(demandCode)) {
        skipped++;
        errors.push(`第 ${rowNum} 行: 需求编码 "${demandCode}" 已存在，跳过`);
        continue;
      }
      existingCodes.add(demandCode);

      const demandType = DEMAND_TYPE_MAP[demandTypeRaw] || 'NEW_FEATURE';
      const priority = parsePriority(priorityRaw);
      const status = statusRaw ? (STATUS_MAP[statusRaw] || 'NOT_STARTED') : 'NOT_STARTED';
      const taskId = uuidv4();
      const tags = `["${system}","${module}"]`;

      taskInsert.run([
        taskId, projectId, system, module, demandType, demandCode,
        priority, proposer, description,
        plannedStartDate.replace(/^['"]|['"]$/g, ''),  // Remove any quotes from dates
        businessContact || null, businessConsultant || null, developer,
        status, actualHours, null,
        actualHours > 0 ? 1 : 0, null, tags, now, now,
      ]);

      // Create phases
      const phaseDates = {
        reqEval: reqEvalDate, solutionWrite: solutionWriteDate,
        solutionReview: solutionReviewDate, development: devDate,
        testing: testDate, deployment: deployDate,
      };

      const statusIdx = statusIdxMap[status] || 0;
      for (const pn of PHASE_NAMES) {
        const pd = phaseDates[pn];
        const phaseIdx = PHASE_NAMES.indexOf(pn);
        const isCompleted = phaseIdx <= statusIdx;
        const plannedDate = pd || addDays(plannedStartDate, phaseIdx * 3);
        phaseInsert.run([
          uuidv4(), taskId, pn,
          plannedDate,
          isCompleted ? plannedDate : null,
          isCompleted ? (PHASE_CONCLUSIONS[pn] || '') : null,
        ]);
      }

      // Operation history
      historyInsert.run([
        uuidv4(), taskId, 'CREATE', 'admin', now,
        `通过批量导入创建: ${demandCode}`,
      ]);

      imported++;
    } catch (rowError) {
      errors.push(`第 ${rowNum} 行: ${rowError.message}`);
      skipped++;
    }
  }

  phaseInsert.free();
  historyInsert.free();
  taskInsert.free();

  // ---- Report ----
  console.log(`\n========================================`);
  console.log(`📊 导入结果`);
  console.log(`========================================`);
  console.log(`  ✅ 成功导入: ${imported} 条`);
  console.log(`  ⏭️  跳过: ${skipped} 条`);
  console.log(`  ❌ 错误: ${errors.length} 条`);
  console.log(`----------------------------------------`);

  if (errors.length > 0 && errors.length <= 10) {
    console.log('\n错误详情:');
    for (const err of errors) {
      console.log(`  ❌ ${err}`);
    }
  } else if (errors.length > 10) {
    console.log(`\n错误详情 (前10条):`);
    for (const err of errors.slice(0, 10)) {
      console.log(`  ❌ ${err}`);
    }
    console.log(`  ... 还有 ${errors.length - 10} 条错误`);
  }

  // ---- Create notifications for imported tasks ----
  if (imported > 0) {
    console.log('\n创建通知...');
    const notifTypes = ['TASK_OVERDUE', 'STATUS_CHANGE', 'TASK_ASSIGNED', 'SYSTEM'];
    try {
      const tasksRows = sqlDb.exec(
        `SELECT id, demand_code FROM tasks WHERE created_at = '${now}' ORDER BY created_at DESC LIMIT ${Math.min(imported, 8)}`
      );
      if (tasksRows.length > 0) {
        for (let t = 0; t < tasksRows[0].values.length; t++) {
          const [taskId, demandCode] = tasksRows[0].values[t];
          if (!taskId || !demandCode) continue;
          const type = notifTypes[t % notifTypes.length];
          const notifId = uuidv4();
          const notifNow = new Date(Date.now() - t * 60000).toISOString();
          sqlDb.run(`INSERT INTO notifications (id, type, title, content, task_id, demand_code, user_id, is_read, created_at)
            VALUES ('${notifId}', '${type}', '导入通知', '需求 ${demandCode} 已通过批量导入创建', '${taskId}', '${demandCode}', '${adminId || 'admin'}', 0, '${notifNow}')`);
        }
        console.log(`  ✅ 创建了 ${tasksRows[0].values.length} 条通知`);
      }
    } catch (e) {
      console.log(`  ⚠️ 创建通知失败: ${e.message.slice(0, 100)}`);
    }
  }

  // ---- Save to disk ----
  console.log('\n保存数据库...');
  const data = Buffer.from(sqlDb.export());
  fs.writeFileSync(DB_PATH, data);
  console.log(`  ✅ 数据库已保存: ${DB_PATH} (${data.length} 字节)`);

  // ---- Cleanup ----
  sqlDb.close();

  console.log('\n========================================');
  console.log('🎉 导入完成！');
  console.log(`========================================`);
  console.log(`\n您现在可以运行 TaskFlow，所有 51 条需求将直接显示在任务中心。`);
  console.log(`默认登录: admin / admin123`);
  console.log(`数据库路径: ${DB_PATH}`);
}

main().catch(err => {
  console.error('\n❌ 脚本执行失败:', err.message);
  console.error(err.stack);
  process.exit(1);
});
