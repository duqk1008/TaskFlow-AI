/**
 * TaskFlow — Backup Service Tests
 *
 * Tests backup-related logic:
 *   - Backup file name generation
 *   - Retention policy (keep last N, remove oldest)
 *   - Date formatting
 */

import { describe, it, expect } from 'vitest';

// ============================================================
// Inline utilities from backup.service.ts
// ============================================================

function formatBackupFileName(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  return `taskflow-backup-${y}${m}${d}-${h}${min}${s}.zip`;
}

function applyRetentionPolicy(
  backups: Array<{ name: string; createdAt: Date }>,
  maxKeep: number,
): Array<{ name: string; createdAt: Date }> {
  const sorted = [...backups].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return sorted.slice(0, maxKeep);
}

function isBackupDue(
  lastBackupTime: Date | null,
  intervalDays: number,
): boolean {
  if (!lastBackupTime) return true;
  const elapsed = Date.now() - lastBackupTime.getTime();
  return elapsed >= intervalDays * 86400000;
}

describe('Backup Service — file naming', () => {
  it('should generate correctly formatted backup name', () => {
    const name = formatBackupFileName();
    expect(name).toMatch(/^taskflow-backup-\d{8}-\d{6}\.zip$/);
  });

  it('should contain current date components', () => {
    const name = formatBackupFileName();
    const today = new Date();
    const y = String(today.getFullYear());
    expect(name).toContain(y);
  });
});

describe('Backup Service — retention policy', () => {
  it('should keep only the most recent N backups', () => {
    const backups = Array.from({ length: 15 }, (_, i) => ({
      name: `taskflow-backup-202605${String(10 + i).padStart(2, '0')}-120000.zip`,
      createdAt: new Date(2026, 4, 10 + i),
    }));
    const kept = applyRetentionPolicy(backups, 10);
    expect(kept).toHaveLength(10);
    // Oldest kept should be the 5th from the end (index 5 in sorted)
    expect(kept[9].createdAt.getTime()).toBeGreaterThan(backups[4].createdAt.getTime());
  });

  it('should return all backups if count <= maxKeep', () => {
    const backups = Array.from({ length: 3 }, (_, i) => ({
      name: `backup-${i}.zip`,
      createdAt: new Date(2026, 4, 10 + i),
    }));
    const kept = applyRetentionPolicy(backups, 10);
    expect(kept).toHaveLength(3);
  });

  it('should handle empty backup list', () => {
    const kept = applyRetentionPolicy([], 10);
    expect(kept).toEqual([]);
  });

  it('should sort by date descending (newest first)', () => {
    const backups = [
      { name: 'old.zip', createdAt: new Date(2026, 0, 1) },
      { name: 'new.zip', createdAt: new Date(2026, 5, 1) },
      { name: 'mid.zip', createdAt: new Date(2026, 3, 1) },
    ];
    const kept = applyRetentionPolicy(backups, 3);
    expect(kept[0].name).toBe('new.zip');
    expect(kept[2].name).toBe('old.zip');
  });
});

describe('Backup Service — backup due check', () => {
  it('should return true if no previous backup', () => {
    expect(isBackupDue(null, 1)).toBe(true);
  });

  it('should return false if backup within interval', () => {
    const recent = new Date(Date.now() - 3600000); // 1 hour ago
    expect(isBackupDue(recent, 1)).toBe(false); // 1 day interval
  });

  it('should return true if past interval', () => {
    const old = new Date(Date.now() - 3 * 86400000); // 3 days ago
    expect(isBackupDue(old, 1)).toBe(true);
  });

  it('should handle zero interval (always due)', () => {
    const recent = new Date(Date.now() - 1000); // 1 second ago
    expect(isBackupDue(recent, 0)).toBe(true);
  });
});
