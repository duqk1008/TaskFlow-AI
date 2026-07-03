/**
 * TaskFlow — Personal Task Utility Functions
 *
 * Pure filtering, pagination, and stats functions shared
 * between the PersonalPage component and its tests.
 */

export type PersonalTask = {
  id: string;
  title: string;
  listName?: string;
  priority?: string;
  isCompleted?: number;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  createdBy?: string;
  tags?: string;
};

export const PRIORITY_ORDER: Record<string, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

export function filterTasks(
  tasks: PersonalTask[],
  filters: {
    search?: string;
    priority?: string;
    isCompleted?: 'all' | 'active' | 'completed';
    listName?: string;
  },
): PersonalTask[] {
  let result = [...tasks];

  if (filters.listName) {
    result = result.filter((t) => (t.listName || '收集箱') === filters.listName);
  }

  if (filters.priority) {
    result = result.filter((t) => t.priority === filters.priority);
  }

  if (filters.isCompleted && filters.isCompleted !== 'all') {
    const completed = filters.isCompleted === 'completed';
    result = result.filter((t) => !!(t.isCompleted) === completed);
  }

  if (filters.search) {
    const q = filters.search.toLowerCase();
    result = result.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.tags || '').toLowerCase().includes(q),
    );
  }

  return result;
}

export function filterByViewMode(
  tasks: PersonalTask[],
  viewMode: 'today' | 'week' | 'month' | 'timeline' | 'all',
): PersonalTask[] {
  const today = new Date().toISOString().slice(0, 10);

  if (viewMode === 'today') {
    return tasks.filter(
      (t) =>
        !t.isCompleted &&
        (!t.dueDate || t.dueDate.slice(0, 10) <= today),
    );
  }

  if (viewMode === 'week') {
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const weekEnd = nextWeek.toISOString().slice(0, 10);
    return tasks.filter(
      (t) =>
        !t.isCompleted &&
        t.dueDate &&
        t.dueDate.slice(0, 10) >= today &&
        t.dueDate.slice(0, 10) <= weekEnd,
    );
  }

  if (viewMode === 'month') {
    const nextMonth = new Date();
    nextMonth.setDate(nextMonth.getDate() + 30);
    const monthEnd = nextMonth.toISOString().slice(0, 10);
    return tasks.filter(
      (t) =>
        !t.isCompleted &&
        t.dueDate &&
        t.dueDate.slice(0, 10) >= today &&
        t.dueDate.slice(0, 10) <= monthEnd,
    );
  }

  if (viewMode === 'timeline') {
    return [...tasks]
      .filter((t) => !t.isCompleted)
      .sort((a, b) => {
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }

  return tasks; // 'all' — no filter
}

export function computePagination(
  total: number,
  page: number,
  pageSize: number,
): { start: number; end: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const start = (safePage - 1) * pageSize;
  const end = Math.min(start + pageSize, total);
  return { start, end, totalPages };
}

export function calculateListStats(
  tasks: PersonalTask[],
): Array<{ listName: string; total: number; completed: number; rate: number }> {
  const listMap = new Map<string, { total: number; completed: number }>();
  for (const t of tasks) {
    const name = t.listName || '收集箱';
    const entry = listMap.get(name) || { total: 0, completed: 0 };
    entry.total++;
    if (t.isCompleted) entry.completed++;
    listMap.set(name, entry);
  }
  return Array.from(listMap.entries())
    .map(([listName, stats]) => ({
      listName,
      ...stats,
      rate: stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

export function getPriorityColor(priority?: string): string {
  const COLORS: Record<string, string> = { P0: '#ff4d4f', P1: '#fa8c16', P2: '#1677ff', P3: '#d9d9d9' };
  return COLORS[priority || ''] || '#d9d9d9';
}
