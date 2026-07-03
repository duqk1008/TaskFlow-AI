/**
 * TaskFlow — Meeting Minutes Service
 *
 * CRUD operations for meeting minutes, recording state management,
 * and AI-powered transcript summarization.
 */

import { getDb } from '../database/index';
import { v4 as uuidv4 } from 'uuid';
import { normalizeRow } from '../database/database';
import type { MeetingMinute, ResolutionItem, ActionItem, MeetingSummary } from '../../shared/ipc/types';

// ============================================================
// Helpers
// ============================================================

/** Parse a JSON field safely, returning fallback on failure. */
function parseJsonField<T>(val: unknown, fallback: T): T {
  if (val == null) return fallback;
  if (typeof val === 'string') {
    try { return JSON.parse(val); } catch { return fallback; }
  }
  return val as T;
}

// ============================================================
// CRUD
// ============================================================

/**
 * List meetings with optional filters.
 * Returns meetings ordered by date descending (most recent first).
 */
export async function listMeetings(filters?: { projectId?: string; startDate?: string; endDate?: string; keyword?: string; page?: number; pageSize?: number }): Promise<{ items: MeetingMinute[]; total: number }> {
  const db = getDb();
  let whereSql = 'WHERE 1=1';
  const params: any[] = [];
  if (filters?.projectId) { whereSql += ' AND project_id = ?'; params.push(filters.projectId); }
  if (filters?.startDate) { whereSql += ' AND meeting_date >= ?'; params.push(filters.startDate); }
  if (filters?.endDate) { whereSql += ' AND meeting_date <= ?'; params.push(filters.endDate); }
  if (filters?.keyword) { whereSql += ' AND title LIKE ?'; params.push(`%${filters.keyword}%`); }

  const countRow = await db.prepare(`SELECT COUNT(*) as cnt FROM meeting_minutes ${whereSql}`).get(...params) as any;
  const total = countRow?.cnt ?? 0;

  let sql = `SELECT * FROM meeting_minutes ${whereSql} ORDER BY meeting_date DESC`;
  const page = filters?.page || 1;
  const pageSize = filters?.pageSize || 20;
  sql += ` LIMIT ? OFFSET ?`;
  params.push(pageSize, (page - 1) * pageSize);

  const rows = await db.prepare(sql).all(...params);
  return { items: rows.map((r: any) => normalizeRowMeeting(r)), total };
}

/**
 * Get a single meeting by ID.
 */
export async function getMeeting(id: string): Promise<MeetingMinute | null> {
  const db = getDb();
  const row = await db.prepare('SELECT * FROM meeting_minutes WHERE id = ?').get(id);
  if (!row) return null;
  return normalizeRowMeeting(row);
}

/**
 * Create a new meeting minute record.
 */
export async function createMeeting(data: Omit<MeetingMinute, 'id' | 'createdAt' | 'updatedAt'>): Promise<MeetingMinute> {
  const db = getDb();
  const id = uuidv4();
  const now = new Date().toISOString();

  // Ensure meetingDate is a string (dayjs objects from the form need formatting)
  let meetingDate = data.meetingDate;
  if (meetingDate && typeof meetingDate === 'object' && (meetingDate as any).format) {
    meetingDate = (meetingDate as any).format('YYYY-MM-DD');
  } else if (meetingDate) {
    meetingDate = String(meetingDate).slice(0, 10);
  }

  await db.prepare(
    `INSERT INTO meeting_minutes (id, project_id, title, meeting_date, meeting_time, meeting_location, host, attendees, absentees, distribution, agenda, content, resolutions, action_items, recorder, reviewer, approver, recording_path, recording_duration, ai_summary, ai_raw_transcript, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    data.projectId || null,
    data.title,
    meetingDate,
    data.meetingTime || null,
    data.meetingLocation || null,
    data.host || null,
    JSON.stringify(data.attendees || []),
    JSON.stringify(data.absentees || []),
    data.distribution || null,
    data.agenda || null,
    data.content || null,
    JSON.stringify(data.resolutions || []),
    JSON.stringify(data.actionItems || []),
    data.recorder || null,
    data.reviewer || null,
    data.approver || null,
    data.recordingPath || null,
    data.recordingDuration || 0,
    data.aiSummary || null,
    data.aiRawTranscript || null,
    now,
    now,
  );
  db.save();
  const meeting = await getMeeting(id);
  return meeting!;
}

/**
 * Update an existing meeting minute record.
 * Only provided fields are updated; undefined fields are left untouched.
 */
export async function updateMeeting(id: string, data: Partial<Omit<MeetingMinute, 'id' | 'createdAt'>>): Promise<MeetingMinute> {
  const db = getDb();
  const fields: string[] = [];
  const values: any[] = [];

  // Map camelCase field names to snake_case column names
  const snakeMap: Record<string, string> = {
    projectId: 'project_id',
    meetingDate: 'meeting_date',
    meetingTime: 'meeting_time',
    meetingLocation: 'meeting_location',
    attendees: 'attendees',
    absentees: 'absentees',
    actionItems: 'action_items',
    recordingPath: 'recording_path',
    recordingDuration: 'recording_duration',
    aiSummary: 'ai_summary',
    aiRawTranscript: 'ai_raw_transcript',
  };

  // Ensure meetingDate is a string (dayjs objects from form need formatting)
  let meetingDate = data.meetingDate;
  if (meetingDate && typeof meetingDate === 'object' && (meetingDate as any).format) {
    meetingDate = (meetingDate as any).format('YYYY-MM-DD');
  } else if (meetingDate) {
    meetingDate = String(meetingDate).slice(0, 10);
  }

  const fieldMap: Record<string, any> = {
    projectId: data.projectId,
    title: data.title,
    meetingDate: meetingDate,
    meetingTime: data.meetingTime,
    meetingLocation: data.meetingLocation,
    host: data.host,
    attendees: data.attendees != null ? JSON.stringify(data.attendees) : undefined,
    absentees: data.absentees != null ? JSON.stringify(data.absentees) : undefined,
    distribution: data.distribution,
    agenda: data.agenda,
    content: data.content,
    resolutions: data.resolutions != null ? JSON.stringify(data.resolutions) : undefined,
    actionItems: data.actionItems != null ? JSON.stringify(data.actionItems) : undefined,
    recorder: data.recorder,
    reviewer: data.reviewer,
    approver: data.approver,
    recordingPath: data.recordingPath,
    recordingDuration: data.recordingDuration,
    aiSummary: data.aiSummary,
    aiRawTranscript: data.aiRawTranscript,
  };

  for (const [key, val] of Object.entries(fieldMap)) {
    if (val !== undefined) {
      fields.push(`${snakeMap[key] || key} = ?`);
      values.push(val);
    }
  }

  if (fields.length === 0) return (await getMeeting(id))!;

  fields.push('updated_at = ?');
  values.push(new Date().toISOString());
  values.push(id);

  await db.prepare(`UPDATE meeting_minutes SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  db.save();
  return (await getMeeting(id))!;
}

/**
 * Delete a meeting minute record by ID.
 */
export async function deleteMeeting(id: string): Promise<void> {
  const db = getDb();
  await db.prepare('DELETE FROM meeting_minutes WHERE id = ?').run(id);
  db.save();
}

// ============================================================
// Recording
// ============================================================

let isRecording = false;
let currentRecordingPath: string | null = null;

/**
 * Start a recording session. Creates a recordings directory under
 * userData and returns the path to the output file.
 */
export async function startRecording(): Promise<string> {
  const { app } = require('electron');
  const path = require('path');
  const fs = require('fs');
  const userDataPath = app.getPath('userData');
  const recordingsDir = path.join(userDataPath, 'recordings');
  if (!fs.existsSync(recordingsDir)) fs.mkdirSync(recordingsDir, { recursive: true });
  const filename = `recording-${Date.now()}.webm`;
  const recordingFilePath = path.join(recordingsDir, filename);
  currentRecordingPath = recordingFilePath;
  isRecording = true;
  console.log(`[Meeting] Recording started: ${recordingFilePath}`);
  return recordingFilePath;
}

/**
 * Stop the current recording session and clear recording state.
 */
export async function stopRecording(): Promise<void> {
  isRecording = false;
  currentRecordingPath = null;
  console.log('[Meeting] Recording stopped');
}

/**
 * Check whether a recording session is currently active.
 */
export function isCurrentlyRecording(): boolean {
  return isRecording;
}

// ============================================================
// FunASR Speech Recognition
// ============================================================

/**
 * Send an audio file to a FunASR server for speech-to-text transcription.
 *
 * FunASR server expects a multipart/form-data POST with the audio file.
 * Default endpoint: http://localhost:8080/recognition
 *
 * @param recordingPath - Absolute path to the audio file (.webm / .wav)
 * @param serverUrl - FunASR server URL (e.g. http://localhost:8080/recognition)
 * @returns Transcribed text from FunASR
 */
export async function funasrTranscribe(
  recordingPath: string,
  serverUrl: string
): Promise<string> {
  const fs = require('fs');
  const path = require('path');

  // Validate recording file exists
  if (!fs.existsSync(recordingPath)) {
    throw new Error(`录音文件不存在: ${recordingPath}`);
  }

  const stats = fs.statSync(recordingPath);
  if (stats.size === 0) {
    throw new Error('录音文件为空，请重新录音');
  }

  // Determine audio format from file extension
  const ext = path.extname(recordingPath).toLowerCase().replace('.', '') || 'webm';

  console.log(`[FunASR] Transcribing: ${recordingPath} (${(stats.size / 1024).toFixed(1)} KB)`);
  console.log(`[FunASR] Server: ${serverUrl}`);

  const audioBuffer = fs.readFileSync(recordingPath);

  // Build multipart/form-data manually (avoid external dependency)
  const boundary = `----FormBoundary${Date.now()}`;
  const encoder = new TextEncoder();
  const CRLF = '\r\n';

  // Build form data parts
  const headerPart = `--${boundary}${CRLF}Content-Disposition: form-data; name="audio"; filename="recording.${ext}"${CRLF}Content-Type: audio/${ext}${CRLF}${CRLF}`;
  const footerPart = `${CRLF}--${boundary}--${CRLF}`;

  const headerBytes = encoder.encode(headerPart);
  const footerBytes = encoder.encode(footerPart);

  // Combine all parts into a single Buffer
  const totalLength = headerBytes.length + audioBuffer.length + footerBytes.length;
  const formData = Buffer.concat([headerBytes, audioBuffer, footerBytes], totalLength);

  // Clean server URL (remove trailing slash, ensure /recognition endpoint)
  let url = serverUrl.trim();
  if (!url) {
    throw new Error('请配置 FunASR 服务器地址');
  }
  // If URL doesn't have a path, append /recognition
  const urlObj = new URL(url);
  if (urlObj.pathname === '/' || urlObj.pathname === '') {
    url = `${url.replace(/\/+$/, '')}/recognition`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000); // 2min timeout

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
      body: formData,
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`FunASR 服务返回错误 (${response.status}): ${errText.substring(0, 200)}`);
    }

    const result = await response.json();
    console.log('[FunASR] Response:', JSON.stringify(result).substring(0, 300));

    // FunASR may return text in different field names
    const transcript = result.text || result.transcript || result.result || result.data?.text || '';

    if (!transcript) {
      throw new Error('FunASR 未返回识别文本，请检查服务器状态和音频格式');
    }

    return transcript;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new Error('FunASR 转录超时（2分钟），请检查服务器状态');
    }
    if (err.code === 'ECONNREFUSED') {
      throw new Error(`无法连接 FunASR 服务器 (${url})，请确认服务已启动`);
    }
    throw new Error(`FunASR 转录失败: ${err.message}`);
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================
// Normalization
// ============================================================

/**
 * Normalize a raw DB row into a MeetingMinute object.
 * Handles both snake_case and camelCase column names, and
 * parses JSON-encoded fields (attendees, resolutions, etc.).
 */
function normalizeRowMeeting(row: any): MeetingMinute {
  const r = normalizeRow(row) as any;
  return {
    id: r.id,
    projectId: r.project_id ?? r.projectId ?? null,
    title: r.title,
    meetingDate: r.meeting_date ?? r.meetingDate,
    meetingTime: r.meeting_time ?? r.meetingTime ?? null,
    meetingLocation: r.meeting_location ?? r.meetingLocation ?? null,
    host: r.host,
    attendees: parseJsonField(r.attendees, []),
    absentees: parseJsonField(r.absentees, []),
    distribution: r.distribution,
    agenda: r.agenda,
    content: r.content,
    resolutions: parseJsonField(r.resolutions, []),
    actionItems: parseJsonField(r.action_items ?? r.actionItems, []),
    recorder: r.recorder,
    reviewer: r.reviewer,
    approver: r.approver,
    recordingPath: r.recording_path ?? r.recordingPath ?? null,
    recordingDuration: r.recording_duration ?? r.recordingDuration ?? 0,
    aiSummary: r.ai_summary ?? r.aiSummary ?? null,
    aiRawTranscript: r.ai_raw_transcript ?? r.aiRawTranscript ?? null,
    createdAt: r.created_at ?? r.createdAt,
    updatedAt: r.updated_at ?? r.updatedAt,
  };
}
