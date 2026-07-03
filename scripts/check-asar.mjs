import asar from '@electron/asar';

const asarPath = 'D:/Users/00773276/.newmax/workspace/projects/proj-1778806236148-pfwo3p/taskflow/release-new/win-unpacked/resources/app.asar';

// Check critical files
const checks = [
  'dist/main/main/database/wasm-binary.js',
  'dist/main/main/database/database.js',
  'dist/main/main/database/index.js',
  'dist/main/main/services/seed.service.js',
  'dist/main/main/services/auth.service.js',
  'dist/main/main/index.js',
  'dist/renderer/index.html',
];

for (const f of checks) {
  try {
    const content = await asar.extractFile(asarPath, f);
    const str = content.toString();
    const size = str.length;

    // Specific checks
    let info = '';
    if (f.includes('seed.service')) info = ` | db.save(): ${str.includes('db.save()')} | runSeed: ${str.includes('runSeed')}`;
    if (f.includes('auth.service')) info = ` | db.save(): ${str.includes('db.save()')}`;
    if (f.includes('wasm-binary')) info = ` | base64 length: ${str.match(/base64/i) ? 'present' : 'missing'}`;
    if (f.includes('database.js')) info = ` | wasmBinary: ${str.includes('wasmBinary')} | normalizeRow: ${str.includes('normalizeRow')}`;

    console.log('✅ ' + f + ' (' + size + ' bytes)' + info);
  } catch(e) {
    console.log('❌ ' + f + ' — ' + e.message.substring(0, 60));
  }
}

// Count total files
const listing = await asar.listPackage(asarPath);
console.log('\nTotal asar files: ' + listing.length);
