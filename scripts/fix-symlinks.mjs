/**
 * Fix pnpm symbolic links in node_modules for electron-builder packaging.
 * Converts all symlinks to real directories.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');
const nm = path.join(projectDir, 'node_modules');

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(s, d);
    } else {
      try { fs.copyFileSync(s, d); } catch (e) { /* ignore locked files */ }
    }
  }
}

let fixedCount = 0;
const items = fs.readdirSync(nm);
for (const item of items) {
  const p = path.join(nm, item);
  try {
    const stat = fs.lstatSync(p);
    if (stat.isSymbolicLink()) {
      const target = fs.readlinkSync(p);
      // Resolve relative symlinks
      const realTarget = path.resolve(nm, target);
      if (fs.existsSync(realTarget)) {
        // Remove symlink
        fs.rmSync(p, { force: true, recursive: true });
        // Copy real directory/files
        copyDirSync(realTarget, p);
        fixedCount++;
        process.stdout.write(`  Fixed: ${item}\n`);
      }
    }
  } catch (e) {
    // Permission errors etc.
  }
}

console.log(`\nFixed ${fixedCount} symlinks`);
