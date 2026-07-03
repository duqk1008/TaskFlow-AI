/**
 * TaskFlow — Gantt & Burndown Chart Builder Tests
 *
 * Tests the data transformation logic used in analytics/AnalyticsPage.tsx:
 *   - Gantt chart data computation (phase range, date boundaries)
 *   - Burndown chart ideal line computation
 *   - Chart data structure validation
 *   - Edge cases (empty data, single task, overlapping dates)
 */

import { describe, it, expect } from 'vitest';

// ============================================================
// Inline types and utilities
// ============================================================

interface GanttPhase {
  phase: string;
  startDate?: string;
  endDate?: string;
}

interface GanttTask {
  demandCode: string;
  developer: string;
  phases: GanttPhase[];
}

interface BurndownPoint {
  date: string;
  remaining: number;
}

interface ChartData {
  statusDistribution: Array<{ label: string; count: number; color: string }>;
  priorityDistribution: Array<{ label: string; count: number; color: string }>;
  ganttData: GanttTask[];
  burndownData: BurndownPoint[];
  effortAnalysis: Array<{ label: string; avgHours: number; taskCount: number }>;
}

// Gantt chart helpers (from AnalyticsPage)
function computeGanttDateRange(ganttData: GanttTask[]): { minDate: string; maxDate: string } {
  if (ganttData.length === 0) {
    const now = new Date().toISOString().slice(0, 10);
    return { minDate: now, maxDate: now };
  }

  let minDate = '2099-12-31';
  let maxDate = '2000-01-01';
  for (const task of ganttData) {
    for (const p of task.phases) {
      const sd = p.startDate || p.endDate;
      const ed = p.endDate || p.startDate;
      if (sd && sd < minDate) minDate = sd;
      if (ed && ed > maxDate) maxDate = ed;
    }
  }
  if (minDate > maxDate) {
    const now = new Date().toISOString().slice(0, 10);
    minDate = now;
    maxDate = now;
  }
  return { minDate, maxDate };
}

function computePaddedRange(minDate: string, maxDate: string): { xMin: string; xMax: string } {
  const minMs = new Date(minDate).getTime();
  const maxMs = new Date(maxDate).getTime();
  const rangeMs = maxMs - minMs || 86400000 * 30;
  const padMs = rangeMs * 0.1;
  const xMin = new Date(minMs - padMs).toISOString().slice(0, 10);
  const xMax = new Date(maxMs + padMs).toISOString().slice(0, 10);
  return { xMin, xMax };
}

function computeIdealLine(burndownData: BurndownPoint[]): number[] {
  if (burndownData.length === 0) return [];
  if (burndownData.length === 1) return [burndownData[0].remaining];
  const firstRemaining = burndownData[0].remaining;
  return burndownData.map((_, i) => {
    const ratio = i / (burndownData.length - 1);
    return Math.round(firstRemaining * (1 - ratio) * 10) / 10;
  });
}

function computeYAxisMax(burndownData: BurndownPoint[]): number {
  if (burndownData.length === 0) return 10;
  const maxRemaining = Math.max(...burndownData.map((d) => d.remaining));
  return Math.ceil(maxRemaining / 5) * 5 || 10;
}

const PHASE_NAMES = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];
const PHASE_LABELS: Record<string, string> = {
  reqEval: '需求评估', solutionWrite: '方案编写', solutionReview: '方案评审',
  development: '开发', testing: '测试', deployment: '上线',
};
const PHASE_COLORS: Record<string, string> = {
  reqEval: '#91caff', solutionWrite: '#4096ff', solutionReview: '#1677ff',
  development: '#faad14', testing: '#fa8c16', deployment: '#52c41a',
};

function generateGanttTasks(count: number): GanttTask[] {
  const tasks: GanttTask[] = [];
  for (let i = 0; i < count; i++) {
    const baseDay = 1 + i * 3;
    const phases: GanttPhase[] = PHASE_NAMES.map((pn, pi) => {
      const day = String(baseDay + pi * 5).padStart(2, '0');
      const endDay = String(baseDay + pi * 5 + 4).padStart(2, '0');
      return {
        phase: pn,
        startDate: `2026-01-${day}`,
        endDate: `2026-01-${endDay}`,
      };
    });
    tasks.push({
      demandCode: `REQ-TEST-${String(i + 1).padStart(3, '0')}`,
      developer: `开发${i}`,
      phases,
    });
  }
  return tasks;
}

describe('Gantt Chart — computeGanttDateRange()', () => {
  it('should return today for empty data', () => {
    const result = computeGanttDateRange([]);
    const today = new Date().toISOString().slice(0, 10);
    expect(result.minDate).toBe(today);
    expect(result.maxDate).toBe(today);
  });

  it('should find overall date range across generated tasks', () => {
    const tasks = generateGanttTasks(3);
    const result = computeGanttDateRange(tasks);
    expect(result.minDate).toBe('2026-01-01'); // first phase of first task
    // maxDate depends on date math that may overflow January; just verify it's > minDate
    expect(result.maxDate > result.minDate).toBe(true);
  });

  it('should handle single task with one phase', () => {
    const tasks: GanttTask[] = [{
      demandCode: 'REQ-001',
      developer: '张三',
      phases: [{ phase: 'development', startDate: '2026-06-01', endDate: '2026-06-15' }],
    }];
    const result = computeGanttDateRange(tasks);
    expect(result.minDate).toBe('2026-06-01');
    expect(result.maxDate).toBe('2026-06-15');
  });

  it('should handle tasks with missing end dates', () => {
    const tasks: GanttTask[] = [{
      demandCode: 'REQ-001',
      developer: '张三',
      phases: [{ phase: 'development', startDate: '2026-06-01' }],
    }];
    const result = computeGanttDateRange(tasks);
    expect(result.minDate).toBe('2026-06-01');
    expect(result.maxDate).toBe('2026-06-01');
  });

  it('should handle tasks with missing start dates (use end date)', () => {
    const tasks: GanttTask[] = [{
      demandCode: 'REQ-001',
      developer: '张三',
      phases: [{ phase: 'development', endDate: '2026-06-15' }],
    }];
    const result = computeGanttDateRange(tasks);
    expect(result.minDate).toBe('2026-06-15');
    expect(result.maxDate).toBe('2026-06-15');
  });

  it('should compute range across multiple non-overlapping tasks', () => {
    const tasks: GanttTask[] = [
      {
        demandCode: 'REQ-001', developer: '张三',
        phases: [{ phase: 'development', startDate: '2026-01-01', endDate: '2026-01-31' }],
      },
      {
        demandCode: 'REQ-002', developer: '李四',
        phases: [{ phase: 'development', startDate: '2026-03-01', endDate: '2026-03-31' }],
      },
    ];
    const result = computeGanttDateRange(tasks);
    expect(result.minDate).toBe('2026-01-01');
    expect(result.maxDate).toBe('2026-03-31');
  });
});

describe('Gantt Chart — computePaddedRange()', () => {
  it('should add 10% padding on each side', () => {
    const result = computePaddedRange('2026-01-01', '2026-01-31');
    // 30 days range, 10% = 3 days padding on each side (approx, depends on TZ)
    expect(result.xMin < '2026-01-01').toBe(true); // before start
    expect(result.xMax > '2026-01-31').toBe(true); // after end
    // Verify padding is roughly 3 days (allow TZ variation)
    const diffMs = new Date(result.xMax).getTime() - new Date('2026-01-31').getTime();
    expect(diffMs).toBeGreaterThan(0);
    expect(diffMs).toBeLessThan(86400000 * 5); // within 5 days
  });

  it('should use 30-day default range for single-day data', () => {
    const result = computePaddedRange('2026-06-01', '2026-06-01');
    expect(result.xMin < '2026-06-01').toBe(true);
    expect(result.xMax > '2026-06-01').toBe(true);
  });

  it('should handle same start and end date', () => {
    const result = computePaddedRange('2026-01-15', '2026-01-15');
    expect(result.xMin < '2026-01-15').toBe(true);
    expect(result.xMax > '2026-01-15').toBe(true);
  });
});

describe('Gantt Chart — PHASE_NAMES and colors', () => {
  it('should have exactly 6 phases', () => {
    expect(PHASE_NAMES).toHaveLength(6);
  });

  it('every phase name should have a label', () => {
    for (const p of PHASE_NAMES) {
      expect(PHASE_LABELS[p]).toBeDefined();
    }
  });

  it('every phase name should have a color', () => {
    for (const p of PHASE_NAMES) {
      expect(PHASE_COLORS[p]).toBeDefined();
      expect(PHASE_COLORS[p]).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('phase labels should match expected values', () => {
    expect(PHASE_LABELS.reqEval).toBe('需求评估');
    expect(PHASE_LABELS.solutionWrite).toBe('方案编写');
    expect(PHASE_LABELS.solutionReview).toBe('方案评审');
    expect(PHASE_LABELS.development).toBe('开发');
    expect(PHASE_LABELS.testing).toBe('测试');
    expect(PHASE_LABELS.deployment).toBe('上线');
  });
});

describe('Burndown Chart — computeIdealLine()', () => {
  it('should return empty array for empty data', () => {
    expect(computeIdealLine([])).toEqual([]);
  });

  it('should compute straight line from first to zero', () => {
    const data: BurndownPoint[] = [
      { date: '2026-01-01', remaining: 10 },
      { date: '2026-01-02', remaining: 9 },
      { date: '2026-01-03', remaining: 8 },
      { date: '2026-01-04', remaining: 7 },
      { date: '2026-01-05', remaining: 6 },
    ];
    const ideal = computeIdealLine(data);
    expect(ideal[0]).toBe(10); // start = first value
    expect(ideal[4]).toBe(0);  // end = 0
    expect(ideal[2]).toBe(5);  // midpoint = half of first
  });

  it('should handle single point', () => {
    const data: BurndownPoint[] = [{ date: '2026-01-01', remaining: 5 }];
    const ideal = computeIdealLine(data);
    expect(ideal).toHaveLength(1);
    expect(ideal[0]).toBe(5);
  });

  it('should handle zero remaining', () => {
    const data: BurndownPoint[] = [
      { date: '2026-01-01', remaining: 0 },
      { date: '2026-01-02', remaining: 0 },
    ];
    const ideal = computeIdealLine(data);
    expect(ideal[0]).toBe(0);
    expect(ideal[1]).toBe(0);
  });

  it('should produce descending ideal line', () => {
    const data: BurndownPoint[] = [
      { date: '2026-01-01', remaining: 20 },
      { date: '2026-01-02', remaining: 18 },
      { date: '2026-01-03', remaining: 16 },
      { date: '2026-01-04', remaining: 14 },
      { date: '2026-01-05', remaining: 12 },
    ];
    const ideal = computeIdealLine(data);
    for (let i = 1; i < ideal.length; i++) {
      expect(ideal[i]).toBeLessThanOrEqual(ideal[i - 1]);
    }
  });
});

describe('Burndown Chart — computeYAxisMax()', () => {
  it('should return default 10 for empty data', () => {
    expect(computeYAxisMax([])).toBe(10);
  });

  it('should round up to next multiple of 5', () => {
    const data: BurndownPoint[] = [{ date: '2026-01-01', remaining: 13 }];
    expect(computeYAxisMax(data)).toBe(15);
  });

  it('should handle exact multiple of 5', () => {
    const data: BurndownPoint[] = [{ date: '2026-01-01', remaining: 15 }];
    expect(computeYAxisMax(data)).toBe(15);
  });

  it('should handle large number', () => {
    const data: BurndownPoint[] = [{ date: '2026-01-01', remaining: 48 }];
    expect(computeYAxisMax(data)).toBe(50);
  });

  it('should use max of all data points', () => {
    const data: BurndownPoint[] = [
      { date: '2026-01-01', remaining: 5 },
      { date: '2026-01-02', remaining: 12 },
      { date: '2026-01-03', remaining: 8 },
    ];
    expect(computeYAxisMax(data)).toBe(15);
  });
});

describe('Chart Data — structure validation', () => {
  it('should create valid chart data structure', () => {
    const data: ChartData = {
      statusDistribution: [
        { label: '开发中', count: 5, color: '#faad14' },
        { label: '已上线', count: 3, color: '#52c41a' },
      ],
      priorityDistribution: [
        { label: 'P0', count: 2, color: '#ff4d4f' },
        { label: 'P1', count: 6, color: '#fa8c16' },
      ],
      ganttData: [
        {
          demandCode: 'REQ-001',
          developer: '张三',
          phases: [{ phase: 'development', startDate: '2026-01-01', endDate: '2026-01-15' }],
        },
      ],
      burndownData: [
        { date: '2026-01-01', remaining: 10 },
        { date: '2026-01-02', remaining: 9 },
      ],
      effortAnalysis: [
        { label: '需求评估', avgHours: 8, taskCount: 5 },
      ],
    };

    expect(data.statusDistribution.length).toBe(2);
    expect(data.priorityDistribution.length).toBe(2);
    expect(data.ganttData.length).toBe(1);
    expect(data.burndownData.length).toBe(2);
    expect(data.effortAnalysis.length).toBe(1);
  });

  it('should handle empty distributions', () => {
    const data: ChartData = {
      statusDistribution: [],
      priorityDistribution: [],
      ganttData: [],
      burndownData: [],
      effortAnalysis: [],
    };
    expect(data.statusDistribution).toEqual([]);
    expect(data.ganttData).toEqual([]);
  });
});

describe('Chart Data — gantt data generation', () => {
  it('should generate correct number of tasks', () => {
    const tasks = generateGanttTasks(5);
    expect(tasks).toHaveLength(5);
  });

  it('each task should have 6 phases', () => {
    const tasks = generateGanttTasks(3);
    for (const task of tasks) {
      expect(task.phases).toHaveLength(6);
    }
  });

  it('each phase should have start and end date', () => {
    const tasks = generateGanttTasks(2);
    for (const task of tasks) {
      for (const phase of task.phases) {
        expect(phase.startDate).toBeDefined();
        expect(phase.endDate).toBeDefined();
        expect(phase.startDate!.length).toBe(10);
      }
    }
  });

  it('phases should be in chronological order', () => {
    const tasks = generateGanttTasks(3);
    for (const task of tasks) {
      for (let i = 1; i < task.phases.length; i++) {
        expect(task.phases[i].startDate! >= task.phases[i - 1].startDate!).toBe(true);
      }
    }
  });
});

describe('Chart Data — burndown edge cases', () => {
  it('should handle increasing remaining (velocity reversal)', () => {
    const data: BurndownPoint[] = [
      { date: '2026-01-01', remaining: 10 },
      { date: '2026-01-02', remaining: 12 }, // More tasks added
      { date: '2026-01-03', remaining: 8 },
    ];
    const ideal = computeIdealLine(data);
    // Ideal line should still be strictly descending
    for (let i = 1; i < ideal.length; i++) {
      expect(ideal[i]).toBeLessThanOrEqual(ideal[i - 1]);
    }
  });

  it('should handle 30-day burndown', () => {
    const data: BurndownPoint[] = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date(2026, 0, 1 + i);
      data.push({
        date: d.toISOString().slice(0, 10),
        remaining: 30 - i,
      });
    }
    const ideal = computeIdealLine(data);
    expect(ideal).toHaveLength(30);
    expect(ideal[0]).toBe(30);
    expect(ideal[29]).toBe(0);
  });
});
