/**
 * TaskFlow — Database Connection & Initialization (sql.js)
 *
 * Direct table creation via individual CREATE TABLE statements.
 * Each runs independently — no cascading rollbacks.
 *
 * WASM is embedded as base64 in wasm-binary.ts — zero file path dependency.
 */

import { app } from 'electron';
import path from 'path';
import { WrappedDatabase, openDatabase } from './database';
import * as fs from 'fs';

// ============================================================
// Singleton state
// ============================================================

let db: WrappedDatabase | null = null;
let initError: string | null = null;

// ============================================================
// Database file path
// ============================================================

function getDbFilePath(): string {
  const userDataPath = app.getPath('userData');
  const dataDir = path.join(userDataPath, 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, 'taskflow.db');
}

// ============================================================
// SQLite table creation statements
// ============================================================

const TABLE_STATEMENTS: string[] = [
  // 1. Users
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    project_ids TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    last_login_at TEXT
  )`,

  // 2. Portfolios
  `CREATE TABLE IF NOT EXISTS portfolios (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    manager TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PLANNING',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  // 3. Projects
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY NOT NULL,
    portfolio_id TEXT NOT NULL,
    name TEXT NOT NULL,
    system TEXT NOT NULL,
    description TEXT,
    manager TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PLANNING',
    planned_start_date TEXT,
    planned_end_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (portfolio_id) REFERENCES portfolios(id) ON DELETE CASCADE
  )`,

  // 4. Tasks
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL,
    system TEXT NOT NULL,
    module TEXT NOT NULL,
    demand_type TEXT NOT NULL,
    demand_code TEXT NOT NULL UNIQUE,
    priority TEXT NOT NULL,
    proposer TEXT NOT NULL,
    description TEXT NOT NULL,
    planned_start_date TEXT NOT NULL,
    business_contact TEXT,
    business_consultant TEXT,
    developer TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'NOT_STARTED',
    actual_hours REAL NOT NULL DEFAULT 0,
    estimated_hours REAL,
    actual_hours_manually_set INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    tags TEXT NOT NULL DEFAULT '[]',
    rdm_link TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
  )`,

  // 5. Task phases
  `CREATE TABLE IF NOT EXISTS task_phases (
    id TEXT PRIMARY KEY NOT NULL,
    task_id TEXT NOT NULL,
    phase TEXT NOT NULL,
    planned_date TEXT,
    actual_date TEXT,
    conclusion TEXT,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,

  // 6. Task attachments
  `CREATE TABLE IF NOT EXISTS task_attachments (
    id TEXT PRIMARY KEY NOT NULL,
    task_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_type TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,

  // 7. Task dependencies
  `CREATE TABLE IF NOT EXISTS task_dependencies (
    id TEXT PRIMARY KEY NOT NULL,
    predecessor_id TEXT NOT NULL,
    successor_id TEXT NOT NULL,
    dependency_type TEXT NOT NULL DEFAULT 'FS',
    created_at TEXT NOT NULL,
    UNIQUE(predecessor_id, successor_id),
    FOREIGN KEY (predecessor_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (successor_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,

  // 8. Task comments
  `CREATE TABLE IF NOT EXISTS task_comments (
    id TEXT PRIMARY KEY NOT NULL,
    task_id TEXT NOT NULL,
    content TEXT NOT NULL,
    author TEXT NOT NULL,
    created_at TEXT NOT NULL,
    reply_to_id TEXT,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,

  // 9. Comment attachments
  `CREATE TABLE IF NOT EXISTS comment_attachments (
    id TEXT PRIMARY KEY NOT NULL,
    comment_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_type TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    FOREIGN KEY (comment_id) REFERENCES task_comments(id) ON DELETE CASCADE
  )`,

  // 10. Operation history
  `CREATE TABLE IF NOT EXISTS operation_history (
    id TEXT PRIMARY KEY NOT NULL,
    task_id TEXT NOT NULL,
    operation_type TEXT NOT NULL,
    changes TEXT,
    operator TEXT NOT NULL,
    operated_at TEXT NOT NULL,
    notes TEXT,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,

  // 11. Personal tasks
  `CREATE TABLE IF NOT EXISTS personal_tasks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    list_name TEXT,
    priority TEXT,
    due_date TEXT,
    reminder_time TEXT,
    tags TEXT NOT NULL DEFAULT '[]',
    repeat_rule TEXT NOT NULL DEFAULT 'none',
    is_completed INTEGER NOT NULL DEFAULT 0,
    related_project_task_id TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,

  // 12. Checklist items
  `CREATE TABLE IF NOT EXISTS checklist_items (
    id TEXT PRIMARY KEY NOT NULL,
    personal_task_id TEXT NOT NULL,
    text TEXT NOT NULL,
    is_completed INTEGER NOT NULL DEFAULT 0,
    \`order\` INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (personal_task_id) REFERENCES personal_tasks(id) ON DELETE CASCADE
  )`,

  // 13. AI model configs
  `CREATE TABLE IF NOT EXISTS ai_configs (
    id TEXT PRIMARY KEY NOT NULL,
    provider TEXT NOT NULL,
    api_key TEXT NOT NULL,
    api_url TEXT,
    model TEXT NOT NULL,
    is_preferred INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  // 14. AI models (available models per provider)
  `CREATE TABLE IF NOT EXISTS ai_models (
    id TEXT PRIMARY KEY NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    display_name TEXT NOT NULL,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    UNIQUE(provider, model)
  )`,

  // 15. Notifications
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    task_id TEXT,
    demand_code TEXT,
    user_id TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
  )`,

  // 16. Knowledge base pages
  `CREATE TABLE IF NOT EXISTS kb_pages (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL DEFAULT 'Untitled',
    icon TEXT,
    parent_id TEXT,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (parent_id) REFERENCES kb_pages(id) ON DELETE SET NULL
  )`,

  // 17. Knowledge base blocks
  `CREATE TABLE IF NOT EXISTS kb_blocks (
    id TEXT PRIMARY KEY NOT NULL,
    page_id TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'text',
    content TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (page_id) REFERENCES kb_pages(id) ON DELETE CASCADE
  )`,

  // 18. Knowledge base databases (embedded tables)
  `CREATE TABLE IF NOT EXISTS kb_databases (
    id TEXT PRIMARY KEY NOT NULL,
    page_id TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT 'Untitled Database',
    schema TEXT NOT NULL DEFAULT '[]',
    view_type TEXT NOT NULL DEFAULT 'table',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (page_id) REFERENCES kb_pages(id) ON DELETE CASCADE
  )`,

  // 19. Knowledge base database records
  `CREATE TABLE IF NOT EXISTS kb_database_records (
    id TEXT PRIMARY KEY NOT NULL,
    database_id TEXT NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (database_id) REFERENCES kb_databases(id) ON DELETE CASCADE
  )`,

  // 20. KB tags
  `CREATE TABLE IF NOT EXISTS kb_tags (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL UNIQUE,
    color TEXT,
    created_at TEXT NOT NULL
  )`,

  // 21. KB page-tag junction
  `CREATE TABLE IF NOT EXISTS kb_page_tags (
    page_id TEXT NOT NULL,
    tag_id TEXT NOT NULL,
    PRIMARY KEY (page_id, tag_id),
    FOREIGN KEY (page_id) REFERENCES kb_pages(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES kb_tags(id) ON DELETE CASCADE
  )`,

  // 22. Personal task lists (standalone — no placeholder tasks)
  `CREATE TABLE IF NOT EXISTS personal_lists (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    created_by TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,

  // 23. Meeting minutes
  `CREATE TABLE IF NOT EXISTS meeting_minutes (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT,
    title TEXT NOT NULL,
    meeting_date TEXT NOT NULL,
    meeting_time TEXT,
    meeting_location TEXT,
    host TEXT,
    attendees TEXT DEFAULT '[]',
    absentees TEXT DEFAULT '[]',
    distribution TEXT,
    agenda TEXT,
    content TEXT,
    resolutions TEXT DEFAULT '[]',
    action_items TEXT DEFAULT '[]',
    recorder TEXT,
    reviewer TEXT,
    approver TEXT,
    recording_path TEXT,
    recording_duration INTEGER DEFAULT 0,
    ai_summary TEXT,
    ai_raw_transcript TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS task_progress (
    id TEXT PRIMARY KEY NOT NULL,
    task_id TEXT NOT NULL,
    week_start TEXT NOT NULL,
    week_end TEXT NOT NULL,
    progress TEXT DEFAULT '',
    plan TEXT DEFAULT '',
    operator TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )`,
  // 24. Skills (AI prompt templates)
  `CREATE TABLE IF NOT EXISTS skills (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    description TEXT DEFAULT '',
    version TEXT DEFAULT '1.0.0',
    author TEXT DEFAULT '',
    prompt TEXT NOT NULL,
    parameters TEXT DEFAULT '[]',
    triggers TEXT DEFAULT '[]',
    enabled INTEGER NOT NULL DEFAULT 1,
    built_in INTEGER NOT NULL DEFAULT 0,
    icon TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
];

// ============================================================
// FTS5 virtual tables for knowledge base full-text search
// ============================================================

const FTS5_KB_VIRTUAL_TABLES: string[] = [
  `CREATE VIRTUAL TABLE IF NOT EXISTS fts_kb_pages USING fts5(
    title, icon,
    content='kb_pages',
    content_rowid='rowid'
  )`,
  `CREATE VIRTUAL TABLE IF NOT EXISTS fts_kb_blocks USING fts5(
    content, type,
    content='kb_blocks',
    content_rowid='rowid'
  )`,
];

const FTS5_KB_TRIGGERS: string[] = [
  `CREATE TRIGGER IF NOT EXISTS fts_kb_pages_ai AFTER INSERT ON kb_pages BEGIN
    INSERT INTO fts_kb_pages(rowid, title, icon) VALUES (new.rowid, new.title, new.icon);
  END`,
  `CREATE TRIGGER IF NOT EXISTS fts_kb_pages_ad AFTER DELETE ON kb_pages BEGIN
    INSERT INTO fts_kb_pages(fts_kb_pages, rowid, title, icon) VALUES('delete', old.rowid, old.title, old.icon);
  END`,
  `CREATE TRIGGER IF NOT EXISTS fts_kb_pages_au AFTER UPDATE ON kb_pages BEGIN
    INSERT INTO fts_kb_pages(fts_kb_pages, rowid, title, icon) VALUES('delete', old.rowid, old.title, old.icon);
    INSERT INTO fts_kb_pages(rowid, title, icon) VALUES (new.rowid, new.title, new.icon);
  END`,
  `CREATE TRIGGER IF NOT EXISTS fts_kb_blocks_ai AFTER INSERT ON kb_blocks BEGIN
    INSERT INTO fts_kb_blocks(rowid, content, type) VALUES (new.rowid, new.content, new.type);
  END`,
  `CREATE TRIGGER IF NOT EXISTS fts_kb_blocks_ad AFTER DELETE ON kb_blocks BEGIN
    INSERT INTO fts_kb_blocks(fts_kb_blocks, rowid, content, type) VALUES('delete', old.rowid, old.content, old.type);
  END`,
  `CREATE TRIGGER IF NOT EXISTS fts_kb_blocks_au AFTER UPDATE ON kb_blocks BEGIN
    INSERT INTO fts_kb_blocks(fts_kb_blocks, rowid, content, type) VALUES('delete', old.rowid, old.content, old.type);
    INSERT INTO fts_kb_blocks(rowid, content, type) VALUES (new.rowid, new.content, new.type);
  END`,
];

const INDEX_STATEMENTS: string[] = [
  'CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(priority)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_developer ON tasks(developer)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_demand_code ON tasks(demand_code)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_planned_start ON tasks(planned_start_date)',
  'CREATE INDEX IF NOT EXISTS idx_task_phases_task ON task_phases(task_id)',
  'CREATE INDEX IF NOT EXISTS idx_task_phases_task_phase ON task_phases(task_id, phase)',
  'CREATE INDEX IF NOT EXISTS idx_personal_tasks_user ON personal_tasks(created_by)',
  'CREATE INDEX IF NOT EXISTS idx_personal_tasks_status ON personal_tasks(status)',
  'CREATE INDEX IF NOT EXISTS idx_personal_tasks_list ON personal_tasks(list_name)',
  'CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(user_id, is_read)',
  'CREATE INDEX IF NOT EXISTS idx_operation_history_task ON operation_history(task_id)',
  'CREATE INDEX IF NOT EXISTS idx_task_comments_task ON task_comments(task_id)',
  'CREATE INDEX IF NOT EXISTS idx_checklist_task ON checklist_items(personal_task_id)',
  'CREATE INDEX IF NOT EXISTS idx_kb_blocks_page ON kb_blocks(page_id)',
  'CREATE INDEX IF NOT EXISTS idx_kb_pages_parent ON kb_pages(parent_id)',
  'CREATE INDEX IF NOT EXISTS idx_kb_records_db ON kb_database_records(database_id)',
  'CREATE INDEX IF NOT EXISTS idx_meeting_project ON meeting_minutes(project_id)',
  'CREATE INDEX IF NOT EXISTS idx_meeting_date ON meeting_minutes(meeting_date)',
  'CREATE INDEX IF NOT EXISTS idx_ai_configs_provider ON ai_configs(provider)',
  'CREATE INDEX IF NOT EXISTS idx_task_dependencies_task ON task_dependencies(task_id)',
  'CREATE INDEX IF NOT EXISTS idx_task_dependencies_depends ON task_dependencies(depends_on_task_id)',
];

const REQUIRED_TABLES = [
  'users', 'portfolios', 'projects', 'tasks',
  'task_phases', 'task_attachments', 'task_dependencies',
  'task_comments', 'comment_attachments', 'operation_history',
  'personal_tasks', 'checklist_items', 'ai_configs', 'ai_models',
  'notifications', 'kb_pages', 'kb_blocks', 'kb_databases',
  'kb_database_records',
  'kb_tags', 'kb_page_tags',
  'personal_lists',
  'meeting_minutes',
];

// ============================================================
// Initialization — async (WASM loading is async)
// ============================================================

async function getExistingTables(database: WrappedDatabase): Promise<Set<string>> {
  const rows = await database.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'"
  ).all();
  return new Set(rows.map((r: any) => r.name));
}

export async function initDatabase(): Promise<WrappedDatabase | null> {
  if (db) return db;

  const MAX_RETRIES = 2;
  const dbPath = getDbFilePath();
  console.log('[DB] Database path:', dbPath);

  for (let retry = 0; retry <= MAX_RETRIES; retry++) {
    if (retry > 0) {
      console.log(`[DB] === Retry ${retry}/${MAX_RETRIES} — rebuilding database ===`);
      // Delete the corrupt database file
      if (db) {
        try { db.close(); } catch (_) { /* best-effort — db may already be corrupt */ }
        db = null;
      }
      try {
        if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
      } catch (e: any) {
        console.warn('[DB] Could not delete corrupt DB file:', e.message);
      }
    }

    try {
      console.log('[DB] Opening database...');

      // Step 1: Load/create the database (WASM loaded from embedded base64)
      db = await openDatabase(dbPath);
      console.log('[DB] Database opened');

      // Step 2: Enable WAL mode for better concurrent access
      db.pragma('journal_mode', 'WAL');
      db.pragma('foreign_keys', 'ON');

      // Step 3: Create all tables
      console.log(`[DB] Creating ${TABLE_STATEMENTS.length} tables...`);
      const failed: string[] = [];

      for (let i = 0; i < TABLE_STATEMENTS.length; i++) {
        try {
          await db.exec(TABLE_STATEMENTS[i]);
        } catch (e: any) {
          const msg = e.message || String(e);
          if (!msg.includes('already exists')) {
            console.error(`[DB] ❌ Table ${i + 1} FAILED: ${msg.substring(0, 200)}`);
            failed.push(TABLE_STATEMENTS[i]);
          }
        }
      }

      // Step 4: Retry failed statements
      if (failed.length > 0) {
        console.log(`[DB] Retrying ${failed.length} failed statements...`);
        for (const sql of failed) {
          try {
            await db.exec(sql);
            console.log('[DB] ✅ Retry succeeded');
          } catch (e: any) {
            console.error('[DB] ❌ Retry FAILED:', e.message.substring(0, 200));
          }
        }
      }

      // Step 5: Create FTS5 virtual tables for KB (best-effort — FTS5 may not be available)
      // 关键：先创建虚拟表，成功后才创建触发器，防止触发器引用不存在的 FTS 表
      // 先清理旧的孤儿触发器（旧版本创建的 FTS5 触发器可能引用已不存在的 FTS 表）
      const ORPHAN_TRIGGERS = ['fts_kb_pages_ai', 'fts_kb_pages_ad', 'fts_kb_pages_au', 'fts_kb_blocks_ai', 'fts_kb_blocks_ad', 'fts_kb_blocks_au'];
      for (const t of ORPHAN_TRIGGERS) {
        try { await db.exec(`DROP TRIGGER IF EXISTS ${t}`); } catch { /* non-critical cleanup */ }
      }
      let fts5Available = true;
      for (let i = 0; i < FTS5_KB_VIRTUAL_TABLES.length; i++) {
        try {
          await db.exec(FTS5_KB_VIRTUAL_TABLES[i]);
          console.log(`[DB] ✅ FTS5 virtual table ${i + 1} created`);
        } catch (e: any) {
          fts5Available = false;
          console.warn(`[DB] ⚠️ FTS5 virtual table ${i + 1} failed (non-critical): ${(e.message || String(e)).substring(0, 120)}`);
        }
      }
      // 只有在 FTS5 虚拟表创建成功后才创建同步触发器
      if (fts5Available) {
        console.log(`[DB] Creating ${FTS5_KB_TRIGGERS.length} FTS5 sync triggers...`);
        for (let i = 0; i < FTS5_KB_TRIGGERS.length; i++) {
          try {
            await db.exec(FTS5_KB_TRIGGERS[i]);
          } catch (e: any) {
            console.warn(`[DB] ⚠️ FTS5 trigger ${i + 1} failed: ${(e.message || String(e)).substring(0, 120)}`);
          }
        }
        // Populate FTS5 indexes with existing KB data
        try {
          await db.exec('INSERT INTO fts_kb_pages(rowid, title, icon) SELECT rowid, title, icon FROM kb_pages');
        } catch (_) { /* empty table or FTS5 content sync — non-critical */ }
        try {
          await db.exec('INSERT INTO fts_kb_blocks(rowid, content, type) SELECT rowid, content, type FROM kb_blocks');
        } catch (_) { /* empty table or FTS5 content sync — non-critical */ }
      } else {
        console.log('[DB] ℹ️ FTS5 not available — skipping triggers and index population');
        // FTS5 不可用时，清理可能残留的旧触发器（防止升级场景下的残留触发器报错）
        try {
          await db.exec('DROP TRIGGER IF EXISTS fts_kb_pages_ai');
          await db.exec('DROP TRIGGER IF EXISTS fts_kb_pages_ad');
          await db.exec('DROP TRIGGER IF EXISTS fts_kb_pages_au');
          await db.exec('DROP TRIGGER IF EXISTS fts_kb_blocks_ai');
          await db.exec('DROP TRIGGER IF EXISTS fts_kb_blocks_ad');
          await db.exec('DROP TRIGGER IF EXISTS fts_kb_blocks_au');
          console.log('[DB] ✅ Cleaned up any existing FTS5 triggers');
        } catch (_) { /* cleanup best-effort */ }
      }

      // Step 5b: Create performance indexes
      console.log(`[DB] Creating ${INDEX_STATEMENTS.length} performance indexes...`);
      for (const sql of INDEX_STATEMENTS) {
        try { await db.exec(sql); } catch (_) { /* index may already exist */ }
      }

      // Step 6: Verify all tables exist
      const existingNames = await getExistingTables(db);
      console.log(`[DB] Tables found: ${existingNames.size} — [${[...existingNames].sort().join(', ')}]`);

      const missingTables = REQUIRED_TABLES.filter(t => !existingNames.has(t));
      if (missingTables.length > 0) {
        const msg = `Missing tables after retry: ${missingTables.join(', ')}`;
        console.error(`[DB] ${msg}`);
        if (retry < MAX_RETRIES) {
          continue; // Delete database and retry
        }
        throw new Error(msg);
      }

      // Step 7: Migrate personal_tasks — add new columns if missing
      const ptColumns = await db.prepare("PRAGMA table_info(personal_tasks)").all();
      const ptColumnNames = ptColumns.map((c: any) => c.name);
      const personalTaskMigrations = [];
      if (!ptColumnNames.includes('start_time')) personalTaskMigrations.push('ALTER TABLE personal_tasks ADD COLUMN start_time TEXT');
      if (!ptColumnNames.includes('end_time')) personalTaskMigrations.push('ALTER TABLE personal_tasks ADD COLUMN end_time TEXT');
      if (!ptColumnNames.includes('notes')) personalTaskMigrations.push('ALTER TABLE personal_tasks ADD COLUMN notes TEXT');
      for (const sql of personalTaskMigrations) {
        try { await db.exec(sql); console.log(`[DB] ✅ ${sql}`); }
        catch (e: any) { console.warn(`[DB] ⚠️ ${sql}: ${e.message}`); }
      }

      // Step 8: Migrate tasks table — add planned_end_date if missing
      const taskColumns = await db.prepare("PRAGMA table_info(tasks)").all();
      const taskColumnNames = taskColumns.map((c: any) => c.name);
      if (!taskColumnNames.includes('planned_end_date')) {
        try {
          await db.exec('ALTER TABLE tasks ADD COLUMN planned_end_date TEXT');
          console.log('[DB] ✅ Added planned_end_date column to tasks');
        } catch (e: any) {
          console.warn(`[DB] ⚠️ Failed to add planned_end_date: ${e.message}`);
        }
      }

      // Step 9: Save to disk
      db.save();
      console.log('[DB] Database saved to disk');

      initError = null;
      console.log(`[DB] ✅ Database initialized successfully with ${existingNames.size} tables`);
      return db;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error(`[DB] ❌ Init attempt ${retry + 1} FAILED:`, errorMsg);

      if (retry < MAX_RETRIES) {
        if (db) {
          try { db.close(); } catch (_) { /* best-effort cleanup before retry */ }
          db = null;
        }
        continue;
      }

      initError = errorMsg;
      console.error('[DB] Stack:', error instanceof Error ? error.stack : 'N/A');
      if (db) {
        try { db.close(); } catch (_) { /* best-effort cleanup after all retries exhausted */ }
        db = null;
      }
      return null;
    }
  }

  return null;
}

// ============================================================
// Accessors
// ============================================================

export function isDatabaseReady(): boolean {
  return db !== null;
}

export function getInitError(): string | null {
  return initError;
}

export function getDb(): WrappedDatabase {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

export function getSqlite(): WrappedDatabase {
  return getDb();
}

export async function closeDatabase(): Promise<void> {
  if (db) {
    console.log('[DB] Closing database');
    try {
      db.close();
    } catch (e) {
      console.error('[DB] Error closing database:', e);
    }
    db = null;
  }
}

export function getDatabasePath(): string {
  return getDbFilePath();
}

export async function checkDatabaseIntegrity(): Promise<boolean> {
  if (!db) return false;
  try {
    // sql.js PRAGMA integrity_check returns a result
    const rows = db.pragma('integrity_check');
    return rows === 'ok';
  } catch {
    // PRAGMA integrity_check can fail on non-sql.js databases or when db is uninitialized
    return false;
  }
}
