/**
 * TaskFlow — sql.js Database Wrapper (Zero File-Path Dependency)
 *
 * WASM binary is EMBEDDED as base64 in wasm-binary.ts.
 * NO file path resolution needed — works everywhere (asar, dev, etc.)
 *
 * API: WrappedDatabase / WrappedStatement (matches better-sqlite3 pattern)
 * All methods are async — compatible with existing service code.
 */

import initSqlJs, { SqlJsStatic, Database as SqlJsDb, Statement as SqlJsStmt, QueryExecResult } from 'sql.js';
import { SQL_WASM_BASE64 } from './wasm-binary';
import * as fs from 'fs';
import * as path from 'path';

// ============================================================
// Types
// ============================================================

export type RunResult = { changes: number; lastInsertRowid: number | bigint };

// ============================================================
// snake_case → camelCase
// ============================================================

function snakeToCamel(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

/**
 * Represents a raw database row with snake_case column names.
 * Keys are column names, values are SQLite-native types (string, number, null, Uint8Array)
 * or nested objects (for sub-queries / JSON columns).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DbRow = Record<string, string | number | null | Uint8Array | Record<string, any>>;

/**
 * Normalizes a raw database row from snake_case to camelCase.
 *
 * @typeParam T - The expected shape of the normalized row. Defaults to `DbRow`
 *   for type-safe access to common database fields. Pass a specific interface
 *   (e.g., `normalizeRow<Task>(row)`) when the row shape is known.
 *   Pass `Record<string, any>` explicitly when dealing with arbitrary rows.
 */
export function normalizeRow<T extends DbRow | Record<string, any> = DbRow>(obj: Record<string, any>): T {
  const result: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    const camelKey = key === 'id' ? 'id' : snakeToCamel(key);
    const val = obj[key];
    if (val !== null && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date) && !Buffer.isBuffer(val)) {
      result[camelKey] = normalizeRow(val);
    } else {
      result[camelKey] = val;
    }
  }
  return result as T;
}

// ============================================================
// Wrapped Statement (sync — sql.js is sync after init)
// ============================================================

export class WrappedStatement {
  private db: SqlJsDb;
  private sql: string;

  constructor(db: SqlJsDb, sql: string) {
    this.db = db;
    this.sql = sql;
  }

  /** Bind and run — return all rows as objects */
  async all(...params: any[]): Promise<Record<string, any>[]> {
    try {
      const flat = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
      const stmt = this.db.prepare(this.sql);
      if (flat.length > 0) stmt.bind(flat);
      const rows: Record<string, any>[] = [];
      while (stmt.step()) {
        rows.push(normalizeRow(stmt.getAsObject()));
      }
      stmt.free();
      return rows;
    } catch (e: any) {
      throw new Error(`SQL Error [all]: ${e.message}\nSQL: ${this.sql.substring(0, 200)}`);
    }
  }

  /** Bind and run — return first row */
  async get(...params: any[]): Promise<Record<string, any> | undefined> {
    try {
      const flat = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
      const stmt = this.db.prepare(this.sql);
      if (flat.length > 0) stmt.bind(flat);
      let row: Record<string, any> | undefined;
      if (stmt.step()) {
        row = normalizeRow(stmt.getAsObject());
      }
      stmt.free();
      return row;
    } catch (e: any) {
      throw new Error(`SQL Error [get]: ${e.message}\nSQL: ${this.sql.substring(0, 200)}`);
    }
  }

  /** Bind and run — return changes + lastInsertRowid */
  async run(...params: any[]): Promise<RunResult> {
    try {
      const flat = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
      this.db.run(this.sql, flat);
      // Get last insert id
      const lastIdRows = this.db.exec('SELECT last_insert_rowid() as id');
      const lastId = lastIdRows.length > 0 ? lastIdRows[0].values[0]?.[0] : 0;
      const result = {
        changes: this.db.getRowsModified(),
        lastInsertRowid: typeof lastId === 'bigint' ? lastId : (Number(lastId) || 0),
      };
      // Trigger auto-save on mutations
      if (this.mutationCallback) this.mutationCallback();
      return result;
    } catch (e: any) {
      throw new Error(`SQL Error [run]: ${e.message}\nSQL: ${this.sql.substring(0, 200)}`);
    }
  }

  /** Set mutation callback for auto-save */
  setMutationCallback(cb: () => void): void {
    this.mutationCallback = cb;
  }

  private mutationCallback: (() => void) | null = null;
}

// ============================================================
// Wrapped Database
// ============================================================

export class WrappedDatabase {
  private db: SqlJsDb;
  private dbPath: string;
  private autoSaveEnabled: boolean = true;
  private saveTimeout: NodeJS.Timeout | null = null;

  constructor(db: SqlJsDb, dbPath: string) {
    this.db = db;
    this.dbPath = dbPath;
  }

  prepare(sql: string): WrappedStatement {
    const stmt = new WrappedStatement(this.db, sql);
    stmt.setMutationCallback(() => this.scheduleAutoSave());
    return stmt;
  }

  /** Execute multi-statement SQL */
  async exec(sql: string): Promise<void> {
    try {
      this.db.exec(sql);
      this.scheduleAutoSave();
    } catch (e: any) {
      throw new Error(`SQL Error [exec]: ${e.message}\nSQL: ${sql.substring(0, 200)}`);
    }
  }

  // ---- Persistence (save to disk) ----

  /** Export database to Uint8Array */
  exportToBinary(): Uint8Array {
    return this.db.export();
  }

  /** Save database to disk */
  save(): void {
    if (!this.dbPath) return;
    try {
      const dir = path.dirname(this.dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const data = Buffer.from(this.db.export());
      fs.writeFileSync(this.dbPath, data);
    } catch (e: any) {
      console.error('[DB-WRAPPER] Failed to save database:', e.message);
    }
  }

  /** Schedule auto-save (200ms debounce) */
  private scheduleAutoSave(): void {
    if (!this.autoSaveEnabled || !this.dbPath) return;
    if (this.saveTimeout) clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => {
      this.save();
      this.saveTimeout = null;
    }, 200);
  }

  /** Force immediate save */
  saveNow(): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    this.save();
  }

  /** Disable auto-save (for backup) */
  disableAutoSave(): void { this.autoSaveEnabled = false; }
  enableAutoSave(): void { this.autoSaveEnabled = true; }

  // ---- PRAGMA (SQLite compatibility) ----

  /** Whitelist of allowed PRAGMA keys (prevents SQL injection) */
  private static readonly ALLOWED_PRAGMA_KEYS = new Set([
    'journal_mode', 'page_size', 'cache_size', 'synchronous',
    'foreign_keys', 'temp_store', 'auto_vacuum', 'user_version',
    'schema_version', 'application_id', 'encoding', 'integrity_check',
    'quick_check', 'table_info',
  ]);

  pragma(key: string, value?: string | number): any {
    // Sanitize: only allow alphanumeric + underscore
    const sanitizedKey = key.replace(/[^a-zA-Z0-9_]/g, '');
    if (!sanitizedKey || !WrappedDatabase.ALLOWED_PRAGMA_KEYS.has(sanitizedKey)) {
      console.warn(`[DB-WRAPPER] Blocked PRAGMA with non-whitelisted key: "${key}"`);
      return undefined;
    }
    try {
      if (value !== undefined) {
        const strValue = String(value).replace(/[^a-zA-Z0-9_\-.,]/g, '');
        this.db.run(`PRAGMA ${sanitizedKey} = ${strValue}`);
        return undefined;
      }
      const rows = this.db.exec(`PRAGMA ${sanitizedKey}`);
      if (rows.length > 0 && rows[0].values.length > 0) {
        return rows[0].values[0][0];
      }
      return undefined;
    } catch {
      return undefined;
    }
  }

  // ---- Close ----

  close(): void {
    this.saveNow();
    if (this.saveTimeout) clearTimeout(this.saveTimeout);
  }

  getDbPath(): string { return this.dbPath; }

  /** Raw sql.js database (for advanced use) */
  getRawDb(): SqlJsDb { return this.db; }
}

// ============================================================
// Factory
// ============================================================

let SQL: SqlJsStatic | null = null;

/**
 * Initialize sql.js with embedded WASM (zero file path dependency).
 * Returns the SqlJsStatic instance — reused for all databases.
 */
async function getSQL(): Promise<SqlJsStatic> {
  if (SQL) return SQL;

  console.log('[DB-WRAPPER] Initializing sql.js with embedded WASM...');
  const wasmBinary = Buffer.from(SQL_WASM_BASE64, 'base64');
  console.log(`[DB-WRAPPER] WASM binary size: ${wasmBinary.length} bytes`);

  SQL = await initSqlJs({ wasmBinary });
  console.log('[DB-WRAPPER] sql.js initialized successfully');
  return SQL;
}

/**
 * Open or create a SQLite database.
 * If a file exists at dbPath, loads it. Otherwise creates a new empty database.
 */
export async function openDatabase(dbPath: string): Promise<WrappedDatabase> {
  const s = await getSQL();
  let db: SqlJsDb | null = null;

  if (fs.existsSync(dbPath)) {
    try {
      const buffer = fs.readFileSync(dbPath);
      // Verify the buffer is valid by attempting to use it
      if (buffer.length === 0) throw new Error('Empty database file');
      db = new s.Database(buffer);
      // Quick sanity check — try to read sqlite_master
      try {
        const testRows = db.exec("SELECT count(*) FROM sqlite_master");
        if (testRows.length === 0) throw new Error('Not a valid database');
      } catch {
        // Failed to read sqlite_master on existing DB — fall through to outer catch
        if (db) { try { db.close(); } catch (_) { /* best-effort cleanup */ } }
        throw new Error('Database validation failed');
      }
      console.log(`[DB-WRAPPER] Database loaded from: ${dbPath} (${buffer.length} bytes)`);
    } catch (e: any) {
      console.warn(`[DB-WRAPPER] Failed to load existing database, DELETING and recreating: ${e.message}`);
      try { db?.close(); } catch (_) { /* best-effort cleanup — db is likely corrupt */ }
      try { fs.unlinkSync(dbPath); console.log('[DB-WRAPPER] Corrupted database file deleted'); } catch (_) { /* may not exist or be locked */ }
      db = new s.Database();
    }
  } else {
    console.log(`[DB-WRAPPER] No existing database found, creating new`);
    db = new s.Database();
  }

  if (!db) db = new s.Database(); // Final safety net
  return new WrappedDatabase(db, dbPath);
}

/**
 * Create a new empty in-memory database (no file).
 * Used for testing.
 */
export async function createEmptyDatabase(): Promise<WrappedDatabase> {
  const s = await getSQL();
  const db = new s.Database();
  return new WrappedDatabase(db, '');
}
