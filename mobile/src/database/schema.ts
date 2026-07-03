const SQL_CREATE_TABLES = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  project_ids TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS portfolios (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  manager TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PLANNING',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY NOT NULL,
  portfolio_id TEXT NOT NULL,
  name TEXT NOT NULL,
  system TEXT NOT NULL,
  description TEXT,
  manager TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PLANNING',
  planned_start_date TEXT,
  planned_end_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (portfolio_id) REFERENCES portfolios(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL,
  system TEXT NOT NULL,
  module TEXT NOT NULL,
  demand_type TEXT NOT NULL,
  demand_code TEXT NOT NULL UNIQUE,
  priority TEXT NOT NULL,
  proposer TEXT NOT NULL,
  description TEXT NOT NULL,
  planned_start_date TEXT NOT NULL,
  rdm_link TEXT,
  planned_end_date TEXT,
  business_contact TEXT,
  business_consultant TEXT,
  developer TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NOT_STARTED',
  actual_hours REAL NOT NULL DEFAULT 0,
  estimated_hours REAL,
  notes TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_phases (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL,
  phase TEXT NOT NULL,
  planned_date TEXT,
  actual_date TEXT,
  conclusion TEXT,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_attachments (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_type TEXT NOT NULL,
  file_path TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_dependencies (
  id TEXT PRIMARY KEY NOT NULL,
  predecessor_id TEXT NOT NULL,
  successor_id TEXT NOT NULL,
  dependency_type TEXT NOT NULL DEFAULT 'FS',
  created_at TEXT NOT NULL,
  FOREIGN KEY (predecessor_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (successor_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_comments (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL,
  content TEXT NOT NULL,
  author TEXT NOT NULL,
  created_at TEXT NOT NULL,
  reply_to_id TEXT,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS comment_attachments (
  id TEXT PRIMARY KEY NOT NULL,
  comment_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_type TEXT NOT NULL,
  file_path TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  FOREIGN KEY (comment_id) REFERENCES task_comments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS operation_history (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL,
  operation_type TEXT NOT NULL,
  changes TEXT,
  operator TEXT NOT NULL,
  operated_at TEXT NOT NULL,
  notes TEXT,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS personal_tasks (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  list_name TEXT,
  priority TEXT,
  due_date TEXT,
  reminder_time TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  repeat_rule TEXT NOT NULL DEFAULT 'none',
  is_completed INTEGER NOT NULL DEFAULT 0,
  related_project_task_id TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS checklist_items (
  id TEXT PRIMARY KEY NOT NULL,
  personal_task_id TEXT NOT NULL,
  text TEXT NOT NULL,
  is_completed INTEGER NOT NULL DEFAULT 0,
  "order" INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (personal_task_id) REFERENCES personal_tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_configs (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL,
  api_key TEXT NOT NULL,
  api_url TEXT,
  model TEXT NOT NULL,
  is_preferred INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  task_id TEXT,
  demand_code TEXT,
  user_id TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS personal_lists (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_minutes (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT,
  title TEXT NOT NULL,
  meeting_date TEXT NOT NULL,
  meeting_time TEXT,
  meeting_location TEXT,
  host TEXT,
  attendees TEXT,
  absentees TEXT,
  distribution TEXT,
  agenda TEXT,
  content TEXT,
  resolutions TEXT,
  action_items TEXT,
  recorder TEXT,
  reviewer TEXT,
  approver TEXT,
  recording_file_path TEXT,
  transcript TEXT,
  ai_summary TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

export function getCreateTableSQL(): string {
  return SQL_CREATE_TABLES;
}
