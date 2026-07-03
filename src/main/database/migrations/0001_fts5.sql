-- TaskFlow FTS5 Full-Text Search Migration
-- Split from 0000_initial.sql for safe rollback

-- Task FTS5 index
CREATE VIRTUAL TABLE IF NOT EXISTS `fts_tasks` USING fts5(
  `demand_code`,
  `description`,
  `notes`,
  `proposer`,
  `developer`,
  content='tasks',
  content_rowid='rowid'
);

-- Comment FTS5 index
CREATE VIRTUAL TABLE IF NOT EXISTS `fts_comments` USING fts5(
  `content`,
  `author`,
  content='task_comments',
  content_rowid='rowid'
);

-- tasks INSERT -> fts_tasks
CREATE TRIGGER IF NOT EXISTS `tasks_ai` AFTER INSERT ON `tasks` BEGIN
  INSERT INTO `fts_tasks`(`rowid`, `demand_code`, `description`, `notes`, `proposer`, `developer`)
  VALUES (NEW.rowid, NEW.demand_code, NEW.description, NEW.notes, NEW.proposer, NEW.developer);
END;

-- tasks DELETE -> fts_tasks
CREATE TRIGGER IF NOT EXISTS `tasks_ad` AFTER DELETE ON `tasks` BEGIN
  INSERT INTO `fts_tasks`(`fts_tasks`, `rowid`, `demand_code`, `description`, `notes`, `proposer`, `developer`)
  VALUES ('delete', OLD.rowid, OLD.demand_code, OLD.description, OLD.notes, OLD.proposer, OLD.developer);
END;

-- tasks UPDATE -> fts_tasks
CREATE TRIGGER IF NOT EXISTS `tasks_au` AFTER UPDATE ON `tasks` BEGIN
  INSERT INTO `fts_tasks`(`fts_tasks`, `rowid`, `demand_code`, `description`, `notes`, `proposer`, `developer`)
  VALUES ('delete', OLD.rowid, OLD.demand_code, OLD.description, OLD.notes, OLD.proposer, OLD.developer);
  INSERT INTO `fts_tasks`(`rowid`, `demand_code`, `description`, `notes`, `proposer`, `developer`)
  VALUES (NEW.rowid, NEW.demand_code, NEW.description, NEW.notes, NEW.proposer, NEW.developer);
END;

-- task_comments INSERT -> fts_comments
CREATE TRIGGER IF NOT EXISTS `task_comments_ai` AFTER INSERT ON `task_comments` BEGIN
  INSERT INTO `fts_comments`(`rowid`, `content`, `author`)
  VALUES (NEW.rowid, NEW.content, NEW.author);
END;

-- task_comments DELETE -> fts_comments
CREATE TRIGGER IF NOT EXISTS `task_comments_ad` AFTER DELETE ON `task_comments` BEGIN
  INSERT INTO `fts_comments`(`fts_comments`, `rowid`, `content`, `author`)
  VALUES ('delete', OLD.rowid, OLD.content, OLD.author);
END;

-- task_comments UPDATE -> fts_comments
CREATE TRIGGER IF NOT EXISTS `task_comments_au` AFTER UPDATE ON `task_comments` BEGIN
  INSERT INTO `fts_comments`(`fts_comments`, `rowid`, `content`, `author`)
  VALUES ('delete', OLD.rowid, OLD.content, OLD.author);
  INSERT INTO `fts_comments`(`rowid`, `content`, `author`)
  VALUES (NEW.rowid, NEW.content, NEW.author);
END;
