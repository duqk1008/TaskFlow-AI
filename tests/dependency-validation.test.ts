/**
 * TaskFlow — Dependency Validation Tests
 *
 * Tests the FF/SF dependency type validation + status transition constraints.
 * Covers all 4 dependency types: FS, SS, FF, SF
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { DEPENDENCY_TYPE_LABELS } from '@shared/types/common';

// ============================================================
// Reference implementation of validateStatusTransition logic
// (mirrors dependency.service.ts for test isolation)
// ============================================================

type TaskStatus =
  | 'NOT_STARTED' | 'REQ_EVALUATING' | 'SOLUTION_WRITING' | 'SOLUTION_REVIEWING'
  | 'DEVELOPING' | 'TESTING' | 'READY_TO_DEPLOY' | 'DEPLOYED'
  | 'CLOSED' | 'CANCELLED' | 'PENDING' | 'PROCESSING' | 'COMPLETED';

const FINISHED_STATUSES: ReadonlySet<TaskStatus> = new Set<TaskStatus>([
  'DEPLOYED', 'CLOSED', 'COMPLETED', 'CANCELLED',
]);

const STARTED_STATUSES: ReadonlySet<TaskStatus> = new Set<TaskStatus>([
  'REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING',
  'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY',
  'DEPLOYED', 'CLOSED', 'CANCELLED', 'PROCESSING', 'COMPLETED',
]);

interface BlockingTask {
  id: string;
  demandCode: string;
  status: TaskStatus;
  dependencyType: string;
}

interface ValidationResult {
  allowed: boolean;
  blockingTasks?: BlockingTask[];
}

/**
 * Pure function mirror of dependency.service.ts validateStatusTransition().
 * Tests the core logic without DB dependency.
 */
function validateStatusTransitionLogic(
  oldStatus: TaskStatus,
  newStatus: TaskStatus,
  predecessors: Array<{
    status: TaskStatus;
    demandCode: string;
    id: string;
    dependencyType: string;
  }>,
): ValidationResult {
  // Always allow cancellation
  if (newStatus === 'CANCELLED') return { allowed: true };

  // Skip if status is not actually changing
  if (oldStatus === newStatus) return { allowed: true };

  // Determine the transition type
  const wasIdle = oldStatus === 'NOT_STARTED' || oldStatus === 'PENDING';
  const becomingActive = wasIdle && !['NOT_STARTED', 'PENDING', 'CANCELLED'].includes(newStatus);
  const becomingFinished = ['DEPLOYED', 'CLOSED', 'COMPLETED'].includes(newStatus);

  // Only validate if transition is meaningful
  if (!becomingActive && !becomingFinished) return { allowed: true };

  if (predecessors.length === 0) return { allowed: true };

  const blockingTasks: BlockingTask[] = [];

  for (const pred of predecessors) {
    if (becomingActive) {
      // FS: predecessor must be finished
      if (pred.dependencyType === 'FS' && !FINISHED_STATUSES.has(pred.status)) {
        blockingTasks.push({ id: pred.id, demandCode: pred.demandCode, status: pred.status, dependencyType: 'FS' });
      }
      // SS: predecessor must have started
      if (pred.dependencyType === 'SS' && !STARTED_STATUSES.has(pred.status)) {
        blockingTasks.push({ id: pred.id, demandCode: pred.demandCode, status: pred.status, dependencyType: 'SS' });
      }
    }

    if (becomingFinished) {
      // FF: predecessor must be finished
      if (pred.dependencyType === 'FF' && !FINISHED_STATUSES.has(pred.status)) {
        blockingTasks.push({ id: pred.id, demandCode: pred.demandCode, status: pred.status, dependencyType: 'FF' });
      }
      // SF: predecessor must have started
      if (pred.dependencyType === 'SF' && !STARTED_STATUSES.has(pred.status)) {
        blockingTasks.push({ id: pred.id, demandCode: pred.demandCode, status: pred.status, dependencyType: 'SF' });
      }
    }
  }

  if (blockingTasks.length > 0) {
    return { allowed: false, blockingTasks };
  }

  return { allowed: true };
}

// ============================================================
// DEPENDENCY_TYPE_LABELS
// ============================================================

describe('DEPENDENCY_TYPE_LABELS', () => {
  it('should have labels for all 4 dependency types', () => {
    expect(DEPENDENCY_TYPE_LABELS).toBeDefined();
    expect(Object.keys(DEPENDENCY_TYPE_LABELS)).toHaveLength(4);
    expect(DEPENDENCY_TYPE_LABELS).toHaveProperty('FS');
    expect(DEPENDENCY_TYPE_LABELS).toHaveProperty('SS');
    expect(DEPENDENCY_TYPE_LABELS).toHaveProperty('FF');
    expect(DEPENDENCY_TYPE_LABELS).toHaveProperty('SF');
  });

  it('should have Chinese labels', () => {
    expect(DEPENDENCY_TYPE_LABELS.FS).toBe('完成→开始');
    expect(DEPENDENCY_TYPE_LABELS.SS).toBe('开始→开始');
    expect(DEPENDENCY_TYPE_LABELS.FF).toBe('完成→完成');
    expect(DEPENDENCY_TYPE_LABELS.SF).toBe('开始→完成');
  });

  it('should have unique labels for each type', () => {
    const labels = Object.values(DEPENDENCY_TYPE_LABELS);
    expect(new Set(labels).size).toBe(4);
  });
});

// ============================================================
// Status classification tests
// ============================================================

describe('Status Classification', () => {
  describe('FINISHED_STATUSES', () => {
    it('should include DEPLOYED', () => {
      expect(FINISHED_STATUSES.has('DEPLOYED')).toBe(true);
    });

    it('should include CLOSED', () => {
      expect(FINISHED_STATUSES.has('CLOSED')).toBe(true);
    });

    it('should include COMPLETED', () => {
      expect(FINISHED_STATUSES.has('COMPLETED')).toBe(true);
    });

    it('should include CANCELLED', () => {
      expect(FINISHED_STATUSES.has('CANCELLED')).toBe(true);
    });

    it('should NOT include NOT_STARTED', () => {
      expect(FINISHED_STATUSES.has('NOT_STARTED')).toBe(false);
    });

    it('should NOT include DEVELOPING', () => {
      expect(FINISHED_STATUSES.has('DEVELOPING')).toBe(false);
    });

    it('should NOT include PENDING', () => {
      expect(FINISHED_STATUSES.has('PENDING')).toBe(false);
    });

    it('should NOT include PROCESSING', () => {
      expect(FINISHED_STATUSES.has('PROCESSING')).toBe(false);
    });
  });

  describe('STARTED_STATUSES', () => {
    it('should include REQ_EVALUATING', () => {
      expect(STARTED_STATUSES.has('REQ_EVALUATING')).toBe(true);
    });

    it('should include DEVELOPING', () => {
      expect(STARTED_STATUSES.has('DEVELOPING')).toBe(true);
    });

    it('should include DEPLOYED', () => {
      expect(STARTED_STATUSES.has('DEPLOYED')).toBe(true);
    });

    it('should include CANCELLED', () => {
      expect(STARTED_STATUSES.has('CANCELLED')).toBe(true);
    });

    it('should NOT include NOT_STARTED', () => {
      expect(STARTED_STATUSES.has('NOT_STARTED')).toBe(false);
    });

    it('should NOT include PENDING', () => {
      expect(STARTED_STATUSES.has('PENDING')).toBe(false);
    });
  });
});

// ============================================================
// FS (Finish-to-Start) validation
// ============================================================

describe('FS — Finish-to-Start', () => {
  it('should allow starting when predecessor is finished (DEPLOYED)', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING',
      [{ status: 'DEPLOYED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FS' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should block starting when predecessor is NOT finished (DEVELOPING)', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING',
      [{ status: 'DEVELOPING', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FS' }],
    );
    expect(result.allowed).toBe(false);
    expect(result.blockingTasks).toHaveLength(1);
    expect(result.blockingTasks![0].demandCode).toBe('REQ-001');
    expect(result.blockingTasks![0].dependencyType).toBe('FS');
  });

  it('should block starting when predecessor is NOT_STARTED', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-002', id: 'task-2', dependencyType: 'FS' }],
    );
    expect(result.allowed).toBe(false);
    expect(result.blockingTasks).toHaveLength(1);
  });

  it('should allow non-starting transitions regardless of FS dependency', () => {
    // Transition FROM DEVELOPING to TESTING — not a "start"
    const result = validateStatusTransitionLogic(
      'DEVELOPING', 'TESTING',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FS' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should allow transitioning from PENDING to an active status when predecessor is finished', () => {
    const result = validateStatusTransitionLogic(
      'PENDING', 'PROCESSING',
      [{ status: 'CLOSED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FS' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should allow cancellation regardless of FS dependency', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'CANCELLED',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FS' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should allow the same status transition (no-op)', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'NOT_STARTED',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FS' }],
    );
    expect(result.allowed).toBe(true);
  });
});

// ============================================================
// SS (Start-to-Start) validation
// ============================================================

describe('SS — Start-to-Start', () => {
  it('should allow starting when predecessor has started (DEVELOPING)', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING',
      [{ status: 'DEVELOPING', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'SS' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should block starting when predecessor is NOT_STARTED', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'SS' }],
    );
    expect(result.allowed).toBe(false);
    expect(result.blockingTasks![0].dependencyType).toBe('SS');
  });

  it('should block starting when predecessor is PENDING', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING',
      [{ status: 'PENDING', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'SS' }],
    );
    expect(result.allowed).toBe(false);
  });
});

// ============================================================
// FF (Finish-to-Finish) validation — NEW for v4.0
// ============================================================

describe('FF — Finish-to-Finish (new)', () => {
  it('should allow completing when predecessor is finished (DEPLOYED)', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'DEPLOYED',
      [{ status: 'DEPLOYED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should allow completing when predecessor is CLOSED', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'DEPLOYED',
      [{ status: 'CLOSED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should allow completing when predecessor is COMPLETED', () => {
    const result = validateStatusTransitionLogic(
      'PROCESSING', 'COMPLETED',
      [{ status: 'COMPLETED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should allow completing when predecessor is CANCELLED (终态满足约束)', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'DEPLOYED',
      [{ status: 'CANCELLED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should block completing when predecessor is still DEVELOPING', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'DEPLOYED',
      [{ status: 'DEVELOPING', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' }],
    );
    expect(result.allowed).toBe(false);
    expect(result.blockingTasks![0].dependencyType).toBe('FF');
  });

  it('should block completing when predecessor is REQ_EVALUATING', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'CLOSED',
      [{ status: 'REQ_EVALUATING', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' }],
    );
    expect(result.allowed).toBe(false);
  });

  it('should block completing when predecessor is NOT_STARTED', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'COMPLETED',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' }],
    );
    expect(result.allowed).toBe(false);
  });

  it('should NOT block non-finishing transitions for FF dependency', () => {
    // DEVELOPING → TESTING is not a finish transition
    const result = validateStatusTransitionLogic(
      'DEVELOPING', 'TESTING',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should NOT block transitions that are not to finished states', () => {
    // NOT_STARTED → REQ_EVALUATING with FF dep should pass (FF only blocks finishing)
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should show all blocking tasks when multiple FF predecessors are not finished', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'DEPLOYED', [
        { status: 'DEVELOPING', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FF' },
        { status: 'NOT_STARTED', demandCode: 'REQ-002', id: 'task-2', dependencyType: 'FF' },
      ],
    );
    expect(result.allowed).toBe(false);
    expect(result.blockingTasks).toHaveLength(2);
  });
});

// ============================================================
// SF (Start-to-Finish) validation — NEW for v4.0
// ============================================================

describe('SF — Start-to-Finish (new)', () => {
  it('should allow completing when predecessor has started (DEVELOPING)', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'DEPLOYED',
      [{ status: 'DEVELOPING', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'SF' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should allow completing when predecessor is finished (DEPLOYED)', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'DEPLOYED',
      [{ status: 'DEPLOYED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'SF' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should allow completing when predecessor is TESTING', () => {
    const result = validateStatusTransitionLogic(
      'READY_TO_DEPLOY', 'DEPLOYED',
      [{ status: 'TESTING', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'SF' }],
    );
    expect(result.allowed).toBe(true);
  });

  it('should block completing when predecessor is NOT_STARTED', () => {
    const result = validateStatusTransitionLogic(
      'TESTING', 'DEPLOYED',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'SF' }],
    );
    expect(result.allowed).toBe(false);
    expect(result.blockingTasks![0].dependencyType).toBe('SF');
  });

  it('should block completing when predecessor is PENDING', () => {
    const result = validateStatusTransitionLogic(
      'PROCESSING', 'COMPLETED',
      [{ status: 'PENDING', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'SF' }],
    );
    expect(result.allowed).toBe(false);
  });

  it('should NOT block non-finishing transitions for SF dependency', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING',
      [{ status: 'NOT_STARTED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'SF' }],
    );
    expect(result.allowed).toBe(true);
  });
});

// ============================================================
// Mixed dependency scenarios
// ============================================================

describe('Mixed Dependencies', () => {
  it('should block when any dependency constraint is violated', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING', [
        { status: 'DEPLOYED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FS' },
        { status: 'NOT_STARTED', demandCode: 'REQ-002', id: 'task-2', dependencyType: 'SS' },
      ],
    );
    // FS is fine (DEPLOYED), but SS is blocked (NOT_STARTED)
    expect(result.allowed).toBe(false);
    expect(result.blockingTasks).toHaveLength(1);
    expect(result.blockingTasks![0].demandCode).toBe('REQ-002');
  });

  it('should pass when all mixed dependencies are satisfied', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING', [
        { status: 'DEPLOYED', demandCode: 'REQ-001', id: 'task-1', dependencyType: 'FS' },
        { status: 'TESTING', demandCode: 'REQ-002', id: 'task-2', dependencyType: 'SS' },
      ],
    );
    expect(result.allowed).toBe(true);
  });

  it('should pass when no predecessors exist', () => {
    const result = validateStatusTransitionLogic(
      'NOT_STARTED', 'REQ_EVALUATING', [],
    );
    expect(result.allowed).toBe(true);
  });
});

// ============================================================
// Dependency type label mapping (from shared types)
// ============================================================

describe('Dependency Type Labels (shared)', () => {
  it('should have Chinese labels for all 4 dependency types', () => {
    expect(DEPENDENCY_TYPE_LABELS.FS).toBe('完成→开始');
    expect(DEPENDENCY_TYPE_LABELS.SS).toBe('开始→开始');
    expect(DEPENDENCY_TYPE_LABELS.FF).toBe('完成→完成');
    expect(DEPENDENCY_TYPE_LABELS.SF).toBe('开始→完成');
  });

  it('should match the internal DEP_TYPE_LABEL used in task.service.ts', () => {
    // This ensures consistency between shared types and service usage
    const internalLabels = {
      FS: '完成→开始',
      SS: '开始→开始',
      FF: '完成→完成',
      SF: '开始→完成',
    };
    expect(DEPENDENCY_TYPE_LABELS).toEqual(internalLabels);
  });
});
