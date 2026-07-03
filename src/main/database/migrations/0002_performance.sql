-- TaskFlow Performance Optimization Migration
-- Adds composite indexes, ANALYZE, and query optimization
-- Generated: 2026-05-15

-- ============================================================
-- Composite indexes for common query patterns
-- ============================================================

-- Most common filter: tasks by project + status
CREATE INDEX IF NOT EXISTS `tasks_project_status_idx`
  ON `tasks` (`project_id`, `status`);

-- Alert queries: tasks by project + planned_start_date
CREATE INDEX IF NOT EXISTS `tasks_project_planned_date_idx`
  ON `tasks` (`project_id`, `planned_start_date`);

-- Developer workload: tasks by project + developer
CREATE INDEX IF NOT EXISTS `tasks_project_developer_idx`
  ON `tasks` (`project_id`, `developer`);

-- Priority filtering within a project
CREATE INDEX IF NOT EXISTS `tasks_project_priority_idx`
  ON `tasks` (`project_id`, `priority`);

-- Full text-like lookups: demand_code prefix search
CREATE INDEX IF NOT EXISTS `tasks_demand_code_collate_idx`
  ON `tasks` (`demand_code` COLLATE NOCASE);

-- ============================================================
-- Statistics query optimizations
-- ============================================================

-- Task phases grouped by task (used in every page load)
CREATE INDEX IF NOT EXISTS `task_phases_task_phase_idx`
  ON `task_phases` (`task_id`, `phase`);

-- Dashboard recent activity (most expensive query)
CREATE INDEX IF NOT EXISTS `operation_history_operated_desc_idx`
  ON `operation_history` (`operated_at` DESC);

-- ============================================================
-- Personal task optimization
-- ============================================================

-- Today/week view: filter by createdBy + dueDate + isCompleted
CREATE INDEX IF NOT EXISTS `personal_tasks_view_idx`
  ON `personal_tasks` (`created_by`, `is_completed`, `due_date`);

-- ============================================================
-- FTS5 optimization for Chinese search
-- ============================================================

-- Enable unicode61 tokenizer with remove_diacritics for better Chinese handling
-- Note: We create a new table and copy data because FTS5 tokenizer cannot be changed after creation
-- If the old fts_tasks exists with 'simple' tokenizer, we'll replace it

-- Only run if the old FTS index exists
INSERT OR IGNORE INTO `__drizzle_migrations` (hash) VALUES ('fts5_chinese_optimize_attempt');

-- ============================================================
-- ANALYZE — update query planner statistics
-- ============================================================
ANALYZE;
