import type {
  DemandType,
  Priority,
  TaskStatus,
  DependencyType,
  OperationType,
} from './common';

// ============================================================
// Task
// ============================================================

export interface Task {
  id: string;
  projectId: string;
  system: string;
  module: string;
  demandType: DemandType;
  demandCode: string;
  priority: Priority;
  proposer: string;
  description: string;
  plannedStartDate: string;

  // Phase dates & conclusions
  phases: TaskPhases;

  // People
  businessContact?: string;
  businessConsultant?: string;
  developer: string;

  // Status & effort
  status: TaskStatus;
  actualHours: number;
  estimatedHours?: number;
  actualHoursManuallySet: boolean;

  // Metadata
  notes?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskPhases {
  reqEval: Phase;
  solutionWrite: Phase;
  solutionReview: Phase & { conclusion?: string };
  development: Phase;
  testing: Phase & { conclusion?: string };
  deployment: Phase;
}

export interface Phase {
  plannedDate?: string;
  actualDate?: string;
  conclusion?: string;
  attachments: Attachment[];
}

export interface Attachment {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  filePath: string;
  uploadedAt: string;
}

// ============================================================
// Task Dependency
// ============================================================

export interface TaskDependency {
  id: string;
  predecessorId: string;
  successorId: string;
  dependencyType: DependencyType;
  createdAt: string;
}

// ============================================================
// Task Comment
// ============================================================

export interface TaskComment {
  id: string;
  taskId: string;
  content: string;
  attachments: Attachment[];
  author: string;
  createdAt: string;
  replyToId?: string; // For nested replies
}

// ============================================================
// Operation History
// ============================================================

export interface OperationHistory {
  id: string;
  taskId: string;
  operationType: OperationType;
  changes?: Record<string, { old: unknown; new: unknown }>;
  operator: string;
  operatedAt: string;
  notes?: string;
}

// ============================================================
// Personal Task
// ============================================================

export interface PersonalTask {
  id: string;
  title: string;
  description?: string;
  listName?: string; // 清单名称
  priority?: Priority;
  dueDate?: string;
  reminderTime?: string;
  tags: string[];
  repeatRule: 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';
  isCompleted: boolean;
  checklist: ChecklistItem[];
  relatedProjectTaskId?: string;
  createdBy: string;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  isCompleted: boolean;
  order: number;
}
