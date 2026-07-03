-- TaskFlow Database Initial Migration
-- 需求开发规格说明书 v2.0
-- Generated: 2026-05-17

-- ============================================================
-- Pragmas
-- ============================================================
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- ============================================================
-- 1. users
-- ============================================================
CREATE TABLE IF NOT EXISTS `users` (
  `id` text PRIMARY KEY NOT NULL,
  `username` text NOT NULL,
  `password_hash` text NOT NULL,
  `display_name` text NOT NULL,
  `role` text NOT NULL DEFAULT 'user',
  `project_ids` text NOT NULL DEFAULT '[]',
  `status` text NOT NULL DEFAULT 'active',
  `created_at` text NOT NULL,
  `last_login_at` text
);

CREATE UNIQUE INDEX IF NOT EXISTS `users_username_unique`
  ON `users` (`username`);

-- ============================================================
-- 2. portfolios
-- ============================================================
CREATE TABLE IF NOT EXISTS `portfolios` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `description` text,
  `manager` text NOT NULL,
  `status` text NOT NULL DEFAULT 'PLANNING',
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL
);

-- ============================================================
-- 3. projects
-- ============================================================
CREATE TABLE IF NOT EXISTS `projects` (
  `id` text PRIMARY KEY NOT NULL,
  `portfolio_id` text NOT NULL,
  `name` text NOT NULL,
  `system` text NOT NULL,
  `description` text,
  `manager` text NOT NULL,
  `status` text NOT NULL DEFAULT 'PLANNING',
  `planned_start_date` text,
  `planned_end_date` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`portfolio_id`) REFERENCES `portfolios`(`id`) ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `projects_portfolio_id_idx`
  ON `projects` (`portfolio_id`);

-- ============================================================
-- 4. tasks
-- ============================================================
CREATE TABLE IF NOT EXISTS `tasks` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `system` text NOT NULL,
  `module` text NOT NULL,
  `demand_type` text NOT NULL,
  `demand_code` text NOT NULL,
  `priority` text NOT NULL,
  `proposer` text NOT NULL,
  `description` text NOT NULL,
  `planned_start_date` text NOT NULL,
  `business_contact` text,
  `business_consultant` text,
  `developer` text NOT NULL,
  `status` text NOT NULL DEFAULT 'NOT_STARTED',
  `actual_hours` real NOT NULL DEFAULT 0,
  `estimated_hours` real,
  `actual_hours_manually_set` integer NOT NULL DEFAULT 0,
  `notes` text,
  `tags` text NOT NULL DEFAULT '[]',
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE cascade
);

CREATE UNIQUE INDEX IF NOT EXISTS `tasks_demand_code_unique`
  ON `tasks` (`demand_code`);

CREATE INDEX IF NOT EXISTS `tasks_project_id_idx`
  ON `tasks` (`project_id`);

CREATE INDEX IF NOT EXISTS `tasks_status_idx`
  ON `tasks` (`status`);

CREATE INDEX IF NOT EXISTS `tasks_priority_idx`
  ON `tasks` (`priority`);

CREATE INDEX IF NOT EXISTS `tasks_developer_idx`
  ON `tasks` (`developer`);

CREATE INDEX IF NOT EXISTS `tasks_demand_type_idx`
  ON `tasks` (`demand_type`);

CREATE INDEX IF NOT EXISTS `tasks_system_idx`
  ON `tasks` (`system`);

CREATE INDEX IF NOT EXISTS `tasks_module_idx`
  ON `tasks` (`module`);

CREATE INDEX IF NOT EXISTS `tasks_planned_start_date_idx`
  ON `tasks` (`planned_start_date`);

-- ============================================================
-- 5. task_phases
-- ============================================================
CREATE TABLE IF NOT EXISTS `task_phases` (
  `id` text PRIMARY KEY NOT NULL,
  `task_id` text NOT NULL,
  `phase` text NOT NULL,
  `planned_date` text,
  `actual_date` text,
  `conclusion` text,
  FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `task_phases_task_id_idx`
  ON `task_phases` (`task_id`);

CREATE INDEX IF NOT EXISTS `task_phases_phase_idx`
  ON `task_phases` (`phase`);

-- ============================================================
-- 6. task_attachments
-- ============================================================
CREATE TABLE IF NOT EXISTS `task_attachments` (
  `id` text PRIMARY KEY NOT NULL,
  `task_id` text NOT NULL,
  `file_name` text NOT NULL,
  `file_size` integer NOT NULL,
  `file_type` text NOT NULL,
  `file_path` text NOT NULL,
  `uploaded_at` text NOT NULL,
  FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `task_attachments_task_id_idx`
  ON `task_attachments` (`task_id`);

-- ============================================================
-- 7. task_dependencies
-- ============================================================
CREATE TABLE IF NOT EXISTS `task_dependencies` (
  `id` text PRIMARY KEY NOT NULL,
  `predecessor_id` text NOT NULL,
  `successor_id` text NOT NULL,
  `dependency_type` text NOT NULL DEFAULT 'FS',
  `created_at` text NOT NULL,
  FOREIGN KEY (`predecessor_id`) REFERENCES `tasks`(`id`) ON DELETE cascade,
  FOREIGN KEY (`successor_id`) REFERENCES `tasks`(`id`) ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `task_dependencies_predecessor_id_idx`
  ON `task_dependencies` (`predecessor_id`);

CREATE INDEX IF NOT EXISTS `task_dependencies_successor_id_idx`
  ON `task_dependencies` (`successor_id`);

-- Prevent duplicate dependency pairs
CREATE UNIQUE INDEX IF NOT EXISTS `task_dependencies_pair_unique`
  ON `task_dependencies` (`predecessor_id`, `successor_id`);

-- ============================================================
-- 8. task_comments
-- ============================================================
CREATE TABLE IF NOT EXISTS `task_comments` (
  `id` text PRIMARY KEY NOT NULL,
  `task_id` text NOT NULL,
  `content` text NOT NULL,
  `author` text NOT NULL,
  `created_at` text NOT NULL,
  `reply_to_id` text,
  FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `task_comments_task_id_idx`
  ON `task_comments` (`task_id`);

CREATE INDEX IF NOT EXISTS `task_comments_reply_to_id_idx`
  ON `task_comments` (`reply_to_id`);

-- ============================================================
-- 9. comment_attachments
-- ============================================================
CREATE TABLE IF NOT EXISTS `comment_attachments` (
  `id` text PRIMARY KEY NOT NULL,
  `comment_id` text NOT NULL,
  `file_name` text NOT NULL,
  `file_size` integer NOT NULL,
  `file_type` text NOT NULL,
  `file_path` text NOT NULL,
  `uploaded_at` text NOT NULL,
  FOREIGN KEY (`comment_id`) REFERENCES `task_comments`(`id`) ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `comment_attachments_comment_id_idx`
  ON `comment_attachments` (`comment_id`);

-- ============================================================
-- 10. operation_history
-- ============================================================
CREATE TABLE IF NOT EXISTS `operation_history` (
  `id` text PRIMARY KEY NOT NULL,
  `task_id` text NOT NULL,
  `operation_type` text NOT NULL,
  `changes` text,
  `operator` text NOT NULL,
  `operated_at` text NOT NULL,
  `notes` text,
  FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `operation_history_task_id_idx`
  ON `operation_history` (`task_id`);

CREATE INDEX IF NOT EXISTS `operation_history_operator_idx`
  ON `operation_history` (`operator`);

CREATE INDEX IF NOT EXISTS `operation_history_operated_at_idx`
  ON `operation_history` (`operated_at`);

-- ============================================================
-- 11. personal_tasks
-- ============================================================
CREATE TABLE IF NOT EXISTS `personal_tasks` (
  `id` text PRIMARY KEY NOT NULL,
  `title` text NOT NULL,
  `description` text,
  `list_name` text,
  `priority` text,
  `due_date` text,
  `reminder_time` text,
  `tags` text NOT NULL DEFAULT '[]',
  `repeat_rule` text NOT NULL DEFAULT 'none',
  `is_completed` integer NOT NULL DEFAULT 0,
  `related_project_task_id` text,
  `created_by` text NOT NULL,
  `created_at` text NOT NULL
);

CREATE INDEX IF NOT EXISTS `personal_tasks_created_by_idx`
  ON `personal_tasks` (`created_by`);

CREATE INDEX IF NOT EXISTS `personal_tasks_list_name_idx`
  ON `personal_tasks` (`list_name`);

CREATE INDEX IF NOT EXISTS `personal_tasks_due_date_idx`
  ON `personal_tasks` (`due_date`);

CREATE INDEX IF NOT EXISTS `personal_tasks_is_completed_idx`
  ON `personal_tasks` (`is_completed`);

-- ============================================================
-- 12. checklist_items
-- ============================================================
CREATE TABLE IF NOT EXISTS `checklist_items` (
  `id` text PRIMARY KEY NOT NULL,
  `personal_task_id` text NOT NULL,
  `text` text NOT NULL,
  `is_completed` integer NOT NULL DEFAULT 0,
  `order` integer NOT NULL DEFAULT 0,
  FOREIGN KEY (`personal_task_id`) REFERENCES `personal_tasks`(`id`) ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `checklist_items_personal_task_id_idx`
  ON `checklist_items` (`personal_task_id`);

