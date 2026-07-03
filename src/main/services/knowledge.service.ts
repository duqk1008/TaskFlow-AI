/**
 * TaskFlow — Knowledge Base Service (sql.js)
 *
 * CRUD for knowledge base pages, blocks, databases, and records.
 */

import { getDb } from '../database';
import { searchKbPages as ftsSearchKbPages, searchKbBlocks as ftsSearchKbBlocks } from '../database/fts';
import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs';
import path from 'path';
import { app, dialog, BrowserWindow } from 'electron';
import { blocksToMarkdown, markdownToBlocks } from '../../shared/utils/block-to-markdown';
import type { KbPage, KbBlock, KbBlockInput, KbDatabase, KbRecord, KbSearchResult, KbTag } from '../../shared/ipc/types';

/**
 * 安全执行 KB 表 INSERT/UPDATE/DELETE — 如果残留的 FTS5 触发器导致 "no such table" 错误，
 * 自动清理残留触发器后重试一次。
 */
async function safeKbInsert(db: any, sql: string, params: any[]): Promise<void> {
  try {
    await db.prepare(sql).run(...params);
  } catch (e: any) {
    if (e.message && e.message.includes('no such table') && e.message.includes('fts_')) {
      console.warn('[KB] FTS5 trigger error detected, cleaning up triggers and retrying...');
      try { await db.exec('DROP TRIGGER IF EXISTS fts_kb_pages_ai'); } catch { /* cleanup */ }
      try { await db.exec('DROP TRIGGER IF EXISTS fts_kb_pages_ad'); } catch { /* cleanup */ }
      try { await db.exec('DROP TRIGGER IF EXISTS fts_kb_pages_au'); } catch { /* cleanup */ }
      try { await db.exec('DROP TRIGGER IF EXISTS fts_kb_blocks_ai'); } catch { /* cleanup */ }
      try { await db.exec('DROP TRIGGER IF EXISTS fts_kb_blocks_ad'); } catch { /* cleanup */ }
      try { await db.exec('DROP TRIGGER IF EXISTS fts_kb_blocks_au'); } catch { /* cleanup */ }
      await db.prepare(sql).run(...params);
    } else {
      throw e;
    }
  }
}

// ============================================================
// Pages
// ============================================================

export async function listPages(parentId?: string): Promise<KbPage[]> {
  const db = getDb();
  let rows: any[];
  if (parentId === undefined) {
    rows = await db.prepare('SELECT * FROM kb_pages ORDER BY sort_order ASC, created_at ASC').all();
  } else if (parentId === null) {
    rows = await db.prepare('SELECT * FROM kb_pages WHERE parent_id IS NULL ORDER BY sort_order ASC, created_at ASC').all();
  } else {
    rows = await db.prepare('SELECT * FROM kb_pages WHERE parent_id = ? ORDER BY sort_order ASC, created_at ASC').all(parentId);
  }
  return rows.map(normalizePage);
}

export async function getPage(id: string): Promise<KbPage> {
  const db = getDb();
  const row = await db.prepare('SELECT * FROM kb_pages WHERE id = ?').get(id);
  if (!row) throw new Error('页面不存在');
  return normalizePage(row);
}

export async function createPage(data: { title: string; icon?: string; parentId?: string }): Promise<KbPage> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = uuidv4();

  // Determine sort_order: append after last sibling
  const siblings: any[] = data.parentId
    ? await db.prepare('SELECT sort_order FROM kb_pages WHERE parent_id = ? ORDER BY sort_order DESC LIMIT 1').all(data.parentId)
    : await db.prepare('SELECT sort_order FROM kb_pages WHERE parent_id IS NULL ORDER BY sort_order DESC LIMIT 1').all();
  const sortOrder = siblings.length > 0 ? (siblings[0].sortOrder || siblings[0].sort_order || 0) + 1 : 0;

  await safeKbInsert(db, `
    INSERT INTO kb_pages (id, title, icon, parent_id, is_favorite, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, 0, ?, ?, ?)
  `, [id, data.title, data.icon || null, data.parentId || null, sortOrder, now, now]);

  const created = await db.prepare('SELECT * FROM kb_pages WHERE id = ?').get(id);
  return normalizePage(created);
}

export async function updatePage(id: string, data: Partial<Omit<KbPage, 'id' | 'createdAt' | 'updatedAt'>>): Promise<KbPage> {
  const db = getDb();
  const existing = await db.prepare('SELECT id FROM kb_pages WHERE id = ?').get(id);
  if (!existing) throw new Error('页面不存在');

  const fieldMap: Record<string, string> = {
    title: 'title', icon: 'icon', parentId: 'parent_id',
    isFavorite: 'is_favorite', sortOrder: 'sort_order',
  };
  const sets: string[] = [];
  const params: any[] = [];
  for (const [jsKey, sqlCol] of Object.entries(fieldMap)) {
    if ((data as any)[jsKey] !== undefined) {
      sets.push(`${sqlCol} = ?`);
      params.push((data as any)[jsKey]);
    }
  }
  if (sets.length > 0) {
    sets.push('updated_at = ?');
    params.push(new Date().toISOString());
    params.push(id);
    await safeKbInsert(db, `UPDATE kb_pages SET ${sets.join(', ')} WHERE id = ?`, params);
  }

  const updated = await db.prepare('SELECT * FROM kb_pages WHERE id = ?').get(id);
  return normalizePage(updated);
}

export async function deletePage(id: string): Promise<void> {
  const db = getDb();
  const existing = await db.prepare('SELECT id FROM kb_pages WHERE id = ?').get(id);
  if (!existing) throw new Error('页面不存在');

  // Recursively collect all descendant page IDs
  const allIds: string[] = [id];
  let queue = [id];
  while (queue.length > 0) {
    const rows = await db.prepare('SELECT id FROM kb_pages WHERE parent_id = ?').all(queue.pop()!) as any[];
    for (const row of rows) {
      allIds.push(row.id);
      queue.push(row.id);
    }
  }

  // Delete all descendant blocks and pages in a single transaction
  try {
    await db.exec('BEGIN IMMEDIATE');

    // Delete blocks for all pages in the subtree
    for (const pid of allIds) {
      await db.prepare('DELETE FROM kb_blocks WHERE page_id = ?').run(pid);
    }
    // Delete pages (children first by reversing)
    for (const pid of allIds.reverse()) {
      await db.prepare('DELETE FROM kb_pages WHERE id = ?').run(pid);
    }

    await db.exec('COMMIT');
  } catch (e) {
    await db.exec('ROLLBACK');
    throw e;
  }
}

export async function reorderPage(id: string, newParentId: string | null, newSortOrder: number): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = await db.prepare('SELECT id, parent_id FROM kb_pages WHERE id = ?').get(id) as any;
  if (!existing) throw new Error('页面不存在');

  try {
    await db.exec('BEGIN IMMEDIATE');

    // Move the node to new parent and sort position
    await db.prepare('UPDATE kb_pages SET parent_id = ?, sort_order = ?, updated_at = ? WHERE id = ?')
      .run(newParentId, newSortOrder, now, id);

    // Recalculate all siblings' sort_order to eliminate gaps/duplicates
    // First, handle old siblings if parent changed
    if (existing.parent_id !== newParentId) {
      const oldSiblings = await db.prepare(
        'SELECT id FROM kb_pages WHERE parent_id = ? AND id != ? ORDER BY sort_order ASC'
      ).all(existing.parent_id, id) as any[];
      for (let i = 0; i < oldSiblings.length; i++) {
        await db.prepare('UPDATE kb_pages SET sort_order = ?, updated_at = ? WHERE id = ?')
          .run(i, now, oldSiblings[i].id);
      }
    }

    // Recalculate new siblings (including the moved node)
    const newSiblings = await db.prepare(
      'SELECT id FROM kb_pages WHERE parent_id = ? ORDER BY sort_order ASC'
    ).all(newParentId) as any[];
    for (let i = 0; i < newSiblings.length; i++) {
      await db.prepare('UPDATE kb_pages SET sort_order = ?, updated_at = ? WHERE id = ?')
        .run(i, now, newSiblings[i].id);
    }

    await db.exec('COMMIT');
  } catch (e) {
    await db.exec('ROLLBACK');
    throw e;
  }
}

export async function searchPages(query: string): Promise<KbSearchResult> {
  // Use FTS5 full-text search (falls back to LIKE if FTS5 unavailable)
  const pageResults = await ftsSearchKbPages(query, 20);
  const blockResults = await ftsSearchKbBlocks(query, 20);

  // Convert raw results to KbSearchResult format
  const db = getDb();
  const pages: KbPage[] = [];
  for (const pr of pageResults) {
    try {
      const row = await db.prepare('SELECT * FROM kb_pages WHERE id = ?').get(pr.id);
      if (row) pages.push(normalizePage(row));
    } catch (e) { console.warn('[KB] Failed to load page:', e); }
  }

  const blocks: KbBlock[] = [];
  for (const br of blockResults) {
    try {
      const row = await db.prepare('SELECT * FROM kb_blocks WHERE id = ?').get(br.id);
      if (row) blocks.push(normalizeBlock(row));
    } catch (e) { console.warn('[KB] Failed to load block:', e); }
  }

  return { pages, blocks };
}

// ============================================================
// Blocks
// ============================================================

export async function listBlocks(pageId: string): Promise<KbBlock[]> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM kb_blocks WHERE page_id = ? ORDER BY sort_order ASC').all(pageId);
  return rows.map(normalizeBlock);
}

export async function saveBlocks(pageId: string, blocks: KbBlockInput[]): Promise<KbBlock[]> {
  const db = getDb();
  const now = new Date().toISOString();

  // Verify page exists
  const page = await db.prepare('SELECT id FROM kb_pages WHERE id = ?').get(pageId);
  if (!page) throw new Error('页面不存在');

  // Strategy: preserve existing block IDs so React keys stay stable.
  // - Blocks with existing IDs (not temp-*) keep their ID
  // - Blocks with temp-* IDs or no ID get a permanent UUID
  // - Blocks removed from the input are deleted from DB
  // Uses INSERT OR REPLACE to upsert each block
  try {
    await db.exec('BEGIN IMMEDIATE');

    // Get current block IDs and created_at values in ONE batch query (eliminates N+1)
    const existingRows = await db.prepare('SELECT id, created_at FROM kb_blocks WHERE page_id = ?').all(pageId) as any[];
    const existingIds = new Set(existingRows.map(r => r.id));
    const createdAtMap = new Map<string, string>();
    for (const row of existingRows) {
      createdAtMap.set(row.id, row.created_at || now);
    }
    const incomingIds = new Set<string>();

    const savedBlocks: any[] = [];
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      // Preserve existing ID or generate a permanent UUID for temp-*/new blocks
      const id = block.id && !block.id.startsWith('temp-')
        ? block.id
        : uuidv4();
      incomingIds.add(id);
      const contentStr = typeof block.content === 'string' ? block.content : JSON.stringify(block.content);

      // Use batch-fetched created_at instead of individual SELECT
      const createdAt = createdAtMap.get(id) || now;

      await safeKbInsert(db, `INSERT OR REPLACE INTO kb_blocks (id, page_id, type, content, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [id, pageId, block.type, contentStr, block.sortOrder ?? i, createdAt, now]);

      const created = await db.prepare('SELECT * FROM kb_blocks WHERE id = ?').get(id);
      if (created) savedBlocks.push(created);
    }

    // Delete any blocks that are no longer in the input
    for (const existingId of existingIds) {
      if (!incomingIds.has(existingId)) {
        await db.prepare('DELETE FROM kb_blocks WHERE id = ?').run(existingId);
      }
    }

    await db.exec('COMMIT');
    return savedBlocks.map(normalizeBlock);
  } catch (e) {
    await db.exec('ROLLBACK');
    throw e;
  }
}

export async function reorderBlocks(pageId: string, blockIds: string[]): Promise<KbBlock[]> {
  const db = getDb();
  const now = new Date().toISOString();

  for (let i = 0; i < blockIds.length; i++) {
    await db.prepare('UPDATE kb_blocks SET sort_order = ?, updated_at = ? WHERE id = ? AND page_id = ?')
      .run(i, now, blockIds[i], pageId);
  }

  const rows = await db.prepare('SELECT * FROM kb_blocks WHERE page_id = ? ORDER BY sort_order ASC').all(pageId);
  return rows.map(normalizeBlock);
}

// ============================================================
// Databases
// ============================================================

export async function createDatabase(pageId: string, data?: { name?: string; schema?: string; viewType?: string }): Promise<KbDatabase> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = uuidv4();

  await db.prepare(`
    INSERT INTO kb_databases (id, page_id, name, schema, view_type, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, pageId, data?.name || 'Untitled Database', data?.schema || '[]', data?.viewType || 'table', now, now);

  const created = await db.prepare('SELECT * FROM kb_databases WHERE id = ?').get(id);
  return normalizeDatabase(created);
}

export async function getDatabase(id: string): Promise<KbDatabase> {
  const db = getDb();
  const row = await db.prepare('SELECT * FROM kb_databases WHERE id = ?').get(id);
  if (!row) throw new Error('数据库不存在');
  return normalizeDatabase(row);
}

export async function updateDatabase(id: string, data: Partial<Omit<KbDatabase, 'id' | 'createdAt' | 'updatedAt'>>): Promise<KbDatabase> {
  const db = getDb();
  const existing = await db.prepare('SELECT id FROM kb_databases WHERE id = ?').get(id);
  if (!existing) throw new Error('数据库不存在');

  const fieldMap: Record<string, string> = {
    name: 'name', schema: 'schema', viewType: 'view_type',
  };
  const sets: string[] = [];
  const params: any[] = [];
  for (const [jsKey, sqlCol] of Object.entries(fieldMap)) {
    if ((data as any)[jsKey] !== undefined) {
      sets.push(`${sqlCol} = ?`);
      params.push((data as any)[jsKey]);
    }
  }
  if (sets.length > 0) {
    sets.push('updated_at = ?');
    params.push(new Date().toISOString());
    params.push(id);
    await db.prepare(`UPDATE kb_databases SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  }

  const updated = await db.prepare('SELECT * FROM kb_databases WHERE id = ?').get(id);
  return normalizeDatabase(updated);
}

export async function deleteDatabase(id: string): Promise<void> {
  const db = getDb();
  const existing = await db.prepare('SELECT id FROM kb_databases WHERE id = ?').get(id);
  if (!existing) throw new Error('数据库不存在');
  await db.prepare('DELETE FROM kb_databases WHERE id = ?').run(id);
}

// ============================================================
// Records
// ============================================================

export async function listRecords(databaseId: string): Promise<KbRecord[]> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM kb_database_records WHERE database_id = ? ORDER BY sort_order ASC').all(databaseId);
  return rows.map(normalizeRecord);
}

export async function createRecord(databaseId: string, data: Record<string, any>): Promise<KbRecord> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = uuidv4();

  // Determine sort_order
  const last = await db.prepare('SELECT sort_order FROM kb_database_records WHERE database_id = ? ORDER BY sort_order DESC LIMIT 1').all(databaseId) as any[];
  const sortOrder = last.length > 0 ? (last[0].sortOrder || last[0].sort_order || 0) + 1 : 0;

  await db.prepare(`
    INSERT INTO kb_database_records (id, database_id, data, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, databaseId, JSON.stringify(data), sortOrder, now, now);

  const created = await db.prepare('SELECT * FROM kb_database_records WHERE id = ?').get(id);
  return normalizeRecord(created);
}

export async function updateRecord(id: string, data: Record<string, any>): Promise<KbRecord> {
  const db = getDb();
  const existing = await db.prepare('SELECT * FROM kb_database_records WHERE id = ?').get(id) as any;
  if (!existing) throw new Error('记录不存在');

  const existingData = parseJsonField(existing.data || existing?.data || '{}');
  const mergedData = { ...existingData, ...data };
  const now = new Date().toISOString();

  await db.prepare('UPDATE kb_database_records SET data = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(mergedData), now, id);

  const updated = await db.prepare('SELECT * FROM kb_database_records WHERE id = ?').get(id);
  return normalizeRecord(updated);
}

export async function deleteRecord(id: string): Promise<void> {
  const db = getDb();
  const existing = await db.prepare('SELECT id FROM kb_database_records WHERE id = ?').get(id);
  if (!existing) throw new Error('记录不存在');
  await db.prepare('DELETE FROM kb_database_records WHERE id = ?').run(id);
}

export async function reorderRecords(databaseId: string, recordIds: string[]): Promise<KbRecord[]> {
  const db = getDb();
  const now = new Date().toISOString();

  for (let i = 0; i < recordIds.length; i++) {
    await db.prepare('UPDATE kb_database_records SET sort_order = ?, updated_at = ? WHERE id = ? AND database_id = ?')
      .run(i, now, recordIds[i], databaseId);
  }

  const rows = await db.prepare('SELECT * FROM kb_database_records WHERE database_id = ? ORDER BY sort_order ASC').all(databaseId);
  return rows.map(normalizeRecord);
}

// ============================================================
// Export & Import
// ============================================================

export async function exportPageAsMarkdown(pageId: string): Promise<string> {
  const page = await getPage(pageId);
  const blocks = await listBlocks(pageId);

  const md = blocksToMarkdown(
    blocks.map(b => ({ type: b.type, content: b.content })),
    page.title,
  );

  // Show save dialog in the main window
  const win = BrowserWindow.getFocusedWindow();
  if (!win) throw new Error('No active window');

  const filename = `${page.title.replace(/[<>:"/\\|?*]/g, '_').slice(0, 80)}.md`;
  const result = await dialog.showSaveDialog(win, {
    title: '导出为 Markdown',
    defaultPath: filename,
    filters: [
      { name: 'Markdown 文件', extensions: ['md'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  });

  if (result.canceled || !result.filePath) {
    return ''; // User canceled
  }

  fs.writeFileSync(result.filePath, md, 'utf-8');
  console.log(`[KB] Exported page "${page.title}" to ${result.filePath}`);
  return result.filePath;
}

export async function importFile(filePath: string, parentId?: string): Promise<KbPage> {
  if (!fs.existsSync(filePath)) {
    throw new Error(`文件不存在: ${filePath}`);
  }

  const ext = path.extname(filePath).toLowerCase();
  const baseName = path.basename(filePath, ext);
  const fileName = baseName.replace(/[<>:"/\\|?*]/g, '_').slice(0, 100);

  let parsedBlocks: { type: any; content: Record<string, any> }[] = [];
  let pageTitle = fileName;

  try {
    switch (ext) {
      case '.md':
      case '.markdown': {
        const content = fs.readFileSync(filePath, 'utf-8');
        // Extract title from first H1 if present
        const firstLine = content.split('\n')[0];
        const h1Match = firstLine.match(/^#\s+(.+)/);
        if (h1Match) pageTitle = h1Match[1];
        parsedBlocks = markdownToBlocks(content);
        break;
      }

      case '.txt': {
        const content = fs.readFileSync(filePath, 'utf-8');
        const paragraphs = content.split(/\n\s*\n/).filter(p => p.trim());
        if (paragraphs.length === 0) throw new Error('文件内容为空');
        parsedBlocks = paragraphs.map(text => ({
          type: 'text' as const,
          content: { text: text.trim() },
        }));
        break;
      }

      default:
        throw new Error(`不支持的文件格式: ${ext}（支持 .md、.txt）`);
    }
  } catch (e: any) {
    throw new Error(`解析文件失败: ${e.message}`);
  }

  if (parsedBlocks.length === 0) {
    throw new Error('文件中没有可导入的内容');
  }

  // Create page with parsed blocks
  const page = await createPage({ title: pageTitle, parentId });

  // Save blocks
  const blocks: KbBlockInput[] = parsedBlocks.map((block, i) => ({
    type: block.type,
    content: block.content,
    sortOrder: i,
  }));
  await saveBlocks(page.id, blocks);

  console.log(`[KB] Imported "${filePath}" as page "${pageTitle}" (${blocks.length} blocks)`);
  return page;
}

// ============================================================
// Tags
// ============================================================

export async function listTags(): Promise<KbTag[]> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM kb_tags ORDER BY name ASC').all();
  return rows.map(normalizeTag);
}

export async function createTag(name: string, color?: string): Promise<KbTag> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = uuidv4();

  await db.prepare(`
    INSERT INTO kb_tags (id, name, color, created_at) VALUES (?, ?, ?, ?)
  `).run(id, name.trim(), color || null, now);

  const created = await db.prepare('SELECT * FROM kb_tags WHERE id = ?').get(id);
  return normalizeTag(created);
}

export async function deleteTag(id: string): Promise<void> {
  const db = getDb();
  // CASCADE will clean up kb_page_tags entries
  await db.prepare('DELETE FROM kb_tags WHERE id = ?').run(id);
}

export async function getPageTags(pageId: string): Promise<KbTag[]> {
  const db = getDb();
  const rows = await db.prepare(`
    SELECT t.* FROM kb_tags t
    JOIN kb_page_tags pt ON pt.tag_id = t.id
    WHERE pt.page_id = ?
    ORDER BY t.name ASC
  `).all(pageId);
  return rows.map(normalizeTag);
}

export async function setPageTags(pageId: string, tagIds: string[]): Promise<void> {
  const db = getDb();
  const page = await db.prepare('SELECT id FROM kb_pages WHERE id = ?').get(pageId);
  if (!page) throw new Error('页面不存在');

  try {
    await db.exec('BEGIN IMMEDIATE');
    // Clear existing tags for this page
    await db.prepare('DELETE FROM kb_page_tags WHERE page_id = ?').run(pageId);
    // Insert new tags
    const insertStmt = db.prepare('INSERT OR IGNORE INTO kb_page_tags (page_id, tag_id) VALUES (?, ?)');
    for (const tagId of tagIds) {
      await insertStmt.run(pageId, tagId);
    }
    await db.exec('COMMIT');
  } catch (e) {
    await db.exec('ROLLBACK');
    throw e;
  }
}

function normalizeTag(row: any): KbTag {
  return {
    id: row.id,
    name: row.name,
    color: row.color || null,
    createdAt: row.createdAt || row.created_at || '',
  };
}

// ============================================================
// Normalizers — consolidated with shared helper
// ============================================================

/** Read a field from a DB row, supporting both camelCase and snake_case */
function rowField(row: any, camel: string, snake: string, fallback: any = null): any {
  return row[camel] ?? row[snake] ?? fallback;
}

/** Parse a JSON string field, returning fallback on failure */
function parseJsonField(value: string): Record<string, any> {
  if (typeof value === 'object' && value !== null) return value;
  try { return JSON.parse(value); } catch (e) { console.warn('[KB] Failed to parse JSON field:', e); return {}; }
}

/** Shared fields common to all KB entities */
function baseNormalize(row: any) {
  return {
    id: row.id,
    createdAt: rowField(row, 'createdAt', 'created_at', ''),
    updatedAt: rowField(row, 'updatedAt', 'updated_at', ''),
  };
}

function normalizePage(row: any): KbPage {
  return {
    ...baseNormalize(row),
    title: row.title || 'Untitled',
    icon: row.icon || null,
    parentId: rowField(row, 'parentId', 'parent_id', null),
    isFavorite: !!rowField(row, 'isFavorite', 'is_favorite', false),
    sortOrder: rowField(row, 'sortOrder', 'sort_order', 0),
  };
}

function normalizeBlock(row: any): KbBlock {
  return {
    ...baseNormalize(row),
    pageId: rowField(row, 'pageId', 'page_id', ''),
    type: row.type || 'text',
    content: parseJsonField(row.content || '{}'),
    sortOrder: rowField(row, 'sortOrder', 'sort_order', 0),
  };
}

function normalizeDatabase(row: any): KbDatabase {
  return {
    ...baseNormalize(row),
    pageId: rowField(row, 'pageId', 'page_id', ''),
    name: row.name || 'Untitled Database',
    schema: typeof row.schema === 'string' ? row.schema : JSON.stringify(row.schema || []),
    viewType: rowField(row, 'viewType', 'view_type', 'table'),
  };
}

function normalizeRecord(row: any): KbRecord {
  return {
    ...baseNormalize(row),
    databaseId: rowField(row, 'databaseId', 'database_id', ''),
    data: parseJsonField(row.data || '{}'),
    sortOrder: rowField(row, 'sortOrder', 'sort_order', 0),
  };
}

// parseJsonField is defined above in the normalizers section
