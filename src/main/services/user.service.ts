/**
 * TaskFlow — User Service (sql.js)
 */

import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';
import { hashPassword } from './auth.service';
import type { UserSafe } from '../../shared/types/user';
import type { UserRole } from '../../shared/types/common';

function toUserSafe(row: Record<string, any>): UserSafe {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName || row.display_name,
    role: row.role,
    projectIds: (row.projectIds || row.project_ids) ? JSON.parse(row.projectIds || row.project_ids) : [],
    status: row.status,
    createdAt: row.createdAt || row.created_at,
    lastLoginAt: row.lastLoginAt || row.last_login_at || undefined,
  };
}

export async function listUsers(): Promise<UserSafe[]> {
  const db = getDb();
  const allUsers = await db.prepare('SELECT * FROM users').all();
  return allUsers.map(toUserSafe);
}

export async function getUser(id: string): Promise<UserSafe | null> {
  const db = getDb();
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return user ? toUserSafe(user) : null;
}

export async function createUser(data: {
  username: string; password: string; displayName: string; role: UserRole; projectIds?: string[];
}): Promise<UserSafe> {
  const db = getDb();
  const existing = await db.prepare('SELECT id FROM users WHERE username = ?').get(data.username);
  if (existing) throw new Error(`用户名 "${data.username}" 已存在`);
  if (data.password.length < 6) throw new Error('密码长度不能少于6位');

  const now = new Date().toISOString();
  const newId = uuidv4();
  await db.prepare(`
    INSERT INTO users (id, username, password_hash, display_name, role, project_ids, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(newId, data.username, hashPassword(data.password), data.displayName, data.role, JSON.stringify(data.projectIds || []), 'active', now);

  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(newId);
  return toUserSafe(user!);
}

export async function updateUser(id: string, data: {
  displayName?: string; role?: UserRole; projectIds?: string[]; status?: 'active' | 'disabled';
}): Promise<UserSafe> {
  const db = getDb();
  const existing = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) throw new Error('用户不存在');

  const sets: string[] = [];
  const params: any[] = [];
  if (data.displayName !== undefined) { sets.push('display_name = ?'); params.push(data.displayName); }
  if (data.role !== undefined) { sets.push('role = ?'); params.push(data.role); }
  if (data.projectIds !== undefined) { sets.push('project_ids = ?'); params.push(JSON.stringify(data.projectIds)); }
  if (data.status !== undefined) { sets.push('status = ?'); params.push(data.status); }

  if (sets.length === 0) return toUserSafe(existing);

  params.push(id);
  await db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...params);

  const updated = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return toUserSafe(updated!);
}

export async function deleteUser(id: string): Promise<void> {
  const db = getDb();
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) throw new Error('用户不存在');
  if (user.role === 'system_admin') {
    const admins = await db.prepare("SELECT id FROM users WHERE role = 'system_admin' AND status = 'active'").all();
    if (admins.length <= 1) throw new Error('不能删除最后一个系统管理员');
  }
  await db.prepare('DELETE FROM users WHERE id = ?').run(id);
}
