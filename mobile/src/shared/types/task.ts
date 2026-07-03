import type { DemandType, Priority, TaskStatus } from './common';

export interface Phase {
  id: string;
  taskId: string;
  phase: string;
  plannedDate?: string;
  actualDate?: string;
  conclusion?: string;
}

export interface Task {
  id: string;
  projectId: string;
  projectName?: string;
  system: string;
  module: string;
  demandType: DemandType;
  demandCode: string;
  priority: Priority;
  proposer: string;
  description: string;
  plannedStartDate: string;
  plannedEndDate?: string;
  rdmLink?: string;
  businessContact?: string;
  businessConsultant?: string;
  developer: string;
  status: TaskStatus;
  actualHours: number;
  estimatedHours?: number;
  notes?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  phases: Phase[];
}

export interface PersonalTask {
  id: string;
  title: string;
  description?: string;
  listName?: string;
  priority?: Priority;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  notes?: string;
  tags: string[];
  repeatRule: 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';
  isCompleted: boolean;
  createdBy: string;
  createdAt: string;
}

export interface NotificationRow {
  id: string;
  type: string;
  title: string;
  content: string;
  taskId: string | null;
  demandCode: string | null;
  userId: string;
  isRead: number;
  createdAt: string;
}
