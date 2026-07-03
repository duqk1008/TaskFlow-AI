import { create } from 'zustand';
import type { Task, TaskComment, OperationHistory } from '@shared/types/task';
import type { TaskStatus, Priority, DemandType } from '@shared/types/common';

interface TaskFilters {
  searchQuery: string;
  systems: string[];
  modules: string[];
  demandTypes: DemandType[];
  priorities: Priority[];
  statuses: TaskStatus[];
  developers: string[];
  dateRange?: [string, string]; // [start, end]
}

interface TaskState {
  tasks: Task[];
  selectedTask: Task | null;
  comments: TaskComment[];
  history: OperationHistory[];
  filters: TaskFilters;
  isLoading: boolean;

  // Actions
  setTasks: (tasks: Task[]) => void;
  addTask: (task: Task) => void;
  updateTask: (id: string, updates: Partial<Task>) => void;
  removeTask: (id: string) => void;
  setSelectedTask: (task: Task | null) => void;
  setComments: (comments: TaskComment[]) => void;
  setHistory: (history: OperationHistory[]) => void;
  setFilters: (filters: Partial<TaskFilters>) => void;
  resetFilters: () => void;
  setLoading: (loading: boolean) => void;
}

const defaultFilters: TaskFilters = {
  searchQuery: '',
  systems: [],
  modules: [],
  demandTypes: [],
  priorities: [],
  statuses: [],
  developers: [],
};

export const useTaskStore = create<TaskState>((set) => ({
  tasks: [],
  selectedTask: null,
  comments: [],
  history: [],
  filters: { ...defaultFilters },
  isLoading: false,

  setTasks: (tasks) => set({ tasks }),
  addTask: (task) => set((state) => ({ tasks: [...state.tasks, task] })),
  updateTask: (id, updates) =>
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
    })),
  removeTask: (id) =>
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== id),
    })),
  setSelectedTask: (task) => set({ selectedTask: task }),
  setComments: (comments) => set({ comments }),
  setHistory: (history) => set({ history }),
  setFilters: (filters) =>
    set((state) => ({ filters: { ...state.filters, ...filters } })),
  resetFilters: () => set({ filters: { ...defaultFilters } }),
  setLoading: (loading) => set({ isLoading: loading }),
}));
