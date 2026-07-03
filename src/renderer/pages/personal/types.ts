/**
 * TaskFlow — Personal Task Types
 */

export interface PersonalTask {
  id: string;
  title: string;
  description: string | null;
  listName: string | null;
  priority: string | null;
  dueDate: string | null;
  startTime: string | null;
  endTime: string | null;
  notes: string | null;
  reminderTime: string | null;
  tags: string[];
  repeatRule: string;
  isCompleted: boolean;
  relatedProjectTaskId: string | null;
  createdBy: string;
  createdAt: string;
  checklist?: ChecklistItem[];
}

export interface ChecklistItem {
  id: string;
  personalTaskId: string;
  text: string;
  isCompleted: boolean;
  order: number;
}

export interface PersonalTaskStats {
  todayCompleted: number; todayTotal: number;
  weekCompleted: number; weekTotal: number;
  monthCompleted: number; monthTotal: number;
  completionRate: number;
  listBreakdown: Array<{ listName: string; total: number; completed: number }>;
  periodData: Array<{ period: string; completed: number; total: number }>;
}

export type ViewMode = 'day' | 'week' | 'month' | 'timeline' | 'all';
