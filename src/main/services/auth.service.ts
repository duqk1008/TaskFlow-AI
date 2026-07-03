/**
 * TaskFlow — Auth Service (Main Process)
 * NOW USING: Raw SQL (sql.js) — no Drizzle ORM dependency.
 */

import bcrypt from 'bcryptjs';
import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';
import type { UserSafe } from '../../shared/types/user';

// ============================================================
// Session store (in-memory, per app instance)
// ============================================================

let currentSession: UserSafe | null = null;

// ============================================================
// Password hashing
// ============================================================

const SALT_ROUNDS = 10;

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, SALT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

// ============================================================
// User conversion
// ============================================================

function toUserSafe(row: Record<string, any>): UserSafe {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName || row.display_name, // support both for migration
    role: row.role,
    projectIds: row.projectIds ? JSON.parse(row.projectIds) : (row.project_ids ? JSON.parse(row.project_ids) : []),
    status: row.status,
    createdAt: row.createdAt || row.created_at,
    lastLoginAt: row.lastLoginAt || row.last_login_at || undefined,
  };
}

// ============================================================
// Auth operations
// ============================================================

export async function login(username: string, password: string): Promise<UserSafe> {
  const db = getDb();

  const user: any = await db.prepare('SELECT * FROM users WHERE username = ?').get(username);

  if (!user) {
    throw new Error('用户名或密码错误');
  }

  if (user.status === 'disabled') {
    throw new Error('该账号已被禁用，请联系管理员');
  }

  if (!verifyPassword(password, user.passwordHash || user.password_hash)) {
    throw new Error('用户名或密码错误');
  }

  // Update last login time
  const now = new Date().toISOString();
  await db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, user.id);

  const safeUser = toUserSafe(user);
  currentSession = safeUser;

  return safeUser;
}

export function logout(): void {
  currentSession = null;
}

export function getCurrentUser(): UserSafe | null {
  return currentSession;
}

export async function changePassword(
  userId: string,
  oldPassword: string,
  newPassword: string,
): Promise<void> {
  const db = getDb();

  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(userId);

  if (!user) {
    throw new Error('用户不存在');
  }

  if (!verifyPassword(oldPassword, user.passwordHash || user.password_hash)) {
    throw new Error('原密码错误');
  }

  if (newPassword.length < 6) {
    throw new Error('新密码长度不能少于6位');
  }

  const newHash = hashPassword(newPassword);
  await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, userId);
}

// ============================================================
// Default admin credentials
// ============================================================

/**
 * Default admin credentials (first-time setup only).
 * ⚠️ SECURITY: These are intentionally simple for development/local use.
 * In production, consider:
 *   1. Requiring password change on first login
 *   2. Generating a random password displayed once during setup
 *   3. Loading credentials from environment variables
 */
export const DEFAULT_ADMIN = {
  username: 'admin',
  password: 'admin123',
  displayName: '系统管理员',
};

// ============================================================
// Seed default admin (called during database initialization)
// ============================================================

export async function ensureDefaultAdmin(): Promise<void> {
  const db = getDb();

  const existing = await db.prepare("SELECT * FROM users WHERE role = 'system_admin' LIMIT 1").get();

  if (!existing) {
    const now = new Date().toISOString();
    const newId = uuidv4();
    const passwordHash = hashPassword(DEFAULT_ADMIN.password);

    await db.prepare(`
      INSERT INTO users (id, username, password_hash, display_name, role, project_ids, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      newId,
      DEFAULT_ADMIN.username,
      passwordHash,
      DEFAULT_ADMIN.displayName,
      'system_admin',
      '[]',
      'active',
      now,
    );

    console.log('[Auth] Default admin account created:', DEFAULT_ADMIN.username);
    try {
      db.save();
      console.log('[Auth] Admin saved to disk');
    } catch (e: any) {
      console.error('[Auth] Failed to save admin:', e.message);
    }
  } else {
    console.log('[Auth] Admin account already exists, skipping seed');
  }
}

// ============================================================
// Auto login
// ============================================================

export async function autoLogin(): Promise<UserSafe | null> {
  try {
    return await login(DEFAULT_ADMIN.username, DEFAULT_ADMIN.password);
  } catch (error) {
    console.warn('[Auth] Auto-login failed:', error);
    return null;
  }
}

// ============================================================
// First-time setup
// ============================================================

export async function hasAnyUser(): Promise<boolean> {
  const db = getDb();
  const count = await db.prepare('SELECT COUNT(*) as cnt FROM users').get() as any;
  return (count?.cnt || 0) > 0;
}

export async function createInitialAdmin(
  username: string,
  password: string,
  displayName: string,
): Promise<UserSafe> {
  const db = getDb();

  if (await hasAnyUser()) {
    throw new Error('系统已有用户，请使用管理员账号登录');
  }

  if (password.length < 6) {
    throw new Error('密码长度不能少于6位');
  }

  const now = new Date().toISOString();
  const newId = uuidv4();
  const passwordHash = hashPassword(password);

  await db.prepare(`
    INSERT INTO users (id, username, password_hash, display_name, role, project_ids, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(newId, username, passwordHash, displayName, 'system_admin', '[]', 'active', now);

  const newUser = await db.prepare('SELECT * FROM users WHERE id = ?').get(newId);
  const safeUser = toUserSafe(newUser!);
  currentSession = safeUser;

  return safeUser;
}
