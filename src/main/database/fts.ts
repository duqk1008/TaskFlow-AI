/**
 * TaskFlow — Full-Text Search (FTS5 + LIKE fallback)
 *
 * Uses FTS5 for knowledge base content when available,
 * falls back to LIKE-based search for all other content types.
 * All functions are async.
 */

import { getSqlite } from './index';

// ============================================================
// Types
// ============================================================

export interface TaskSearchResult {
  rowid: number;
  id: string;
  demandCode: string;
  description: string;
  notes: string | null;
  proposer: string;
  developer: string;
  rank: number;
}

export interface CommentSearchResult {
  rowid: number;
  id: string;
  taskId: string;
  content: string;
  author: string;
  createdAt: string;
  rank: number;
}

export interface KbPageSearchResult {
  rowid: number;
  id: string;
  title: string;
  icon: string | null;
  rank: number;
}

export interface KbBlockSearchResult {
  rowid: number;
  id: string;
  pageId: string;
  type: string;
  content: Record<string, any>;
  rank: number;
}

// ============================================================
// FTS5 Availability Check
// ============================================================

let _fts5Available: boolean | null = null;

export async function isFts5Available(): Promise<boolean> {
  if (_fts5Available !== null) return _fts5Available;
  try {
    const db = getSqlite();
    const rows = await db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'fts_kb_%'"
    ).all();
    _fts5Available = rows.length >= 2;
  } catch {
    _fts5Available = false;
  }
  return _fts5Available;
}

// ============================================================
// Task Search (LIKE-based for MySQL)
// ============================================================

export async function searchTasks(query: string, limit = 50): Promise<TaskSearchResult[]> {
  return searchTasksFallback(query, limit);
}

export async function searchTasksFallback(
  keyword: string,
  limit = 50,
): Promise<TaskSearchResult[]> {
  const db = getSqlite();
  const likePattern = `%${keyword}%`;

  const rows = await db.prepare(`
    SELECT
      id,
      demand_code AS demandCode,
      description,
      notes,
      proposer,
      developer,
      0 AS rank
    FROM tasks
    WHERE demand_code LIKE ?
       OR description LIKE ?
       OR notes LIKE ?
       OR proposer LIKE ?
       OR developer LIKE ?
    ORDER BY created_at DESC
    LIMIT ?
  `).all(likePattern, likePattern, likePattern, likePattern, likePattern, limit) as any[];

  return rows.map((row: any) => ({
    rowid: 0,
    id: row.id,
    demandCode: row.demandCode,
    description: row.description,
    notes: row.notes,
    proposer: row.proposer,
    developer: row.developer,
    rank: row.rank ?? 0,
  }));
}

// ============================================================
// Comment Search (LIKE-based for MySQL)
// ============================================================

export async function searchComments(query: string, limit = 50): Promise<CommentSearchResult[]> {
  const db = getSqlite();
  const likePattern = `%${query}%`;

  const rows = await db.prepare(`
    SELECT
      id,
      task_id AS taskId,
      content,
      author,
      created_at AS createdAt,
      0 AS rank
    FROM task_comments
    WHERE content LIKE ?
       OR author LIKE ?
    ORDER BY created_at DESC
    LIMIT ?
  `).all(likePattern, likePattern, limit) as any[];

  return rows.map((row: any) => ({
    rowid: 0,
    id: row.id,
    taskId: row.taskId,
    content: row.content,
    author: row.author,
    createdAt: row.createdAt,
    rank: row.rank ?? 0,
  }));
}

export async function searchAll(
  query: string,
  limit = 50,
): Promise<{
  tasks: TaskSearchResult[];
  comments: CommentSearchResult[];
}> {
  return {
    tasks: await searchTasks(query, limit),
    comments: await searchComments(query, limit),
  };
}

// ============================================================
// Index Management (no-op for MySQL LIKE search)
// ============================================================

export async function rebuildTaskIndex(): Promise<void> {
  console.log('[FTS] No-op (MySQL LIKE search, no FTS index)');
}

export async function rebuildCommentIndex(): Promise<void> {
  console.log('[FTS] No-op (MySQL LIKE search, no FTS index)');
}

// ============================================================
// KB Full-Text Search (FTS5 with LIKE fallback)
// ============================================================

/**
 * Sanitize a user-provided query for FTS5 MATCH syntax.
 * Removes potentially harmful operators, escapes quotes.
 */
function sanitizeFtsQuery(query: string): string {
  // FTS5 MATCH syntax supports: "phrase", AND, OR, NOT, *, -, near()
  // For safety, wrap in double quotes and append * for prefix matching
  const cleaned = query.replace(/["'()*\-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  // Use prefix matching for each word
  const words = cleaned.split(/\s+/).filter(w => w.length > 0);
  return words.map(w => `"${w}"*`).join(' ');
}

export async function searchKbPages(query: string, limit = 20): Promise<KbPageSearchResult[]> {
  const db = getSqlite();
  const likePattern = `%${query}%`;

  if (await isFts5Available()) {
    try {
      const ftsQuery = sanitizeFtsQuery(query);
      if (ftsQuery) {
        const rows = await db.prepare(`
          SELECT p.id, p.title, p.icon, f.rank
          FROM fts_kb_pages f
          JOIN kb_pages p ON p.rowid = f.rowid
          WHERE fts_kb_pages MATCH ?
          ORDER BY rank
          LIMIT ?
        `).all(ftsQuery, limit) as any[];
        return rows.map(r => ({
          rowid: 0, id: r.id, title: r.title,
          icon: r.icon ?? null, rank: r.rank ?? 0,
        }));
      }
    } catch (e: any) {
      console.warn(`[FTS] FTS5 search failed, falling back to LIKE: ${e.message}`);
    }
  }

  // LIKE fallback
  const rows = await db.prepare(`
    SELECT id, title, icon, 0 AS rank
    FROM kb_pages WHERE title LIKE ?
    ORDER BY updated_at DESC LIMIT ?
  `).all(likePattern, limit) as any[];
  return rows.map(r => ({
    rowid: 0, id: r.id, title: r.title,
    icon: r.icon ?? null, rank: 0,
  }));
}

export async function searchKbBlocks(query: string, limit = 20): Promise<KbBlockSearchResult[]> {
  const db = getSqlite();
  const likePattern = `%${query}%`;

  if (await isFts5Available()) {
    try {
      const ftsQuery = sanitizeFtsQuery(query);
      if (ftsQuery) {
        const rows = await db.prepare(`
          SELECT b.id, b.page_id AS pageId, b.type, b.content, f.rank
          FROM fts_kb_blocks f
          JOIN kb_blocks b ON b.rowid = f.rowid
          WHERE fts_kb_blocks MATCH ?
          ORDER BY rank
          LIMIT ?
        `).all(ftsQuery, limit) as any[];
        return rows.map(r => ({
          rowid: 0, id: r.id, pageId: r.pageId,
          type: r.type, content: safeParseJson(r.content), rank: r.rank ?? 0,
        }));
      }
    } catch (e: any) {
      console.warn(`[FTS] FTS5 block search failed, falling back to LIKE: ${e.message}`);
    }
  }

  // LIKE fallback
  const rows = await db.prepare(`
    SELECT b.id, b.page_id AS pageId, b.type, b.content, 0 AS rank
    FROM kb_blocks b WHERE b.content LIKE ?
    ORDER BY b.updated_at DESC LIMIT ?
  `).all(likePattern, limit) as any[];
  return rows.map(r => ({
    rowid: 0, id: r.id, pageId: r.pageId,
    type: r.type, content: safeParseJson(r.content), rank: 0,
  }));
}

function safeParseJson(value: any): Record<string, any> {
  if (typeof value === 'object' && value !== null) return value;
  try { return JSON.parse(value); } catch { return {}; }
}

export async function rebuildKbIndex(): Promise<void> {
  if (!(await isFts5Available())) {
    console.log('[FTS] FTS5 not available, skipping KB index rebuild');
    return;
  }
  try {
    const db = getSqlite();
    // Rebuild FTS5 indexes from source tables
    await db.exec('INSERT INTO fts_kb_pages(fts_kb_pages) VALUES(\'rebuild\')');
    await db.exec('INSERT INTO fts_kb_blocks(fts_kb_blocks) VALUES(\'rebuild\')');
    console.log('[FTS] KB FTS5 indexes rebuilt');
  } catch (e: any) {
    console.warn(`[FTS] KB index rebuild failed: ${e.message}`);
  }
}

export async function rebuildAllIndexes(): Promise<void> {
  console.log('[FTS] Rebuilding all indexes...');
  await rebuildKbIndex();
  console.log('[FTS] All indexes rebuilt');
}

export async function optimizeIndexes(): Promise<void> {
  if (!(await isFts5Available())) return;
  try {
    const db = getSqlite();
    await db.exec('INSERT INTO fts_kb_pages(fts_kb_pages) VALUES(\'optimize\')');
    await db.exec('INSERT INTO fts_kb_blocks(fts_kb_blocks) VALUES(\'optimize\')');
    console.log('[FTS] FTS5 indexes optimized');
  } catch (e: any) {
    console.warn(`[FTS] Index optimization failed: ${e.message}`);
  }
}
