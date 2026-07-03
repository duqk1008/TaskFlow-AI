import * as SQLite from 'expo-sqlite';
import { getCreateTableSQL } from './schema';

let db: SQLite.SQLiteDatabase | null = null;

/** Get the active database instance */
export function getDb(): SQLite.SQLiteDatabase {
  if (!db) throw new Error('Database not initialized — call initializeApp() first');
  return db;
}

/** Initialize: open DB, create tables, seed demo data */
export async function initializeApp(): Promise<void> {
  db = await SQLite.openDatabaseAsync('taskflow.db');

  // Enable WAL mode for performance
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  // Create all tables
  const createSQL = getCreateTableSQL();
  const statements = createSQL.split(';').filter(s => s.trim().length > 0);
  for (const stmt of statements) {
    try {
      await db.execAsync(stmt + ';');
    } catch (err) {
      console.warn('[DB] Table creation warning:', err);
    }
  }

  // Verify tables
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
  );
  console.log('[DB] Tables:', tables.map(t => t.name).join(', '));

  // Seed defaults
  await ensureDefaultAdmin(db);
  await seedDemoData(db);

  console.log('[DB] Initialization complete');
}

// ─── Helpers ───────────────────────────────────────────────

/** snake_case → camelCase */
export function snakeToCamel(s: string): string {
  return s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

/** Convert all keys in a row from snake_case to camelCase */
export function normalizeRow<T>(
  row: Record<string, unknown>,
): T {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(row)) {
    result[snakeToCamel(key)] = row[key];
  }
  return result as T;
}

/** Query multiple rows, returning camelCase keys */
export async function queryAll<T>(
  sql: string,
  params?: SQLite.SQLiteBindParams,
): Promise<T[]> {
  const rows = params !== undefined
    ? await getDb().getAllAsync(sql, params)
    : await getDb().getAllAsync(sql);
  return rows.map(r => normalizeRow<T>(r as Record<string, unknown>));
}

/** Query a single row, returning camelCase keys (or null) */
export async function queryFirst<T>(
  sql: string,
  params?: SQLite.SQLiteBindParams,
): Promise<T | null> {
  const row = params !== undefined
    ? await getDb().getFirstAsync(sql, params)
    : await getDb().getFirstAsync(sql);
  if (!row) return null;
  return normalizeRow<T>(row as Record<string, unknown>);
}

/** Execute INSERT / UPDATE / DELETE */
export async function execute(
  sql: string,
  params?: SQLite.SQLiteBindParams,
): Promise<SQLite.SQLiteRunResult> {
  return params !== undefined
    ? getDb().runAsync(sql, params)
    : getDb().runAsync(sql);
}

/** Execute raw SQL (DDL / multi-statement) */
export async function execSQL(sql: string): Promise<void> {
  return getDb().execAsync(sql);
}

// ─── Seed helpers (moved inline so database.ts is self-contained) ──

async function ensureDefaultAdmin(d: SQLite.SQLiteDatabase): Promise<void> {
  const row = await d.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM users',
  );
  if (row && row.cnt === 0) {
    const uuid = generateId();
    const now = new Date().toISOString();
    await d.runAsync(
      `INSERT INTO users (id, username, password_hash, display_name, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      uuid,
      'admin',
      'mobile_default',
      '系统管理员',
      'system_admin',
      now,
    );
    console.log('[DB] Default admin created');
  }
}

async function seedDemoData(d: SQLite.SQLiteDatabase): Promise<void> {
  const cnt = await d.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM tasks',
  );
  if (cnt && cnt.cnt > 0) return;

  const now = new Date().toISOString();
  const today = new Date();

  // ── Portfolios ──
  const p1 = generateId();
  const p2 = generateId();
  await d.runAsync(
    `INSERT INTO portfolios (id, name, description, manager, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)`,
    p1,
    '资产管理平台2026',
    '固定资产、折旧、盘点、报表全流程管理',
    'admin',
    'IN_PROGRESS',
    now,
    now,
  );
  await d.runAsync(
    `INSERT INTO portfolios (id, name, description, manager, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)`,
    p2,
    '财务系统优化',
    '财务系统整体优化升级项目集',
    'admin',
    'PLANNING',
    now,
    now,
  );

  // ── Projects ──
  const pr1 = generateId();
  const pr2 = generateId();
  const pr3 = generateId();
  await d.runAsync(
    `INSERT INTO projects (id, portfolio_id, name, system, manager, status, planned_start_date, planned_end_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    pr1,
    p1,
    '固定资产折旧升级',
    '资产管理平台',
    'admin',
    'IN_PROGRESS',
    toDateStr(today),
    toDateStr(addDays(today, 90)),
    now,
    now,
  );
  await d.runAsync(
    `INSERT INTO projects (id, portfolio_id, name, system, manager, status, planned_start_date, planned_end_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    pr2,
    p1,
    '资产盘点系统',
    '资产管理平台',
    'admin',
    'IN_PROGRESS',
    toDateStr(addDays(today, 15)),
    toDateStr(addDays(today, 60)),
    now,
    now,
  );
  await d.runAsync(
    `INSERT INTO projects (id, portfolio_id, name, system, manager, status, planned_start_date, planned_end_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    pr3,
    p2,
    '成本核算优化',
    '财务系统',
    'admin',
    'PLANNING',
    toDateStr(addDays(today, 30)),
    toDateStr(addDays(today, 120)),
    now,
    now,
  );

  // ── Tasks ──
  const taskData = [
    { proj: pr1, code: 'REQ-固定资产-001', desc: '固定资产折旧规则配置', status: 'DEVELOPING', dev: '张三', priority: 'P1', type: 'NEW_FEATURE' },
    { proj: pr1, code: 'REQ-固定资产-002', desc: '月折旧额计算逻辑开发', status: 'TESTING', dev: '李四', priority: 'P1', type: 'NEW_FEATURE' },
    { proj: pr1, code: 'REQ-固定资产-003', desc: '折旧报表导出功能', status: 'NOT_STARTED', dev: '王五', priority: 'P2', type: 'NEW_FEATURE' },
    { proj: pr2, code: 'REQ-盘点-001', desc: '盘点任务创建流程', status: 'REQ_EVALUATING', dev: '张三', priority: 'P1', type: 'NEW_FEATURE' },
    { proj: pr2, code: 'REQ-盘点-002', desc: '盘点差异分析报表', status: 'NOT_STARTED', dev: '李四', priority: 'P2', type: 'OPTIMIZATION' },
    { proj: pr3, code: 'REQ-成本-001', desc: '成本分摊规则配置页面', status: 'NOT_STARTED', dev: '王五', priority: 'P2', type: 'OPTIMIZATION' },
  ];

  for (const t of taskData) {
    const taskId = generateId();
    const taskDate = toDateStr(today);
    await d.runAsync(
      `INSERT INTO tasks (id, project_id, system, module, demand_type, demand_code, priority, proposer, description, planned_start_date, developer, status, actual_hours, tags, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      taskId,
      t.proj,
      '资产管理',
      '功能开发',
      t.type,
      t.code,
      t.priority,
      'admin',
      t.desc,
      taskDate,
      t.dev,
      t.status,
      0,
      '[]',
      now,
      now,
    );

    // Phases
    const phases = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];
    for (const phase of phases) {
      await d.runAsync(
        `INSERT INTO task_phases (id, task_id, phase, planned_date) VALUES (?,?,?,?)`,
        generateId(),
        taskId,
        phase,
        taskDate,
      );
    }
  }

  // ── Personal tasks ──
  const personalTasks = [
    { title: '审查代码', priority: 'P1', list: '工作', due: today },
    { title: '周报提交', priority: 'P2', list: '工作', due: addDays(today, 1) },
    { title: '学习React Native', priority: 'P2', list: '学习', due: addDays(today, 3) },
    { title: '购买办公用品', priority: 'P3', list: '个人', due: addDays(today, 5) },
  ];
  for (const pt of personalTasks) {
    await d.runAsync(
      `INSERT INTO personal_tasks (id, title, list_name, priority, due_date, tags, is_completed, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      generateId(),
      pt.title,
      pt.list,
      pt.priority,
      toDateStr(pt.due),
      '[]',
      0,
      'admin',
      now,
    );
  }

  console.log('[DB] Demo data seeded');
}

export function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function toDateStr(d: Date): string {
  return d.toISOString().split('T')[0];
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
