import initSqlJs from 'sql.js';
import fs from 'fs';

const dbPaths = [
  'D:/Users/00773276/AppData/Roaming/taskflow/data/taskflow.db',
  'D:/Users/00773276/AppData/Roaming/TaskFlow/data/taskflow.db',
];

for (const dbPath of dbPaths) {
  if (fs.existsSync(dbPath)) {
    console.log('Found DB at:', dbPath);
    console.log('  Size:', fs.statSync(dbPath).size, 'bytes');

    const buf = fs.readFileSync(dbPath);
    initSqlJs().then(SQL => {
      const db = new SQL.Database(buf);

      const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
      console.log('  Tables (' + tables[0].values.length + '): ' + tables[0].values.map(r => r[0]).join(', '));

      const counts = ['personal_tasks', 'tasks', 'portfolios', 'projects', 'users', 'notifications'];
      for (const t of counts) {
        const r = db.exec('SELECT COUNT(*) as c FROM ' + t);
        console.log('  ' + t + ': ' + r[0].values[0][0]);
      }

      // Sample personal tasks
      const pts = db.exec('SELECT title, is_completed, list_name, priority FROM personal_tasks LIMIT 10');
      console.log('\n  Personal tasks:');
      for (const row of pts[0].values) {
        console.log('    [' + (row[1] ? '✓' : ' ') + '] ' + row[2] + ' | ' + (row[3] || '-') + ' | ' + row[0]);
      }

      db.close();
    });
    break;
  } else {
    console.log('Not found:', dbPath);
  }
}
