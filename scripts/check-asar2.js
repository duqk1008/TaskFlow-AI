// Check asar contents using asar package directly
const fs = require('fs');
const path = require('path');

try {
  const asar = require('asar');
  const asarPath = path.join(__dirname, '..', 'release_new', 'win-unpacked', 'resources', 'app.asar');

  console.log('ASAR path:', asarPath);
  console.log('ASAR exists:', fs.existsSync(asarPath));

  const fileList = asar.listPackage(asarPath);
  const critical = fileList.filter(f =>
    f.includes('database') || f.includes('wasm') || f.includes('seed') ||
    f.includes('service') || f.includes('dist/main') || f.includes('preload')
  );

  console.log('\n=== Critical files (' + critical.length + ') ===');
  critical.slice(0, 50).forEach(f => console.log('  ' + f));
  console.log('\nTotal files in asar:', fileList.length);
} catch (e) {
  console.error('Error:', e.message);
  console.error('Stack:', e.stack);
}
