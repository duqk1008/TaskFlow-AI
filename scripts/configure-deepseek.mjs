/**
 * TaskFlow — DeepSeek API 自动配置脚本
 *
 * 直接写入数据库，无需手动在系统设置中配置。
 * 使用 sql.js 操作 taskflow.db，与主应用同一套数据引擎。
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

// ============================================================
// Configuration
// ============================================================
const API_KEY = 'sk-db8fe8687fb946f5946528ceea5cd9be';
const PROVIDER = 'deepseek';
const MODEL = 'deepseek-chat';
const DISPLAY_NAME = 'DeepSeek V3';
const API_URL = 'https://api.deepseek.com';

// ============================================================
// sql.js initialization (standalone — no Electron needed)
// ============================================================

let sqlJs: any = null;

async function initSqlJsStandalone() {
  // Load wasm binary from node_modules
  const wasmPath = join(projectRoot, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
  if (!existsSync(wasmPath)) {
    throw new Error(`sql-wasm.wasm not found at: ${wasmPath}`);
  }
  const wasmBinary = readFileSync(wasmPath);
  console.log(`[Config] WASM binary: ${wasmBinary.length} bytes`);

  // Use dynamic import for sql.js ESM
  const initSqlJs = (await import('sql.js')).default;
  sqlJs = await initSqlJs({ wasmBinary });
  console.log('[Config] sql.js initialized');
}

function uid(): string {
  const hex = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) { s += '-'; continue; }
    if (i === 14) { s += '4'; continue; }
    if (i === 19) { s += hex[(Math.random() * 4 | 0) + 8]; continue; }
    s += hex[Math.random() * 16 | 0];
  }
  return s;
}

// ============================================================
// Main
// ============================================================

async function main() {
  // Find database
  const dbPath = join(process.env.APPDATA || join(process.env.HOME || 'C:\\Users\\Public', 'AppData', 'Roaming'), 'TaskFlow', 'data', 'taskflow.db');

  if (!existsSync(dbPath)) {
    console.log(`[Config] ❌ Database not found at: ${dbPath}`);
    console.log('[Config] Please start TaskFlow at least once to create the database.');
    process.exit(1);
  }

  console.log(`[Config] Database found: ${dbPath}`);
  const buffer = readFileSync(dbPath);
  console.log(`[Config] Database size: ${buffer.length} bytes`);

  await initSqlJsStandalone();

  // Load the database
  const db = new sqlJs.Database(buffer);
  console.log('[Config] Database loaded');

  // Check existing AI configs
  const configsStmt = db.prepare('SELECT id, provider, model FROM ai_configs');
  const existingConfigs: any[] = [];
  while (configsStmt.step()) {
    existingConfigs.push(configsStmt.getAsObject());
  }
  configsStmt.free();

  if (existingConfigs.length > 0) {
    console.log(`[Config] Found ${existingConfigs.length} existing AI config(s):`);
    for (const cfg of existingConfigs) {
      console.log(`  - ${cfg.provider} / ${cfg.model} (id: ${cfg.id})`);
    }

    // Check if DeepSeek already configured
    const deepseekCfg = existingConfigs.find((c: any) => c.provider === PROVIDER);
    if (deepseekCfg) {
      console.log(`[Config] ✅ DeepSeek already configured (id: ${deepseekCfg.id}), updating API key...`);
      db.run(`UPDATE ai_configs SET api_key = ?, updated_at = ? WHERE id = ?`, [API_KEY, new Date().toISOString(), deepseekCfg.id]);
      db.run(`UPDATE ai_configs SET is_preferred = 0 WHERE id != ?`, [deepseekCfg.id]);
      db.run(`UPDATE ai_configs SET is_preferred = 1 WHERE id = ?`, [deepseekCfg.id]);
      console.log('[Config] ✅ API key updated and set as preferred');
    } else {
      // Create a new config, set as preferred, unset others
      console.log('[Config] Creating new DeepSeek config...');
      db.run(`UPDATE ai_configs SET is_preferred = 0`);
      const id = uid();
      const now = new Date().toISOString();
      db.run(`INSERT INTO ai_configs (id, provider, api_key, api_url, model, is_preferred, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [id, PROVIDER, API_KEY, API_URL, MODEL, now, now]);
      console.log(`[Config] ✅ DeepSeek config created (id: ${id})`);
    }
  } else {
    console.log('[Config] No existing AI configs, creating DeepSeek as preferred...');
    const id = uid();
    const now = new Date().toISOString();
    db.run(`INSERT INTO ai_configs (id, provider, api_key, api_url, model, is_preferred, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      [id, PROVIDER, API_KEY, API_URL, MODEL, now, now]);
    console.log(`[Config] ✅ DeepSeek config created as preferred (id: ${id})`);
  }

  // Verify
  const verifyStmt = db.prepare('SELECT id, provider, model, is_preferred, substr(api_key, 1, 15) || "..." as api_key_masked FROM ai_configs ORDER BY is_preferred DESC');
  console.log('\n[Config] Current AI configs:');
  while (verifyStmt.step()) {
    const row = verifyStmt.getAsObject();
    console.log(`  ${row.is_preferred ? '⭐' : ' '} ${row.provider} / ${row.model} (api_key: ${row.api_key_masked})`);
  }
  verifyStmt.free();

  // Check models table
  const modelsStmt = db.prepare('SELECT provider, model, display_name, is_enabled FROM ai_models ORDER BY provider');
  const modelsExist = modelsStmt.step();
  modelsStmt.free();

  if (!modelsExist) {
    console.log('\n[Config] Seeding AI model catalog...');
    const builtInModels = [
      { provider: 'openai', model: 'gpt-4o', displayName: 'GPT-4o' },
      { provider: 'openai', model: 'gpt-4o-mini', displayName: 'GPT-4o-mini' },
      { provider: 'openai', model: 'gpt-3.5-turbo', displayName: 'GPT-3.5 Turbo' },
      { provider: 'anthropic', model: 'claude-3-5-sonnet-20241022', displayName: 'Claude 3.5 Sonnet' },
      { provider: 'anthropic', model: 'claude-3-haiku-20240307', displayName: 'Claude 3 Haiku' },
      { provider: 'deepseek', model: 'deepseek-chat', displayName: 'DeepSeek V3' },
      { provider: 'deepseek', model: 'deepseek-reasoner', displayName: 'DeepSeek R1' },
      { provider: 'custom', model: 'custom-model', displayName: '自定义模型' },
    ];
    for (const m of builtInModels) {
      db.run(`INSERT OR IGNORE INTO ai_models (id, provider, model, display_name, is_enabled) VALUES (?, ?, ?, ?, 1)`,
        [uid(), m.provider, m.model, m.displayName]);
    }
    console.log(`[Config] ✅ ${builtInModels.length} models seeded`);
  }

  // Save back to disk
  const exported = db.export();
  writeFileSync(dbPath, Buffer.from(exported));
  console.log(`\n[Config] ✅ Database saved (${exported.length} bytes)`);

  // Cleanup
  db.close();
  console.log('[Config] ✅ Done!');
  console.log(`\n${'='.repeat(60)}`);
  console.log(`  ${PROVIDER} / ${MODEL} configured with your API key`);
  console.log(`  ${'='.repeat(60)}`);
  console.log(`\n  Database: ${dbPath}`);
  console.log(`  API Key:  ${API_KEY.substring(0, 15)}...`);
  console.log(`\n  ✅ 现在启动 TaskFlow，AI 功能已可以直接使用！`);
  console.log(`  ✅ 进入 系统设置 → AI 模型配置 可查看/修改`);
  console.log(`${'='.repeat(60)}`);
}

main().catch(err => {
  console.error('[Config] ❌ Failed:', err.message);
  process.exit(1);
});
