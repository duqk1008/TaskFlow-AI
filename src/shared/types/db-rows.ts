/**
 * TaskFlow — Database Row Interfaces
 * Defines the shape of rows returned by sql.js after normalizeRow() conversion.
 * All fields use camelCase (normalizeRow converts snake_case → camelCase).
 */

export interface DbTaskRow {
  id: string;
  demandCode: string;
  description: string;
  system: string;
  module: string;
  demandType: string;
  priority: string;
  status: string;
  proposer: string;
  developer: string;
  businessContact: string;
  businessConsultant: string;
  devLead: string;
  plannedStartDate: string;
  plannedEndDate: string;
  projectId: string;
  rdmLink: string;
  estimatedHours: number;
  actualHours: number;
  tags: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbTaskPhaseRow {
  id: string;
  taskId: string;
  phase: string;
  plannedDate: string;
  actualDate: string;
  plannedHours: number;
  actualHours: number;
  conclusion: string;
}

export interface DbPageRow {
  id: string;
  title: string;
  icon: string;
  parentId: string;
  isFavorite: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DbBlockRow {
  id: string;
  pageId: string;
  type: string;
  content: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DbMeetingRow {
  id: string;
  projectId: string;
  title: string;
  meetingDate: string;
  meetingTime: string;
  meetingLocation: string;
  host: string;
  attendees: string;
  absentees: string;
  distribution: string;
  agenda: string;
  content: string;
  resolutions: string;
  actionItems: string;
  recorder: string;
  reviewer: string;
  approver: string;
  aiSummary: string;
  aiTranscript: string;
  recordingPath: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbPersonalTaskRow {
  id: string;
  title: string;
  description: string;
  listName: string;
  priority: string;
  status: string;
  isCompleted: number;
  dueDate: string;
  reminderTime: string;
  tags: string;
  repeatRule: string;
  relatedProjectTaskId: string;
  createdBy: string;
  startTime: string;
  endTime: string;
  notes: string;
  createdAt: string;
}

export interface DbNotificationRow {
  id: string;
  userId: string;
  type: string;
  title: string;
  content: string;
  relatedTaskId: string;
  isRead: number;
  createdAt: string;
}

export interface DbAiConfigRow {
  id: string;
  provider: string;
  modelName: string;
  apiKey: string;
  baseUrl: string;
  isPreferred: number;
  createdAt: string;
  updatedAt: string;
}

export interface DbOperationHistoryRow {
  id: string;
  taskId: string;
  operator: string;
  action: string;
  details: string;
  operatedAt: string;
}
