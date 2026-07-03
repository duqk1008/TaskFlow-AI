import { create } from 'zustand';
import type { PersonalTask } from '@shared/types/task';

interface PersonalState {
  tasks: PersonalTask[];
  lists: string[]; // Custom list names
  selectedList: string | null; // null = all
  viewMode: 'today' | 'week' | 'all';
  isLoading: boolean;

  // Actions
  setTasks: (tasks: PersonalTask[]) => void;
  addTask: (task: PersonalTask) => void;
  updateTask: (id: string, updates: Partial<PersonalTask>) => void;
  removeTask: (id: string) => void;
  toggleTaskComplete: (id: string) => void;
  setLists: (lists: string[]) => void;
  addList: (name: string) => void;
  removeList: (name: string) => void;
  setSelectedList: (list: string | null) => void;
  setViewMode: (mode: 'today' | 'week' | 'all') => void;
  setLoading: (loading: boolean) => void;
}

export const usePersonalStore = create<PersonalState>((set) => ({
  tasks: [],
  lists: ['工作', '学习', '生活'],
  selectedList: null,
  viewMode: 'today',
  isLoading: false,

  setTasks: (tasks) => set({ tasks }),
  addTask: (task) => set((state) => ({ tasks: [...state.tasks, task] })),
  updateTask: (id, updates) =>
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
    })),
  removeTask: (id) =>
    set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) })),
  toggleTaskComplete: (id) =>
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === id ? { ...t, isCompleted: !t.isCompleted } : t,
      ),
    })),
  setLists: (lists) => set({ lists }),
  addList: (name) => set((state) => ({ lists: [...state.lists, name] })),
  removeList: (name) =>
    set((state) => ({ lists: state.lists.filter((l) => l !== name) })),
  setSelectedList: (list) => set({ selectedList: list }),
  setViewMode: (mode) => set({ viewMode: mode }),
  setLoading: (loading) => set({ isLoading: loading }),
}));
