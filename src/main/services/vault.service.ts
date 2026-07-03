/**
 * TaskFlow — Obsidian Vault Service
 *
 * Manages Obsidian vault configurations, file scanning, content caching,
 * and full-text search across vault files.
 */

import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs';
import path from 'path';
import type { VaultConfig, VaultFile, VaultSearchResult } from '../../shared/ipc/types';

// ============================================================
// Simple YAML frontmatter parser (no external deps)
// ============================================================

interface ParsedFrontmatter {
  title?: string;
  tags?: string[];
  aliases?: string[];
  [key: string]: any;
}

/**
 * Parse Obsidian-style YAML frontmatter between --- markers.
 * Lightweight parser for common Obsidian frontmatter fields.
 */
function parseFrontmatter(content: string): { frontmatter: ParsedFrontmatter; body: string } {
  const result: ParsedFrontmatter = {};
  let body = content;

  const match = content.match(/^---\s*\n([\s\S]*?)\n---\s*\n/);
  if (match) {
    const yamlBlock = match[1];
    body = content.slice(match[0].length);

    // Parse simple YAML key-value pairs
    const lines = yamlBlock.split('\n');
    let currentKey: string | null = null;

    for (const line of lines) {
      // Array item (starts with - )
      const arrayItemMatch = line.match(/^\s*-\s+(.+)/);
      if (arrayItemMatch && currentKey) {
        const val = arrayItemMatch[1].trim().replace(/^["']|["']$/g, '');
        if (Array.isArray(result[currentKey])) {
          result[currentKey].push(val);
        }
        continue;
      }

      // Key: value pair
      const kvMatch = line.match(/^(\w[\w_-]*?)\s*:\s*(.*)/);
      if (kvMatch) {
        currentKey = kvMatch[1];
        let val: any = kvMatch[2].trim().replace(/^["']|["']$/g, '');

        // Empty value
        if (val === '' || val === 'null') {
          result[currentKey] = null;
          continue;
        }

        // Boolean values
        if (val === 'true') val = true;
        else if (val === 'false') val = false;

        // Number values
        else if (/^\d+(\.\d+)?$/.test(val)) {
          val = val.includes('.') ? parseFloat(val) : parseInt(val, 10);
        }

        // Array inline [a, b, c]
        else if (val.startsWith('[') && val.endsWith(']')) {
          val = val.slice(1, -1).split(',').map((s: string) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
        }

        // Tag shorthand: tags: [tag1, tag2] or tags: tag1,tag2
        if (currentKey === 'tags' && typeof val === 'string') {
          val = val.split(/[,;]\s*/).map((s: string) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
        }

        result[currentKey] = val;
        continue;
      }

      // Indented block value (simplified — just skip)
      if (line.match(/^\s+\S/) && currentKey) {
        continue;
      }

      currentKey = null;
    }
  }

  // Normalize tags to always be an array
  if (result.tags && !Array.isArray(result.tags)) {
    result.tags = [String(result.tags)];
  }

  // Normalize aliases to always be an array
  if (result.aliases && !Array.isArray(result.aliases)) {
    result.aliases = [String(result.aliases)];
  }

  return { frontmatter: result, body: body.trim() };
}

/**
 * Extract title from frontmatter or first H1, falling back to filename.
 */
function extractTitle(frontmatter: ParsedFrontmatter, body: string, fileName: string): string {
  if (frontmatter.title) return String(frontmatter.title);
  const h1Match = body.match(/^#\s+(.+)/m);
  if (h1Match) return h1Match[1].trim();
  // Use filename without extension
  return path.basename(fileName, path.extname(fileName));
}

/**
 * Convert ID to file hash (for vault_files.id).
 */
function fileIdFromPath(vaultId: string, relativePath: string): string {
  const hash = path
    .relative('/', path.join(vaultId, relativePath))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase()
    .slice(0, 80);
  return `vf_${hash}_${uuidv4().slice(0, 8)}`;
}

// ============================================================
// Vault CRUD
// ============================================================

export async function listVaults(): Promise<VaultConfig[]> {
  const db = getDb();
  const rows = await db.prepare('SELECT * FROM kb_vaults ORDER BY created_at ASC').all();
  return (rows as any[]).map(normalizeVault);
}

export async function getVault(id: string): Promise<VaultConfig> {
  const db = getDb();
  const row = await db.prepare('SELECT * FROM kb_vaults WHERE id = ?').get(id) as any;
  if (!row) throw new Error('仓库不存在');
  return normalizeVault(row);
}

export async function addVault(data: { name: string; path: string }): Promise<VaultConfig> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = uuidv4();

  // Normalize path
  const resolvedPath = path.resolve(data.path);

  // Validate path exists and is a directory
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`路径不存在: ${resolvedPath}`);
  }
  if (!fs.statSync(resolvedPath).isDirectory()) {
    throw new Error(`路径不是目录: ${resolvedPath}`);
  }

  // Check if .obsidian exists (optional, but helpful)
  const hasObsidian = fs.existsSync(path.join(resolvedPath, '.obsidian'));

  await db.prepare(`
    INSERT INTO kb_vaults (id, name, path, enabled, created_at, updated_at)
    VALUES (?, ?, ?, 1, ?, ?)
  `).run(id, data.name.trim(), resolvedPath, now, now);

  console.log(`[Vault] Added vault "${data.name}" at ${resolvedPath} (obsidian=${hasObsidian})`);

  const created = await db.prepare('SELECT * FROM kb_vaults WHERE id = ?').get(id) as any;
  return normalizeVault(created);
}

export async function updateVault(id: string, data: Partial<Pick<VaultConfig, 'name' | 'path' | 'enabled'>>): Promise<VaultConfig> {
  const db = getDb();
  const existing = await db.prepare('SELECT id FROM kb_vaults WHERE id = ?').get(id) as any;
  if (!existing) throw new Error('仓库不存在');

  const now = new Date().toISOString();
  const sets: string[] = [];
  const params: any[] = [];

  if (data.name !== undefined) { sets.push('name = ?'); params.push(data.name.trim()); }
  if (data.path !== undefined) {
    const resolvedPath = path.resolve(data.path);
    if (!fs.existsSync(resolvedPath)) throw new Error(`路径不存在: ${resolvedPath}`);
    sets.push('path = ?');
    params.push(resolvedPath);
  }
  if (data.enabled !== undefined) { sets.push('enabled = ?'); params.push(data.enabled ? 1 : 0); }

  if (sets.length > 0) {
    sets.push('updated_at = ?');
    params.push(now);
    params.push(id);
    await db.prepare(`UPDATE kb_vaults SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  }

  const updated = await db.prepare('SELECT * FROM kb_vaults WHERE id = ?').get(id) as any;
  return normalizeVault(updated);
}

export async function removeVault(id: string): Promise<void> {
  const db = getDb();
  const existing = await db.prepare('SELECT id FROM kb_vaults WHERE id = ?').get(id) as any;
  if (!existing) throw new Error('仓库不存在');

  // CASCADE will delete kb_vault_files entries
  await db.prepare('DELETE FROM kb_vaults WHERE id = ?').run(id);
  console.log(`[Vault] Removed vault ${id}`);
}

// ============================================================
// File Scanning & Caching
// ============================================================

/**
 * Recursively collect all .md files in a directory, respecting
 * common Obsidian exclusion rules.
 */
function collectMarkdownFiles(dirPath: string): string[] {
  const results: string[] = [];
  const excludeDirs = new Set([
    '.obsidian', '.git', 'node_modules', '.trash',
    '__pycache__', '.DS_Store', 'vendor', '.husky',
  ]);
  const excludeFiles = new Set(['.DS_Store']);

  function walk(currentPath: string) {
    try {
      const entries = fs.readdirSync(currentPath, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(currentPath, entry.name);
        if (entry.isDirectory()) {
          if (!excludeDirs.has(entry.name) && !entry.name.startsWith('.')) {
            walk(fullPath);
          }
        } else if (entry.isFile() && entry.name.endsWith('.md') && !excludeFiles.has(entry.name)) {
          results.push(fullPath);
        }
      }
    } catch (err) {
      console.warn(`[Vault] Error reading directory ${currentPath}:`, err);
    }
  }

  walk(dirPath);
  return results;
}

/**
 * Scan a vault: read all markdown files, extract frontmatter, cache content.
 */
export async function scanVault(vaultId: string): Promise<{ filesAdded: number }> {
  const db = getDb();
  const vault = await getVault(vaultId);

  const mdFiles = collectMarkdownFiles(vault.path);
  let filesAdded = 0;

  try {
    await db.exec('BEGIN IMMEDIATE');

    // Clear existing file cache for this vault (use DELETE rather than DROP to keep table)
    await db.prepare('DELETE FROM kb_vault_files WHERE vault_id = ?').run(vaultId);

    const now = new Date().toISOString();
    const insertStmt = db.prepare(`
      INSERT INTO kb_vault_files (id, vault_id, relative_path, title, content, tags, aliases, frontmatter, file_mtime, file_size, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const filePath of mdFiles) {
      try {
        const stat = fs.statSync(filePath);
        const relativePath = path.relative(vault.path, filePath);
        const rawContent = fs.readFileSync(filePath, 'utf-8');
        const { frontmatter, body } = parseFrontmatter(rawContent);
        const title = extractTitle(frontmatter, body, filePath);

        const fid = fileIdFromPath(vaultId, relativePath);
        const tags = JSON.stringify(frontmatter.tags || []);
        const aliases = JSON.stringify(frontmatter.aliases || []);
        const fmJson = JSON.stringify(frontmatter);

        await insertStmt.run(fid, vaultId, relativePath, title, body, tags, aliases, fmJson, stat.mtimeMs, stat.size, now, now);
        filesAdded++;
      } catch (err) {
        console.warn(`[Vault] Error processing ${filePath}:`, err);
      }
    }

    // Update last_sync_at
    await db.prepare('UPDATE kb_vaults SET last_sync_at = ?, updated_at = ? WHERE id = ?').run(now, now, vaultId);

    await db.exec('COMMIT');
    console.log(`[Vault] Scanned vault "${vault.name}": ${filesAdded} files added`);
  } catch (e) {
    await db.exec('ROLLBACK');
    throw e;
  }

  return { filesAdded };
}

/**
 * Incremental sync: only process files whose mtime changed.
 */
export async function syncVault(vaultId: string): Promise<{ added: number; updated: number; removed: number }> {
  const db = getDb();
  const vault = await getVault(vaultId);

  const mdFiles = collectMarkdownFiles(vault.path);
  const now = new Date().toISOString();
  let added = 0;
  let updated = 0;
  let removed = 0;

  try {
    await db.exec('BEGIN IMMEDIATE');

    // Build a map of existing cached files
    const existingRows = await db.prepare('SELECT id, relative_path, file_mtime FROM kb_vault_files WHERE vault_id = ?').all(vaultId) as any[];
    const existingFiles = new Map<string, { id: string; mtime: number }>();
    for (const row of existingRows) {
      existingFiles.set(row.relative_path, { id: row.id, mtime: row.file_mtime });
    }

    const seenPaths = new Set<string>();
    const insertStmt = db.prepare(`
      INSERT INTO kb_vault_files (id, vault_id, relative_path, title, content, tags, aliases, frontmatter, file_mtime, file_size, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const filePath of mdFiles) {
      try {
        const stat = fs.statSync(filePath);
        const relativePath = path.relative(vault.path, filePath);
        seenPaths.add(relativePath);

        const existing = existingFiles.get(relativePath);
        if (existing && Math.abs(existing.mtime - stat.mtimeMs) < 100) {
          continue; // Unchanged
        }

        const rawContent = fs.readFileSync(filePath, 'utf-8');
        const { frontmatter, body } = parseFrontmatter(rawContent);
        const title = extractTitle(frontmatter, body, filePath);
        const tags = JSON.stringify(frontmatter.tags || []);
        const aliases = JSON.stringify(frontmatter.aliases || []);
        const fmJson = JSON.stringify(frontmatter);

        if (existing) {
          // Update existing entry
          await db.prepare(`
            UPDATE kb_vault_files SET title=?, content=?, tags=?, aliases=?, frontmatter=?, file_mtime=?, file_size=?, updated_at=?
            WHERE id=?
          `).run(title, body, tags, aliases, fmJson, stat.mtimeMs, stat.size, now, existing.id);
          updated++;
        } else {
          // New file
          const fid = fileIdFromPath(vaultId, relativePath);
          await insertStmt.run(fid, vaultId, relativePath, title, body, tags, aliases, fmJson, stat.mtimeMs, stat.size, now, now);
          added++;
        }
      } catch (err) {
        console.warn(`[Vault] Error syncing ${filePath}:`, err);
      }
    }

    // Remove files that no longer exist on disk
    for (const [relPath, entry] of existingFiles) {
      if (!seenPaths.has(relPath)) {
        await db.prepare('DELETE FROM kb_vault_files WHERE id = ?').run(entry.id);
        removed++;
      }
    }

    // Update last_sync_at
    await db.prepare('UPDATE kb_vaults SET last_sync_at = ?, updated_at = ? WHERE id = ?').run(now, now, vaultId);

    await db.exec('COMMIT');
    console.log(`[Vault] Synced vault "${vault.name}": +${added} ~${updated} -${removed}`);
  } catch (e) {
    await db.exec('ROLLBACK');
    throw e;
  }

  return { added, updated, removed };
}

// ============================================================
// File Listing & Retrieval
// ============================================================

export async function listVaultFiles(vaultId: string, searchQuery?: string): Promise<VaultFile[]> {
  const db = getDb();
  let rows: any[];

  if (searchQuery) {
    rows = await db.prepare(`
      SELECT * FROM kb_vault_files
      WHERE vault_id = ?
        AND (title LIKE ? OR content LIKE ?)
      ORDER BY updated_at DESC
    `).all(vaultId, `%${searchQuery}%`, `%${searchQuery}%`) as any[];
  } else {
    rows = await db.prepare('SELECT * FROM kb_vault_files WHERE vault_id = ? ORDER BY title ASC').all(vaultId) as any[];
  }

  return rows.map(normalizeVaultFile);
}

export async function getVaultFile(id: string): Promise<VaultFile> {
  const db = getDb();
  const row = await db.prepare('SELECT * FROM kb_vault_files WHERE id = ?').get(id) as any;
  if (!row) throw new Error('文件不存在');
  return normalizeVaultFile(row);
}

// ============================================================
// Search Across Vaults
// ============================================================

export async function searchVaults(query: string, vaultId?: string): Promise<VaultSearchResult[]> {
  const db = getDb();
  const results: VaultSearchResult[] = [];

  let rows: any[];
  if (vaultId) {
    rows = await db.prepare(`
      SELECT * FROM kb_vault_files
      WHERE vault_id = ? AND (title LIKE ? OR content LIKE ?)
      ORDER BY title ASC
      LIMIT 50
    `).all(vaultId, `%${query}%`, `%${query}%`) as any[];
  } else {
    rows = await db.prepare(`
      SELECT vf.* FROM kb_vault_files vf
      JOIN kb_vaults v ON v.id = vf.vault_id
      WHERE v.enabled = 1 AND (vf.title LIKE ? OR vf.content LIKE ?)
      ORDER BY vf.title ASC
      LIMIT 50
    `).all(`%${query}%`, `%${query}%`) as any[];
  }

  for (const row of rows) {
    const file = normalizeVaultFile(row);
    const excerpt = generateExcerpt(file.content, query);
    results.push({ file, excerpt });
  }

  return results;
}

// ============================================================
// Helpers
// ============================================================

function generateExcerpt(content: string, query: string, contextChars: number = 80): string {
  const lowerContent = content.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const idx = lowerContent.indexOf(lowerQuery);

  if (idx === -1) {
    return content.slice(0, contextChars * 2) + (content.length > contextChars * 2 ? '...' : '');
  }

  const start = Math.max(0, idx - contextChars);
  const end = Math.min(content.length, idx + query.length + contextChars);
  let excerpt = content.slice(start, end);

  if (start > 0) excerpt = '...' + excerpt;
  if (end < content.length) excerpt = excerpt + '...';

  return excerpt;
}

function normalizeVault(row: any): VaultConfig {
  return {
    id: row.id,
    name: row.name,
    path: row.path,
    enabled: !!row.enabled,
    lastSyncAt: row.last_sync_at || row.lastSyncAt || null,
    createdAt: row.created_at || row.createdAt || '',
    updatedAt: row.updated_at || row.updatedAt || '',
  };
}

function normalizeVaultFile(row: any): VaultFile {
  return {
    id: row.id,
    vaultId: row.vault_id || row.vaultId || '',
    relativePath: row.relative_path || row.relativePath || '',
    title: row.title || '',
    content: row.content || '',
    tags: safeParseJsonArray(row.tags || row.tags || '[]'),
    aliases: safeParseJsonArray(row.aliases || row.aliases || '[]'),
    frontmatter: safeParseJsonObject(row.frontmatter || row.frontmatter || '{}'),
    fileMtime: row.file_mtime || row.fileMtime || 0,
    fileSize: row.file_size || row.fileSize || 0,
    createdAt: row.created_at || row.createdAt || '',
    updatedAt: row.updated_at || row.updatedAt || '',
  };
}

function safeParseJsonArray(val: string): string[] {
  if (Array.isArray(val)) return val;
  try { return JSON.parse(val); } catch { return []; }
}

function safeParseJsonObject(val: string): Record<string, any> {
  if (typeof val === 'object' && val !== null) return val;
  try { return JSON.parse(val); } catch { return {}; }
}
