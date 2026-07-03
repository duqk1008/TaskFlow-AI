/**
 * 复制数据库迁移文件到构建输出目录
 * electron-builder extraResources 会从这里读取并打包
 */
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'src', 'main', 'database', 'migrations');
const dest = path.join(__dirname, '..', 'dist', 'main', 'main', 'database', 'migrations');

if (!fs.existsSync(src)) {
  console.error('[copy-migrations] Source not found:', src);
  process.exit(0); // non-fatal
}

fs.mkdirSync(dest, { recursive: true });

const files = fs.readdirSync(src).filter(f => f.endsWith('.sql'));
for (const f of files) {
  fs.copyFileSync(path.join(src, f), path.join(dest, f));
}

console.log(`[copy-migrations] Copied ${files.length} migration file(s) to ${dest}`);
