/**
 * TaskFlow — Shared Date & Phase Utilities
 *
 * Pure functions extracted from components for shared use
 * by both source code and tests (eliminates code duplication).
 */

import dayjs from 'dayjs';

/** Convert phases array (from DB) to map keyed by phase name */
export function phasesToMap(phases: any[]): Record<string, any> {
  if (!phases) return {};
  if (!Array.isArray(phases)) return phases;
  const map: Record<string, any> = {};
  for (const p of phases) {
    map[p.phase || 'unknown'] = p;
  }
  return map;
}

/** Calculate duration in days between two ISO dates */
export function calcDuration(start?: string, end?: string): string | null {
  if (!start || !end) return null;
  const s = dayjs(start);
  const e = dayjs(end);
  if (!s.isValid() || !e.isValid()) return null;
  const days = e.diff(s, 'day');
  if (days < 0) return `⚠ ${Math.abs(days)}天`;
  return `${days}天`;
}

/** Format ISO date to display (YYYY-MM-DD) */
export function fmtDate(d?: string): string {
  return d ? dayjs(d).format('YYYY-MM-DD') : '-';
}

/** Format ISO datetime to display (YYYY-MM-DD HH:mm) */
export function fmtDateTime(d?: string): string {
  return d ? dayjs(d).format('YYYY-MM-DD HH:mm') : '-';
}
