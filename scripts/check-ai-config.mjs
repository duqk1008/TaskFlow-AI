import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';

const dbPath = path.join(process.env.APPDATA, 'TaskFlow', 'data', 'taskflow.db');
console.log('DB path:', dbPath);

if (!fs.existsSync(dbPath)) {
  console.log('NO DB FILE FOUND');
  process.exit(1);
}

const buffer = fs.readFileSync(dbPath);
console.log('DB file size:', buffer.length, 'bytes');

const SQL = await initSqlJs();
const db = new SQL.Database(buffer);

const configs = db.exec("SELECT * FROM ai_configs");
if (configs.length > 0 && configs[0].values.length > 0) {
  const columns = configs[0].columns;
  const rows = configs[0].values;
  console.log('\n=== AI CONFIGS ===');
  rows.forEach(function(row) {
    var obj = {};
    columns.forEach(function(col, i) { obj[col] = row[i]; });
    console.log('  ID:', obj['id']);
    console.log('  Provider:', obj['provider']);
    console.log('  API Key:', obj['api_key'] ? 'HAS VALUE (' + obj['api_key'].length + ' chars)' : 'EMPTY!');
    console.log('  API URL:', obj['api_url']);
    console.log('  Model:', obj['model']);
    console.log('  is_preferred:', obj['is_preferred']);
    console.log('  created_at:', obj['created_at']);
    console.log('  updated_at:', obj['updated_at']);
    console.log('');
  });
} else {
  console.log('\nNO AI CONFIGS FOUND IN DATABASE');
}

var tableResult = db.exec("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
if (tableResult.length > 0) {
  var tableNames = tableResult[0].values.map(function(v) { return v[0]; });
  console.log('Tables:', tableNames.join(', '));
} else {
  console.log('No tables found');
}

db.close();
