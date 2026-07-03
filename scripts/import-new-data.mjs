/**
 * TaskFlow — Import data from user's Excel file
 * Usage: node scripts/import-new-data.mjs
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
const EXCEL_PATH = 'C:\\Users\\Public\\00773276\\Desktop\\新建 XLSX 工作表.xlsx';

console.log('========================================');
console.log('TaskFlow — 数据导入工具');
console.log('========================================');

// Helper: UUID v4
function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// Parse hours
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

// Parse priority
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

// Status mapping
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
  '已完成': 'COMPLETED', '处理中': 'PROCESSING', '待处理': 'PENDING',
};

// Demand type mapping
const DEMAND_TYPE_MAP = {
  '新功能': 'NEW_FEATURE', '新增功能': 'NEW_FEATURE', '业务需求': 'NEW_FEATURE',
  '接口开发': 'NEW_FEATURE', '系统推广': 'NEW_FEATURE',
  '功能优化': 'OPTIMIZATION', '系统优化': 'OPTIMIZATION', '流程优化': 'OPTIMIZATION',
  '权限优化': 'OPTIMIZATION', '优化': 'OPTIMIZATION',
  '缺陷修复': 'BUG_FIX', '数据修复': 'DATA_FIX', '数据治理': 'NEW_FEATURE',
  '配置变更': 'CONFIG_CHANGE', '业务规则': 'NEW_FEATURE',
};

const PHASE_NAMES = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];
const PHASE_CONCLUSIONS = {
  reqEval: '评估通过，建议实施', solutionWrite: '方案已编写完成',
  solutionReview: '评审通过', development: '开发完成',
  testing: '测试通过', deployment: '上线完成',
};

function addDays(dateStr, days) {
  if (!dateStr || dateStr === 'undefined') return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

async function main() {
  console.log('\n[1/4] 初始化 sql.js...');
  const SQL = await initSqlJs();
  console.log('  ✅ sql.js 初始化成功');

  console.log('\n[2/4] 打开数据库...');
  const dbDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  let sqlDb;
  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    sqlDb = new SQL.Database(buf);
    console.log(`  📂 加载已有数据库 (${buf.length} 字节)`);
  } else {
    sqlDb = new SQL.Database();
    console.log('  🆕 创建新数据库');
  }

  // Create all tables
  console.log('\n[3/4] 创建数据表...');
  const tables = [
    `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, display_name TEXT NOT NULL, role TEXT DEFAULT 'user', project_ids TEXT DEFAULT '[]', status TEXT DEFAULT 'active', created_at TEXT, last_login_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS portfolios (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, manager TEXT, status TEXT DEFAULT 'PLANNING', created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, portfolio_id TEXT, name TEXT NOT NULL, system TEXT, description TEXT, manager TEXT, status TEXT DEFAULT 'PLANNING', planned_start_date TEXT, planned_end_date TEXT, created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, project_id TEXT, system TEXT DEFAULT '', module TEXT DEFAULT '', demand_type TEXT DEFAULT 'NEW_FEATURE', demand_code TEXT, priority TEXT DEFAULT 'P2', proposer TEXT DEFAULT '', description TEXT DEFAULT '', planned_start_date TEXT DEFAULT '', planned_end_date TEXT, business_contact TEXT, business_consultant TEXT, developer TEXT DEFAULT '', status TEXT DEFAULT 'NOT_STARTED', actual_hours REAL DEFAULT 0, estimated_hours REAL, actual_hours_manually_set INTEGER DEFAULT 0, notes TEXT, tags TEXT DEFAULT '[]', rdm_link TEXT, created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS task_phases (id TEXT PRIMARY KEY, task_id TEXT, phase TEXT, planned_date TEXT, actual_date TEXT, conclusion TEXT)`,
    `CREATE TABLE IF NOT EXISTS task_attachments (id TEXT PRIMARY KEY, task_id TEXT, file_name TEXT, file_size INTEGER, file_type TEXT, file_path TEXT, uploaded_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS task_dependencies (id TEXT PRIMARY KEY, predecessor_id TEXT, successor_id TEXT, dependency_type TEXT DEFAULT 'FS', created_at TEXT, UNIQUE(predecessor_id, successor_id))`,
    `CREATE TABLE IF NOT EXISTS task_comments (id TEXT PRIMARY KEY, task_id TEXT, content TEXT, author TEXT, created_at TEXT, reply_to_id TEXT)`,
    `CREATE TABLE IF NOT EXISTS comment_attachments (id TEXT PRIMARY KEY, comment_id TEXT, file_name TEXT, file_size INTEGER, file_type TEXT, file_path TEXT, uploaded_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS operation_history (id TEXT PRIMARY KEY, task_id TEXT, operation_type TEXT, changes TEXT, operator TEXT, operated_at TEXT, notes TEXT)`,
    `CREATE TABLE IF NOT EXISTS personal_tasks (id TEXT PRIMARY KEY, title TEXT, description TEXT, list_name TEXT, priority TEXT, due_date TEXT, start_time TEXT, end_time TEXT, notes TEXT, reminder_time TEXT, tags TEXT DEFAULT '[]', repeat_rule TEXT DEFAULT 'none', is_completed INTEGER DEFAULT 0, related_project_task_id TEXT, created_by TEXT, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS checklist_items (id TEXT PRIMARY KEY, personal_task_id TEXT, text TEXT, is_completed INTEGER DEFAULT 0, "order" INTEGER DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, type TEXT, title TEXT, content TEXT, task_id TEXT, demand_code TEXT, user_id TEXT, is_read INTEGER DEFAULT 0, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS ai_configs (id TEXT PRIMARY KEY, provider TEXT NOT NULL, model TEXT NOT NULL, api_key TEXT, api_url TEXT, is_preferred INTEGER DEFAULT 0, is_enabled INTEGER DEFAULT 1, display_name TEXT, created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS ai_models (id TEXT PRIMARY KEY, provider TEXT NOT NULL, model TEXT NOT NULL, display_name TEXT, is_enabled INTEGER DEFAULT 1, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS kb_pages (id TEXT PRIMARY KEY, title TEXT NOT NULL, icon TEXT DEFAULT '📄', parent_id TEXT, is_favorite INTEGER DEFAULT 0, sort_order INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS kb_blocks (id TEXT PRIMARY KEY, page_id TEXT NOT NULL, type TEXT NOT NULL, content TEXT, "order" INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS kb_databases (id TEXT PRIMARY KEY, page_id TEXT NOT NULL, name TEXT NOT NULL, schema TEXT, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS kb_database_records (id TEXT PRIMARY KEY, database_id TEXT NOT NULL, data TEXT, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS personal_lists (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_by TEXT, sort_order INTEGER DEFAULT 0, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS meeting_minutes (id TEXT PRIMARY KEY, project_id TEXT, title TEXT, meeting_date TEXT, meeting_time TEXT, meeting_location TEXT, host TEXT, attendees TEXT, absentees TEXT, distribution TEXT, agenda TEXT, content TEXT, resolutions TEXT, action_items TEXT, recorder TEXT, review TEXT, approval TEXT, recording_path TEXT, ai_summary TEXT, ai_resolutions TEXT, ai_action_items TEXT, created_at TEXT, updated_at TEXT)`,
  ];

  let created = 0;
  for (const sql of tables) {
    try {
      sqlDb.run(sql);
      created++;
    } catch (e) {
      // Table may already exist with different schema, try ALTER TABLE for missing columns
    }
  }
  console.log(`  ✅ ${created}/${tables.length} 张表已就绪`);

  // Ensure admin user exists
  const adminCheck = sqlDb.exec("SELECT id FROM users WHERE username = 'admin'");
  let adminId = null;
  if (adminCheck.length === 0 || adminCheck[0].values.length === 0) {
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync('admin123', 10);
    const now = new Date().toISOString();
    adminId = uuidv4();
    sqlDb.run(`INSERT INTO users (id, username, password_hash, display_name, role, status, created_at)
      VALUES ('${adminId}', 'admin', '${hash}', '系统管理员', 'system_admin', 'active', '${now}')`);
    console.log('  ✅ 创建管理员账户');
  } else {
    adminId = adminCheck[0].values[0][0];
    console.log('  ✅ 管理员账户已存在');
  }

  // Check existing task count for reference
  const taskCount = sqlDb.exec("SELECT COUNT(*) FROM tasks");
  const existingCount = taskCount.length > 0 ? taskCount[0].values[0][0] : 0;
  console.log(`  📊 数据库中已有 ${existingCount} 个任务`);

  // Read Excel
  console.log('\n[4/4] 读取 Excel 并导入数据...');
  console.log(`  📄 Excel: ${EXCEL_PATH}`);

  if (!fs.existsSync(EXCEL_PATH)) {
    console.error(`  ❌ Excel 文件不存在: ${EXCEL_PATH}`);
    console.log(`  请确认文件路径正确`);
    sqlDb.close();
    return;
  }

  const wb = XLSX.readFile(EXCEL_PATH);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawData = XLSX.utils.sheet_to_json(ws, { header: 1 });

  if (rawData.length < 2) {
    console.error('  ❌ Excel 文件为空或只有表头');
    sqlDb.close();
    return;
  }

  console.log(`  📊 共 ${rawData.length - 1} 行数据`);
  console.log(`  表头: ${rawData[0].slice(0, 8).join(' | ')}...`);

  const headerRow = rawData[0];
  const rows = rawData.slice(1);

  // Detect column mapping from headers
  const headerMap = {};
  console.log('  📋 表头列表:');
  headerRow.forEach((h, idx) => {
    const s = String(h || '').trim();
    console.log(`    [${idx}] "${s}"`);
  });

  headerRow.forEach((h, idx) => {
    const s = String(h || '').trim();
    if (s === '系统名称' || s === '系统' || s === '所属系统') headerMap.system = idx;
    if (s === '系统模块' || s === '功能模块' || s === '模块') headerMap.module = idx;
    if (s.includes('需求类型') || s === '类型') headerMap.demandType = idx;
    if (s.includes('编码') || s.includes('需求编码')) headerMap.demandCode = idx;
    if (s === '优先级' || s === '需求优先级' || s.includes('优先级')) headerMap.priority = idx;
    if (s.includes('提出人') || s === '提出人') headerMap.proposer = idx;
    if (s.includes('描述') || s.includes('建议描述') || s === '需求描述') headerMap.description = idx;
    if (s.includes('计划开始') || s.includes('开始时间') || s === '计划开始时间') headerMap.startDate = idx;
    if (s.includes('计划完成') || s.includes('完成时间') || s === '计划完成时间') headerMap.endDate = idx;
    if (s.includes('业务对接')) headerMap.businessContact = idx;
    if (s.includes('业务顾问')) headerMap.businessConsultant = idx;
    if (s.includes('开发负责人') || s.includes('负责人')) headerMap.developer = idx;
    if (s === '状态' || s.includes('任务状态')) headerMap.status = idx;
    if (s.includes('耗时') || s.includes('工时')) headerMap.hours = idx;
    if (s.includes('需求评估') && !s.includes('方案')) headerMap.phaseReqEval = idx;
    if (s.includes('方案编写')) headerMap.phaseSolutionWrite = idx;
    if (s.includes('方案评审')) headerMap.phaseSolutionReview = idx;
    if (s === '开发' || (s.includes('开发') && !s.includes('负责人'))) headerMap.phaseDevelopment = idx;
    if (s === '测试' || (s.includes('测试') && !s.includes('状态'))) headerMap.phaseTesting = idx;
    if (s.includes('上线')) headerMap.phaseDeployment = idx;
  });

  console.log('  🔍 列映射:', JSON.stringify(headerMap, null, 0));

  const now = new Date().toISOString();
  let imported = 0;
  let skipped = 0;
  let errors = [];

  // Collect existing demand codes
  const existingCodes = new Set();
  try {
    const existingRows = sqlDb.exec("SELECT demand_code FROM tasks");
    if (existingRows.length > 0) {
      for (const row of existingRows[0].values) {
        if (row[0]) existingCodes.add(String(row[0]));
      }
    }
  } catch (e) { /* table might not exist */ }

  // Create or find portfolio
  let portfolioId;
  const portfolioCheck = sqlDb.exec("SELECT id FROM portfolios LIMIT 1");
  if (portfolioCheck.length > 0 && portfolioCheck[0].values.length > 0) {
    portfolioId = portfolioCheck[0].values[0][0];
  } else {
    portfolioId = uuidv4();
    sqlDb.run(`INSERT INTO portfolios (id, name, description, status, created_at, updated_at)
      VALUES ('${portfolioId}', '资产管理平台2026', '年度资产管理平台升级项目集', 'IN_PROGRESS', '${now}', '${now}')`);
  }

  // Create or find project
  let projectId;
  const projectCheck = sqlDb.exec("SELECT id FROM projects LIMIT 1");
  if (projectCheck.length > 0 && projectCheck[0].values.length > 0) {
    projectId = projectCheck[0].values[0][0];
  } else {
    projectId = uuidv4();
    sqlDb.run(`INSERT INTO projects (id, portfolio_id, name, system, description, status, planned_start_date, planned_end_date, created_at, updated_at)
      VALUES ('${projectId}', '${portfolioId}', '资产管理平台-需求开发计划', '资产管理平台', '2026年度需求开发计划', 'IN_PROGRESS', '2026-01-01', '2026-12-31', '${now}', '${now}')`);
  }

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

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2;

    if (!row || !Array.isArray(row) || row.every(c => !c || String(c).trim() === '')) continue;

    try {
      const col = (key) => headerMap[key] !== undefined ? headerMap[key] : -1;

      const system = String(row[col('system')] || '').trim();
      const module = String(row[col('module')] || '').trim();
      const demandTypeRaw = String(row[col('demandType')] || '').trim();
      const demandCode = String(row[col('demandCode')] || '').trim();
      const priorityRaw = String(row[col('priority')] || '').trim();
      const proposer = String(row[col('proposer')] || '').trim();
      const description = String(row[col('description')] || '').trim();
      const plannedStartDate = String(row[col('startDate')] || '').trim().replace(/^['"]|['"]$/g, '');
      const businessContact = col('businessContact') >= 0 ? String(row[col('businessContact')] || '').trim() : '';
      const businessConsultant = col('businessConsultant') >= 0 ? String(row[col('businessConsultant')] || '').trim() : '';
      const developer = String(row[col('developer')] || '').trim();
      const statusRaw = col('status') >= 0 ? String(row[col('status')] || '').trim() : '';
      const actualHours = col('hours') >= 0 && row[col('hours')] !== undefined && row[col('hours')] !== null
        ? parseHours(row[col('hours')]) : 0;

      const reqEvalDate = col('phaseReqEval') >= 0 && row[col('phaseReqEval')] ? String(row[col('phaseReqEval')]).trim() : null;
      const solutionWriteDate = col('phaseSolutionWrite') >= 0 && row[col('phaseSolutionWrite')] ? String(row[col('phaseSolutionWrite')]).trim() : null;
      const solutionReviewDate = col('phaseSolutionReview') >= 0 && row[col('phaseSolutionReview')] ? String(row[col('phaseSolutionReview')]).trim() : null;
      const devDate = col('phaseDevelopment') >= 0 && row[col('phaseDevelopment')] ? String(row[col('phaseDevelopment')]).trim() : null;
      const testDate = col('phaseTesting') >= 0 && row[col('phaseTesting')] ? String(row[col('phaseTesting')]).trim() : null;
      const deployDate = col('phaseDeployment') >= 0 && row[col('phaseDeployment')] ? String(row[col('phaseDeployment')]).trim() : null;

      // Auto-generate demand code if missing
      let finalDemandCode = demandCode;
      if (!finalDemandCode) {
        const sysPrefix = system ? system.substring(0, 4) : 'SYS';
        const modPrefix = module ? module.substring(0, 4) : 'MOD';
        let seq = 1;
        let candidateCode;
        do {
          candidateCode = `REQ-${sysPrefix}-${modPrefix}-${String(seq).padStart(3, '0')}`;
          seq++;
        } while (existingCodes.has(candidateCode));
        finalDemandCode = candidateCode;
      }

      // Skip duplicates
      if (existingCodes.has(finalDemandCode)) {
        skipped++;
        continue;
      }
      existingCodes.add(finalDemandCode);

      const demandType = DEMAND_TYPE_MAP[demandTypeRaw] || 'NEW_FEATURE';
      const priority = parsePriority(priorityRaw);
      const status = statusRaw ? (STATUS_MAP[statusRaw] || 'NOT_STARTED') : 'NOT_STARTED';
      const taskId = uuidv4();
      const tags = system ? `["${system}","${module}"]` : '[]';

      taskInsert.run([
        taskId, projectId, system || '', module || '', demandType, finalDemandCode,
        priority, proposer || '', description || '',
        plannedStartDate || '2026-01-01',
        businessContact || null, businessConsultant || null, developer || '',
        status, actualHours, null,
        actualHours > 0 ? 1 : 0, null, tags, now, now,
      ]);

      // Create phases
      const phaseDates = {
        reqEval: reqEvalDate, solutionWrite: solutionWriteDate,
        solutionReview: solutionReviewDate, development: devDate,
        testing: testDate, deployment: deployDate,
      };

      const statusOrder = ['NOT_STARTED', 'REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING',
        'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY', 'DEPLOYED', 'COMPLETED', 'CLOSED'];
      const statusIdx = statusOrder.indexOf(status);

      for (const pn of PHASE_NAMES) {
        const pd = phaseDates[pn];
        const phaseIdx = PHASE_NAMES.indexOf(pn);
        const isCompleted = phaseIdx <= statusIdx;
        const plannedDate = pd || addDays(plannedStartDate, phaseIdx * 3);
        phaseInsert.run([
          uuidv4(), taskId, pn,
          plannedDate,
          isCompleted ? (pd || plannedDate) : null,
          isCompleted ? (PHASE_CONCLUSIONS[pn] || '') : null,
        ]);
      }

      historyInsert.run([
        uuidv4(), taskId, 'CREATE', 'admin', now,
        `通过批量导入创建: ${finalDemandCode}`,
      ]);

      imported++;
    } catch (rowError) {
      errors.push(`第 ${rowNum} 行: ${rowError.message.slice(0, 100)}`);
      skipped++;
    }
  }

  phaseInsert.free();
  historyInsert.free();
  taskInsert.free();

  // Create notifications
  if (imported > 0) {
    const notifTypes = ['TASK_OVERDUE', 'STATUS_CHANGE', 'TASK_ASSIGNED', 'SYSTEM'];
    try {
      const tasksRows = sqlDb.exec(
        `SELECT id, demand_code FROM tasks ORDER BY created_at DESC LIMIT ${Math.min(imported, 8)}`
      );
      if (tasksRows.length > 0) {
        for (let t = 0; t < tasksRows[0].values.length; t++) {
          const [taskId, demandCode] = tasksRows[0].values[t];
          if (!taskId || !demandCode) continue;
          const type = notifTypes[t % notifTypes.length];
          const notifNow = new Date(Date.now() - t * 60000).toISOString();
          sqlDb.run(`INSERT INTO notifications (id, type, title, content, task_id, demand_code, user_id, is_read, created_at)
            VALUES ('${uuidv4()}', '${type}', '导入通知', '需求 ${demandCode} 已通过批量导入创建', '${taskId}', '${demandCode}', '${adminId || ''}', 0, '${notifNow}')`);
        }
        console.log(`  ✅ 创建了 ${Math.min(imported, 8)} 条通知`);
      }
    } catch (e) {
      console.log(`  ⚠️ 创建通知失败: ${e.message.slice(0, 80)}`);
    }
  }

  // Save database
  const data = Buffer.from(sqlDb.export());
  fs.writeFileSync(DB_PATH, data);
  sqlDb.close();

  // Report
  console.log(`\n========================================`);
  console.log(`📊 导入结果`);
  console.log(`========================================`);
  console.log(`  ✅ 成功导入: ${imported} 条`);
  console.log(`  ⏭️  跳过: ${skipped} 条`);
  console.log(`  ❌ 错误: ${errors.length} 条`);

  if (errors.length > 0) {
    console.log('\n错误详情:');
    for (const err of errors.slice(0, 10)) {
      console.log(`  ❌ ${err}`);
    }
    if (errors.length > 10) console.log(`  ... 还有 ${errors.length - 10} 条`);
  }

  console.log(`\n🎉 导入完成！数据库: ${DB_PATH}`);
}

main().catch(err => {
  console.error('\n❌ 脚本执行失败:', err.message);
  process.exit(1);
});
