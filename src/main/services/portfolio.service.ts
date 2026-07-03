/**
 * TaskFlow — Portfolio Service (sql.js)
 */

import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';
import type { PortfolioStatus } from '../../shared/types/common';

export async function listPortfolios(filters?: { status?: PortfolioStatus }): Promise<any[]> {
  const db = getDb();
  if (filters?.status) return await db.prepare('SELECT * FROM portfolios WHERE status = ?').all(filters.status);
  return await db.prepare('SELECT * FROM portfolios').all();
}

export async function getPortfolio(id: string): Promise<any> {
  const db = getDb();
  const p = await db.prepare('SELECT * FROM portfolios WHERE id = ?').get(id);
  if (!p) throw new Error('项目集不存在');
  return p;
}

export async function createPortfolio(data: {
  name: string; description?: string; manager: string; status?: PortfolioStatus;
}): Promise<any> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = uuidv4();
  await db.prepare(
    'INSERT INTO portfolios (id, name, description, manager, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, data.name, data.description || null, data.manager, data.status || 'PLANNING', now, now);
  return await db.prepare('SELECT * FROM portfolios WHERE id = ?').get(id)!;
}

export async function updatePortfolio(id: string, data: {
  name?: string; description?: string; manager?: string; status?: PortfolioStatus;
}): Promise<any> {
  const db = getDb();
  const existing = await db.prepare('SELECT * FROM portfolios WHERE id = ?').get(id);
  if (!existing) throw new Error('项目集不存在');
  const sets: string[] = ['updated_at = ?'];
  const params: any[] = [new Date().toISOString()];
  if (data.name !== undefined) { sets.push('name = ?'); params.push(data.name); }
  if (data.description !== undefined) { sets.push('description = ?'); params.push(data.description); }
  if (data.manager !== undefined) { sets.push('manager = ?'); params.push(data.manager); }
  if (data.status !== undefined) { sets.push('status = ?'); params.push(data.status); }
  params.push(id);
  await db.prepare(`UPDATE portfolios SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return await db.prepare('SELECT * FROM portfolios WHERE id = ?').get(id)!;
}

export async function deletePortfolio(id: string): Promise<void> {
  const db = getDb();
  if (!await db.prepare('SELECT id FROM portfolios WHERE id = ?').get(id)) throw new Error('项目集不存在');
  await db.prepare('DELETE FROM portfolios WHERE id = ?').run(id);
}

export async function getPortfolioStats(id: string): Promise<{ projectCount: number }> {
  const db = getDb();
  const row = await db.prepare('SELECT COUNT(*) as cnt FROM projects WHERE portfolio_id = ?').get(id) as any;
  return { projectCount: row?.cnt || 0 };
}
