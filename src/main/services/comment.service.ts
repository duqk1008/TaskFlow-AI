/**
 * TaskFlow — Comment Service (sql.js)
 */

import { getDb } from '../database';
import { v4 as uuidv4 } from 'uuid';

export async function listComments(taskId: string): Promise<any[]> {
  const db = getDb();
  const comments: any[] = await db.prepare('SELECT * FROM task_comments WHERE task_id = ? ORDER BY created_at').all(taskId);
  const result = [];
  for (const c of comments) {
    const attachments = await db.prepare('SELECT * FROM comment_attachments WHERE comment_id = ?').all(c.id);
    result.push({ ...c, attachments });
  }
  return result;
}

export async function createComment(data: {
  taskId: string; content: string; author: string; replyToId?: string;
  attachments?: Array<{ fileName: string; fileSize: number; fileType: string; filePath: string }>;
}): Promise<any> {
  const db = getDb();
  const now = new Date().toISOString();
  const commentId = uuidv4();

  await db.prepare(
    'INSERT INTO task_comments (id, task_id, content, author, created_at, reply_to_id) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(commentId, data.taskId, data.content, data.author, now, data.replyToId || null);

  if (data.attachments?.length) {
    const insAtt = db.prepare(
      'INSERT INTO comment_attachments (id, comment_id, file_name, file_size, file_type, file_path, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const att of data.attachments) {
      await insAtt.run(uuidv4(), commentId, att.fileName, att.fileSize, att.fileType, att.filePath, now);
    }
  }

  await db.prepare(
    'INSERT INTO operation_history (id, task_id, operation_type, operator, operated_at, notes) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(uuidv4(), data.taskId, 'COMMENT', data.author, now, `添加评论: ${data.content.substring(0, 50)}`);

  const attachments = await db.prepare('SELECT * FROM comment_attachments WHERE comment_id = ?').all(commentId);
  const comment = await db.prepare('SELECT * FROM task_comments WHERE id = ?').get(commentId);
  return { ...comment, attachments };
}

export async function deleteComment(id: string): Promise<void> {
  const db = getDb();
  await db.prepare('DELETE FROM task_comments WHERE id = ?').run(id);
}
