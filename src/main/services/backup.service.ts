/**
 * TaskFlow — Backup Service (Main Process)
 *
 * Handles:
 *   - Manual backup (copy sql.js database file)
 *   - Auto backup on startup (check interval)
 *   - Restore from backup (copy .db file back)
 *   - Backup file management (list, cleanup old)
 *
 * Backup file naming: taskflow-backup-{YYYYMMDD-HHmmss}.db
 * Default path: {userData}/backups/
 * Default retention: 10 most recent backups
 */

import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import { getDb, closeDatabase } from '../database';

// ============================================================
// Backup configuration
// ============================================================

const MAX_BACKUPS = 10;
const BACKUP_INTERVAL_DAYS = 1;

function getBackupDir(): string {
  const dir = path.join(app.getPath('userData'), 'backups');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function generateBackupName(): string {
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `taskflow-backup-${date}-${time}.db`;
}

// ============================================================
// Backup operations
// ============================================================

/**
 * Create a manual backup by copying the sql.js database file.
 * Returns the path to the backup file.
 */
export function createBackup(_includeAttachments?: boolean): string {
  const backupDir = getBackupDir();
  const backupName = generateBackupName();
  const backupPath = path.join(backupDir, backupName);

  try {
    // Get the sql.js database and save to backup path
    const db = getDb();
    db.saveNow(); // Flush any pending writes
    const dbPath = db.getDbPath();
    if (!dbPath || !fs.existsSync(dbPath)) {
      throw new Error('Database file not found');
    }
    fs.copyFileSync(dbPath, backupPath);
  } catch (error) {
    throw new Error(`备份失败: ${error instanceof Error ? error.message : String(error)}`);
  }

  console.log(`[Backup] Created: ${backupPath}`);

  // Clean up old backups
  cleanupOldBackups();

  return backupPath;
}

/**
 * Restore from a backup .db file.
 * This will replace the current database contents.
 * The app needs to restart after restore to reload the database.
 */
export function restoreBackup(backupPath: string): void {
  if (!fs.existsSync(backupPath)) {
    throw new Error('备份文件不存在');
  }

  try {
    // Save current db path before closing
    const db = getDb();
    const dbPath = db.getDbPath();
    if (!dbPath) {
      throw new Error('数据库路径未找到');
    }

    // Flush and close current database
    db.saveNow();
    db.close();

    // Copy backup file to database location
    fs.copyFileSync(backupPath, dbPath);
    console.log(`[Backup] Restored from: ${backupPath}`);

    // Signal that restart is required — the caller must restart the app
    throw new Error('RESTART_REQUIRED: 备份已恢复，应用需要重启以加载新数据库。请退出并重新打开 TaskFlow-AI。');
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('RESTART_REQUIRED')) {
      throw error; // Re-throw restart signal
    }
    throw new Error(`恢复失败: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * List all backup files.
 */
export function listBackups(): Array<{
  fileName: string;
  filePath: string;
  createdAt: string;
  size: number;
}> {
  const backupDir = getBackupDir();

  if (!fs.existsSync(backupDir)) {
    return [];
  }

  const files = fs.readdirSync(backupDir);
  const backups = files
    .filter((f) => f.startsWith('taskflow-backup-') && f.endsWith('.db'))
    .map((f) => {
      const filePath = path.join(backupDir, f);
      const stat = fs.statSync(filePath);
      return {
        fileName: f,
        filePath,
        createdAt: stat.mtime.toISOString(),
        size: stat.size,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return backups;
}

/**
 * Clean up old backups, keeping only the most recent ones.
 */
function cleanupOldBackups(): void {
  const backups = listBackups();
  if (backups.length > MAX_BACKUPS) {
    const toDelete = backups.slice(MAX_BACKUPS);
    for (const backup of toDelete) {
      try {
        fs.unlinkSync(backup.filePath);
        console.log(`[Backup] Cleaned up old backup: ${backup.fileName}`);
      } catch (error) {
        console.error(`[Backup] Failed to delete old backup: ${backup.fileName}`, error);
      }
    }
  }
}

/**
 * Check if an auto backup is needed based on the configured interval.
 * Returns true if a backup should be created.
 */
export function shouldAutoBackup(): boolean {
  const backups = listBackups();
  if (backups.length === 0) return true;

  const lastBackup = backups[0]; // Most recent
  const lastBackupTime = new Date(lastBackup.createdAt).getTime();
  const now = Date.now();
  const daysSinceLastBackup = (now - lastBackupTime) / (1000 * 60 * 60 * 24);

  return daysSinceLastBackup >= BACKUP_INTERVAL_DAYS;
}

/**
 * Perform auto backup if needed. Called on app startup.
 */
export function performAutoBackupIfNeeded(): void {
  try {
    if (shouldAutoBackup()) {
      createBackup();
      console.log('[Backup] Auto backup completed');
    }
  } catch (error) {
    console.error('[Backup] Auto backup failed:', error);
  }
}
