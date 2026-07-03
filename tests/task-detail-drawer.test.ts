/**
 * TaskFlow — Task Detail Drawer Tests
 *
 * Tests the shared utility functions used in TaskDetailDrawer.tsx:
 *   - phasesToMap(): array → object map conversion
 *   - calcDuration(): days between two dates
 *   - fmtDate() / fmtDateTime(): ISO → display format
 *   - PHASE_ORDER / PHASE_LABELS consistency
 *   - PRIORITY_COLORS / STATUS_COLORS mapping completeness
 */

import { describe, it, expect } from 'vitest';
import { phasesToMap, calcDuration, fmtDate, fmtDateTime } from '@shared/utils/date-utils';
import { PHASE_ORDER, PHASE_LABELS, PRIORITY_COLORS, STATUS_COLORS } from '@shared/types/common';

describe('TaskDetailDrawer — phasesToMap()', () => {
  it('should return empty object for null/undefined', () => {
    expect(phasesToMap(null)).toEqual({});
    expect(phasesToMap(undefined)).toEqual({});
  });

  it('should return the input if it is already an object (not array)', () => {
    const obj = { reqEval: { plannedDate: '2026-01-01' } };
    expect(phasesToMap(obj)).toBe(obj);
  });

  it('should convert array of phases to a map keyed by phase name', () => {
    const phases = [
      { phase: 'reqEval', plannedDate: '2026-01-01' },
      { phase: 'solutionWrite', plannedDate: '2026-01-15' },
    ];
    const map = phasesToMap(phases);
    expect(map.reqEval).toEqual({ phase: 'reqEval', plannedDate: '2026-01-01' });
    expect(map.solutionWrite).toEqual({ phase: 'solutionWrite', plannedDate: '2026-01-15' });
  });
});

describe('TaskDetailDrawer — calcDuration()', () => {
  it('should return null if start or end is missing', () => {
    expect(calcDuration()).toBeNull();
    expect(calcDuration('2026-01-01')).toBeNull();
    expect(calcDuration(undefined, '2026-01-10')).toBeNull();
  });

  it('should return positive duration', () => {
    expect(calcDuration('2026-01-01', '2026-01-10')).toBe('9天');
  });

  it('should handle zero days', () => {
    expect(calcDuration('2026-01-01', '2026-01-01')).toBe('0天');
  });

  it('should flag negative duration', () => {
    const result = calcDuration('2026-01-10', '2026-01-01');
    expect(result).toContain('⚠');
    expect(result).toContain('9天');
  });
});

describe('TaskDetailDrawer — fmtDate()', () => {
  it('should return dash for null/undefined', () => {
    expect(fmtDate()).toBe('-');
    expect(fmtDate(undefined)).toBe('-');
  });

  it('should format ISO date to YYYY-MM-DD', () => {
    expect(fmtDate('2026-01-01')).toBe('2026-01-01');
    expect(fmtDate('2026-06-15')).toBe('2026-06-15');
  });

  it('should handle full datetime string', () => {
    expect(fmtDate('2026-01-01T10:30:00')).toBe('2026-01-01');
  });
});

describe('TaskDetailDrawer — fmtDateTime()', () => {
  it('should return dash for null/undefined', () => {
    expect(fmtDateTime()).toBe('-');
  });

  it('should include hours and minutes', () => {
    expect(fmtDateTime('2026-01-01T10:30:00')).toContain('10:30');
  });

  it('should format correctly', () => {
    expect(fmtDateTime('2026-06-15T14:45:00')).toBe('2026-06-15 14:45');
  });
});

describe('TaskDetailDrawer — PHASE_ORDER / PHASE_LABELS consistency', () => {
  it('should have a label for every phase in PHASE_ORDER', () => {
    for (const p of PHASE_ORDER) {
      expect(PHASE_LABELS[p]).toBeDefined();
      expect(typeof PHASE_LABELS[p]).toBe('string');
    }
  });

  it('should have exactly 6 phases', () => {
    expect(PHASE_ORDER).toHaveLength(6);
  });

  it('all PHASE_LABELS keys should be in PHASE_ORDER', () => {
    for (const key of Object.keys(PHASE_LABELS)) {
      expect(PHASE_ORDER.includes(key)).toBe(true);
    }
  });
});

describe('TaskDetailDrawer — PRIORITY_COLORS coverage', () => {
  const ALL_PRIORITIES = ['P0', 'P1', 'P2', 'P3'];

  it('should have color for each priority', () => {
    for (const p of ALL_PRIORITIES) {
      expect(PRIORITY_COLORS[p]).toBeDefined();
      expect(typeof PRIORITY_COLORS[p]).toBe('string');
    }
  });

  it('should have exactly 4 priority colors', () => {
    expect(Object.keys(PRIORITY_COLORS)).toHaveLength(4);
  });
});

describe('TaskDetailDrawer — STATUS_COLORS coverage', () => {
  const ALL_STATUSES = [
    'NOT_STARTED', 'REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING',
    'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY', 'DEPLOYED', 'CLOSED', 'CANCELLED',
    'PENDING', 'PROCESSING', 'COMPLETED',
  ];

  it('should have color for each status', () => {
    for (const s of ALL_STATUSES) {
      expect(STATUS_COLORS[s]).toBeDefined();
      expect(typeof STATUS_COLORS[s]).toBe('string');
    }
  });

  it('should have exactly 13 status colors', () => {
    expect(Object.keys(STATUS_COLORS)).toHaveLength(13);
  });
});
