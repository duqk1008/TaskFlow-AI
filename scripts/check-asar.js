const { execSync } = require('child_process');
const asarBin = require('path').join(__dirname, '..', 'node_modules', '.bin', 'asar');
const asarPath = require('path').join(__dirname, '..', 'release_new', 'win-unpacked', 'resources', 'app.asar');
const stdout = execSync(`"${asarBin}" list "${asarPath}"`, { encoding: 'utf8', shell: 'cmd.exe' });
const lines = stdout.split('\n').filter(l =>
  l.includes('database') || l.includes('wasm') || l.includes('seed') ||
  l.includes('service') || l.includes('dist/main') || l.includes('preload')
);
console.log('=== Critical files in asar ===');
lines.slice(0, 40).forEach(l => console.log(l));
console.log(`\nTotal matching: ${lines.length}`);
