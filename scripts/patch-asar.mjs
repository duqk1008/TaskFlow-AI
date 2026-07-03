/**
 * Patch the release asar with the latest compiled code from dist/
 * Uses asar Node.js API directly (no subprocess needed)
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const fs = require('fs');
const path = require('path');
const asar = require('asar');

const ROOT = process.cwd();
const ASAR_PATH = path.join(ROOT, 'release', 'win-unpacked', 'resources', 'app.asar');
const DIST_PATH = path.join(ROOT, 'dist');
const TMP_DIR = path.join(ROOT, 'tmp_asar_patch');

console.log('=== Patching asar with latest code ===');
console.log('asar:', ASAR_PATH);
console.log('asar exists:', fs.existsSync(ASAR_PATH));
console.log('dist exists:', fs.existsSync(DIST_PATH));

if (!fs.existsSync(ASAR_PATH)) {
  console.error('ERROR: asar not found at', ASAR_PATH);
  process.exit(1);
}
if (!fs.existsSync(DIST_PATH)) {
  console.error('ERROR: dist not found at', DIST_PATH);
  process.exit(1);
}

// Step 1: Extract asar
console.log('\n[1/4] Extracting existing asar...');
if (fs.existsSync(TMP_DIR)) { fs.rmSync(TMP_DIR, { recursive: true }); }
asar.extractAll(ASAR_PATH, TMP_DIR);
console.log('Extracted to:', TMP_DIR);

// Step 2: Collect files from dist
const distFiles = [];
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(fullPath); }
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.html') || entry.name.endsWith('.css') || entry.name.endsWith('.map') || entry.name.endsWith('.wasm')) {
      distFiles.push(fullPath);
    }
  }
}
walk(DIST_PATH);
console.log('\n[2/4] Total dist files to inject:', distFiles.length);

// Step 3: Copy dist files into extracted asar
let injected = 0;
for (const distFile of distFiles) {
  const relPath = path.relative(DIST_PATH, distFile);
  // The asar was built from the root of the app (node_modules, package.json, dist, etc.)
  // dist/main/main/... → map to main/main/... (which is what exists in the asar)
  // dist/renderer/... → map to renderer/...

  // Let's determine the relative path inside the asar
  // For main process: dist/main/main/index.js → inside asar it's at main/main/index.js
  // For renderer: dist/renderer/index.html → inside asar it's at renderer/index.html

  // First check if the extracted asar has the same structure
  const asarRelPath = relPath; // The asar likely contains the full dist structure
  const targetPath = path.join(TMP_DIR, asarRelPath);
  const targetDir = path.dirname(targetPath);
  if (!fs.existsSync(targetDir)) { fs.mkdirSync(targetDir, { recursive: true }); }
  fs.copyFileSync(distFile, targetPath);
  injected++;
}
console.log('Injected', injected, 'files into extracted asar');

// Step 3.5: Also copy services, database, ipc, preload etc
// These are in dist/main/main/ which maps directly in the asar
// Also copy any files in the extracted asar's node_modules/sql.js that might need updating
console.log('\n  Checking for additional paths...');

// Check the structure of the extracted asar
const extractedRoot = fs.readdirSync(TMP_DIR);
console.log('  Extracted asar root:', extractedRoot.slice(0, 15));

// Step 4: Repack asar
console.log('\n[3/4] Repacking asar...');
const asarBak = ASAR_PATH + '.bak';
if (fs.existsSync(asarBak)) fs.rmSync(asarBak);
fs.renameSync(ASAR_PATH, asarBak);

try {
  await asar.createPackage(TMP_DIR, ASAR_PATH);
  const newSize = fs.statSync(ASAR_PATH).size;
  console.log('\n[4/4] New asar size:', (newSize / 1024 / 1024).toFixed(2), 'MB');
  console.log('Old asar size:', (fs.statSync(asarBak).size / 1024 / 1024).toFixed(2), 'MB');

  // Cleanup
  fs.rmSync(TMP_DIR, { recursive: true });
  fs.rmSync(asarBak);

  console.log('\n=== Asar patched successfully! ===');
} catch (e) {
  console.error('Pack failed, restoring backup');
  if (fs.existsSync(asarBak)) {
    fs.renameSync(asarBak, ASAR_PATH);
  }
  throw e;
}
