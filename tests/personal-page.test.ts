/**
 * TaskFlow — Personal Page Utility Tests
 *
 * Tests utility functions used in PersonalPage.tsx:
 *   - Filter logic (by list, priority, status, search, view mode)
 *   - Priority color mapping
 *   - Completion statistics calculation
 *   - View mode date filtering
 *   - Pagination logic
 *
 * All functions imported from @shared/utils/personal-utils
 * to eliminate code duplication between source and tests.
 */

import { describe, it, expect } from 'vitest';
import {
  PersonalTask,
  filterTasks,
  filterByViewMode,
  computePagination,
  calculateListStats,
  getPriorityColor,
} from '@shared/utils/personal-utils';
import { PRIORITY_COLORS } from '@shared/types/common';

function generateMockTasks(count: number): PersonalTask[] {
  const lists = ['工作', '学习', '生活', '收集箱'];
  const priorities = ['P0', 'P1', 'P2', 'P3'];
  const tasks: PersonalTask[] = [];
  for (let i = 0; i < count; i++) {
    const daysOffset = Math.floor(Math.random() * 60) - 10; // -10 to +50 days
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    tasks.push({
      id: `task-${i}`,
      title: `任务 ${i}`,
      listName: lists[i % lists.length],
      priority: priorities[i % priorities.length],
      isCompleted: i % 3 === 0 ? 1 : 0,
      dueDate: d.toISOString().slice(0, 10),
      createdBy: 'admin',
    });
  }
  return tasks;
}

describe('PersonalPage — filterTasks()', () => {
  const sampleTasks: PersonalTask[] = [
    { id: '1', title: '写周报', listName: '工作', priority: 'P1', isCompleted: 0 },
    { id: '2', title: '学习React', listName: '学习', priority: 'P2', isCompleted: 1 },
    { id: '3', title: '买菜', listName: '生活', priority: 'P3', isCompleted: 0 },
    { id: '4', title: '审批流程', listName: '工作', priority: 'P0', isCompleted: 0 },
    { id: '5', title: '读书', listName: '学习', priority: 'P1', isCompleted: 0 },
  ];

  it('should return all tasks when no filters applied', () => {
    expect(filterTasks(sampleTasks, {})).toHaveLength(5);
  });

  it('should filter by list name', () => {
    const result = filterTasks(sampleTasks, { listName: '工作' });
    expect(result).toHaveLength(2);
    expect(result.every((t) => (t.listName || '收集箱') === '工作')).toBe(true);
  });

  it('should filter by priority', () => {
    const result = filterTasks(sampleTasks, { priority: 'P1' });
    expect(result).toHaveLength(2);
    expect(result.every((t) => t.priority === 'P1')).toBe(true);
  });

  it('should filter by completion status', () => {
    const active = filterTasks(sampleTasks, { isCompleted: 'active' });
    expect(active.every((t) => !t.isCompleted)).toBe(true);

    const completed = filterTasks(sampleTasks, { isCompleted: 'completed' });
    expect(completed.every((t) => t.isCompleted)).toBe(true);
  });

  it('should filter by search term (title)', () => {
    const result = filterTasks(sampleTasks, { search: '周报' });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('1');
  });

  it('should combine multiple filters', () => {
    const result = filterTasks(sampleTasks, {
      listName: '工作',
      isCompleted: 'active',
    });
    expect(result).toHaveLength(2);
  });

  it('should return empty array when no tasks match', () => {
    const result = filterTasks(sampleTasks, { search: '不存在的任务' });
    expect(result).toHaveLength(0);
  });
});

describe('PersonalPage — filterByViewMode()', () => {
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const lastWeek = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const sampleTasks: PersonalTask[] = [
    { id: '1', title: '今日到期', isCompleted: 0, dueDate: today },
    { id: '2', title: '已完成', isCompleted: 1, dueDate: today },
    { id: '3', title: '明日到期', isCompleted: 0, dueDate: tomorrow },
    { id: '4', title: '上周到期', isCompleted: 0, dueDate: lastWeek },
    { id: '5', title: '下周到期', isCompleted: 0, dueDate: nextWeek },
    { id: '6', title: '无截止日期', isCompleted: 0 },
  ];

  it('today view should include today and overdue tasks', () => {
    const result = filterByViewMode(sampleTasks, 'today');
    // today tasks (1), overdue (4), no due date (6)
    // Excludes completed (2)
    expect(result.find((t) => t.id === '1')).toBeDefined(); // today
    expect(result.find((t) => t.id === '4')).toBeDefined(); // overdue
    expect(result.find((t) => t.id === '2')).toBeUndefined(); // completed
  });

  it('week view should include tasks due within next 7 days', () => {
    const result = filterByViewMode(sampleTasks, 'week');
    // today + tomorrow + nextWeek (if within 7 days)
    expect(result.find((t) => t.id === '1')).toBeDefined();
    expect(result.find((t) => t.id === '3')).toBeDefined();
    // Completed tasks should be excluded
    expect(result.find((t) => t.id === '2')).toBeUndefined();
  });

  it('all view should include all tasks regardless of completion', () => {
    const result = filterByViewMode(sampleTasks, 'all');
    expect(result).toHaveLength(6);
  });

  it('timeline view should sort by due date ascending', () => {
    const result = filterByViewMode(sampleTasks, 'timeline');
    // Check that non-completed tasks are sorted by due date
    for (let i = 1; i < result.length; i++) {
      const prev = result[i - 1].dueDate || '';
      const curr = result[i].dueDate || '';
      if (prev && curr) {
        expect(prev.localeCompare(curr)).toBeLessThanOrEqual(0);
      }
    }
  });

  it('timeline view should exclude completed tasks', () => {
    const result = filterByViewMode(sampleTasks, 'timeline');
    expect(result.find((t) => t.id === '2')).toBeUndefined();
  });
});

describe('PersonalPage — computePagination()', () => {
  it('should return correct page range for first page', () => {
    const result = computePagination(50, 1, 10);
    expect(result.start).toBe(0);
    expect(result.end).toBe(10);
    expect(result.totalPages).toBe(5);
  });

  it('should return correct page range for last page', () => {
    const result = computePagination(50, 5, 10);
    expect(result.start).toBe(40);
    expect(result.end).toBe(50);
  });

  it('should handle empty data', () => {
    const result = computePagination(0, 1, 10);
    expect(result.start).toBe(0);
    expect(result.end).toBe(0);
    expect(result.totalPages).toBe(1);
  });

  it('should clamp page to valid range', () => {
    const result = computePagination(50, 100, 10);
    expect(result.totalPages).toBe(5);
    expect(result.start).toBeLessThan(50);
  });

  it('should handle partial last page', () => {
    const result = computePagination(23, 3, 10);
    expect(result.start).toBe(20);
    expect(result.end).toBe(23);
    expect(result.totalPages).toBe(3);
  });
});

describe('PersonalPage — calculateListStats()', () => {
  const sampleTasks: PersonalTask[] = [
    { id: '1', title: '任务1', listName: '工作', isCompleted: 1 },
    { id: '2', title: '任务2', listName: '工作', isCompleted: 0 },
    { id: '3', title: '任务3', listName: '学习', isCompleted: 1 },
    { id: '4', title: '任务4', listName: '学习', isCompleted: 1 },
    { id: '5', title: '任务5', listName: '生活', isCompleted: 0 },
    { id: '6', title: '任务6', isCompleted: 0 }, // 收集箱
  ];

  it('should calculate per-list statistics', () => {
    const result = calculateListStats(sampleTasks);
    const work = result.find((r) => r.listName === '工作');
    expect(work).toBeDefined();
    expect(work!.total).toBe(2);
    expect(work!.completed).toBe(1);
    expect(work!.rate).toBe(50);

    const study = result.find((r) => r.listName === '学习');
    expect(study).toBeDefined();
    expect(study!.total).toBe(2);
    expect(study!.completed).toBe(2);
    expect(study!.rate).toBe(100);
  });

  it('should default to 收集箱 for tasks without listName', () => {
    const result = calculateListStats(sampleTasks);
    const inbox = result.find((r) => r.listName === '收集箱');
    expect(inbox).toBeDefined();
    expect(inbox!.total).toBe(1);
  });

  it('should sort by total descending', () => {
    const result = calculateListStats(sampleTasks);
    for (let i = 1; i < result.length; i++) {
      expect(result[i - 1].total).toBeGreaterThanOrEqual(result[i].total);
    }
  });
});

describe('PersonalPage — getPriorityColor()', () => {
  it('should return red for P0', () => {
    expect(getPriorityColor('P0')).toBe('#ff4d4f');
  });

  it('should return orange for P1', () => {
    expect(getPriorityColor('P1')).toBe('#fa8c16');
  });

  it('should return blue for P2', () => {
    expect(getPriorityColor('P2')).toBe('#1677ff');
  });

  it('should return grey for P3', () => {
    expect(getPriorityColor('P3')).toBe('#d9d9d9');
  });

  it('should return default grey for unknown priority', () => {
    expect(getPriorityColor(undefined)).toBe('#d9d9d9');
    expect(getPriorityColor('P5')).toBe('#d9d9d9');
  });
});

describe('PersonalPage — PRIORITY_COLORS coverage', () => {
  const ALL_PRIORITIES = ['P0', 'P1', 'P2', 'P3'];

  it('should have color for each priority', () => {
    for (const p of ALL_PRIORITIES) {
      expect(PRIORITY_COLORS[p]).toBeDefined();
      expect(PRIORITY_COLORS[p]).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('should have exactly 4 priority colors', () => {
    expect(Object.keys(PRIORITY_COLORS)).toHaveLength(4);
  });
});

describe('PersonalPage — large dataset filtering performance', () => {
  it('should filter 1000 tasks quickly', () => {
    const tasks = generateMockTasks(1000);
    const start = performance.now();
    const result = filterTasks(tasks, { listName: '工作', isCompleted: 'active' });
    const duration = performance.now() - start;
    expect(duration).toBeLessThan(50); // should be fast
    expect(result.length).toBeGreaterThan(0);
  });

  it('should paginate 1000 tasks correctly', () => {
    const result = computePagination(1000, 10, 50);
    expect(result.start).toBe(450);
    expect(result.end).toBe(500);
    expect(result.totalPages).toBe(20);
  });

  it('should calculate stats for 1000 tasks', () => {
    const tasks = generateMockTasks(1000);
    const start = performance.now();
    const stats = calculateListStats(tasks);
    const duration = performance.now() - start;
    expect(duration).toBeLessThan(50);
    expect(stats.length).toBeGreaterThanOrEqual(1);
    expect(stats.reduce((sum, s) => sum + s.total, 0)).toBe(1000);
  });
});
