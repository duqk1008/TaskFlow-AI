/**
 * TaskFlow — Common Types & Constants Unit Tests
 *
 * Tests the shared type definitions, enum values, and constants.
 * All constants imported from @shared/types/common to eliminate
 * code duplication between source and tests.
 */

import { describe, it, expect } from 'vitest';
import {
  TASK_STATUS_LABELS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  STATUS_COLORS,
  DEMAND_TYPE_LABELS,
  PORTFOLIO_STATUS_LABELS,
  USER_ROLE_LABELS,
  ALERT_LEVEL_LABELS,
  ALERT_LEVEL_COLORS,
  PHASE_LABELS,
  PHASE_ORDER,
  STATUS_TRANSITIONS,
  DEFAULT_POMODORO_CONFIG,
} from '@shared/types/common';

// ============================================================
// Tests
// ============================================================

describe('Common Types & Constants', () => {
  describe('Task Status', () => {
    const expectedStatuses = [
      'NOT_STARTED', 'REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING',
      'DEVELOPING', 'TESTING', 'READY_TO_DEPLOY', 'DEPLOYED', 'CLOSED', 'CANCELLED',
      'PENDING', 'PROCESSING', 'COMPLETED',
    ];

    it('should have labels for all task statuses', () => {
      expect(Object.keys(TASK_STATUS_LABELS)).toHaveLength(expectedStatuses.length);
      for (const status of expectedStatuses) {
        expect(TASK_STATUS_LABELS[status]).toBeDefined();
        expect(TASK_STATUS_LABELS[status].length).toBeGreaterThan(0);
      }
    });

    it('should have correct Chinese labels for task statuses', () => {
      expect(TASK_STATUS_LABELS.NOT_STARTED).toBe('待启动');
      expect(TASK_STATUS_LABELS.REQ_EVALUATING).toBe('需求评估中');
      expect(TASK_STATUS_LABELS.SOLUTION_WRITING).toBe('方案编写中');
      expect(TASK_STATUS_LABELS.SOLUTION_REVIEWING).toBe('方案评审中');
      expect(TASK_STATUS_LABELS.DEVELOPING).toBe('开发中');
      expect(TASK_STATUS_LABELS.TESTING).toBe('测试中');
      expect(TASK_STATUS_LABELS.READY_TO_DEPLOY).toBe('待上线');
      expect(TASK_STATUS_LABELS.DEPLOYED).toBe('已上线');
      expect(TASK_STATUS_LABELS.CLOSED).toBe('已关闭');
      expect(TASK_STATUS_LABELS.CANCELLED).toBe('已取消');
      expect(TASK_STATUS_LABELS.PENDING).toBe('待处理');
      expect(TASK_STATUS_LABELS.PROCESSING).toBe('处理中');
      expect(TASK_STATUS_LABELS.COMPLETED).toBe('已完成');
    });

    it('should have STATUS_COLORS for all statuses', () => {
      for (const status of expectedStatuses) {
        expect(STATUS_COLORS[status]).toBeDefined();
        expect(typeof STATUS_COLORS[status]).toBe('string');
      }
    });
  });

  describe('Priority', () => {
    const expectedPriorities = ['P0', 'P1', 'P2', 'P3'];

    it('should have labels for all priorities', () => {
      expect(Object.keys(PRIORITY_LABELS)).toHaveLength(4);
      for (const priority of expectedPriorities) {
        expect(PRIORITY_LABELS[priority]).toBeDefined();
      }
    });

    it('should have correct Chinese labels for priorities', () => {
      expect(PRIORITY_LABELS.P0).toBe('紧急');
      expect(PRIORITY_LABELS.P1).toBe('高');
      expect(PRIORITY_LABELS.P2).toBe('中');
      expect(PRIORITY_LABELS.P3).toBe('低');
    });

    it('should have PRIORITY_COLORS for all priorities', () => {
      expect(Object.keys(PRIORITY_COLORS)).toHaveLength(4);
      for (const p of expectedPriorities) {
        expect(PRIORITY_COLORS[p]).toMatch(/^#[0-9a-f]{6}$/i);
      }
    });
  });

  describe('Demand Type', () => {
    const expectedTypes = ['NEW_FEATURE', 'OPTIMIZATION', 'BUG_FIX', 'DATA_FIX', 'CONFIG_CHANGE'];

    it('should have labels for all demand types', () => {
      expect(Object.keys(DEMAND_TYPE_LABELS)).toHaveLength(5);
      for (const type of expectedTypes) {
        expect(DEMAND_TYPE_LABELS[type]).toBeDefined();
      }
    });

    it('should have correct Chinese labels for demand types', () => {
      expect(DEMAND_TYPE_LABELS.NEW_FEATURE).toBe('新功能');
      expect(DEMAND_TYPE_LABELS.OPTIMIZATION).toBe('优化');
      expect(DEMAND_TYPE_LABELS.BUG_FIX).toBe('缺陷修复');
      expect(DEMAND_TYPE_LABELS.DATA_FIX).toBe('数据修复');
      expect(DEMAND_TYPE_LABELS.CONFIG_CHANGE).toBe('配置变更');
    });
  });

  describe('Portfolio Status', () => {
    const expectedStatuses = ['PLANNING', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED'];

    it('should have labels for all portfolio statuses', () => {
      expect(Object.keys(PORTFOLIO_STATUS_LABELS)).toHaveLength(4);
      for (const status of expectedStatuses) {
        expect(PORTFOLIO_STATUS_LABELS[status]).toBeDefined();
      }
    });

    it('should have correct Chinese labels', () => {
      expect(PORTFOLIO_STATUS_LABELS.PLANNING).toBe('规划中');
      expect(PORTFOLIO_STATUS_LABELS.IN_PROGRESS).toBe('进行中');
      expect(PORTFOLIO_STATUS_LABELS.COMPLETED).toBe('已完成');
      expect(PORTFOLIO_STATUS_LABELS.ARCHIVED).toBe('已归档');
    });
  });

  describe('User Role', () => {
    const expectedRoles = ['system_admin', 'project_manager', 'user'];

    it('should have labels for all user roles', () => {
      expect(Object.keys(USER_ROLE_LABELS)).toHaveLength(3);
      for (const role of expectedRoles) {
        expect(USER_ROLE_LABELS[role]).toBeDefined();
      }
    });

    it('should have correct Chinese labels for user roles', () => {
      expect(USER_ROLE_LABELS.system_admin).toBe('系统管理员');
      expect(USER_ROLE_LABELS.project_manager).toBe('项目经理');
      expect(USER_ROLE_LABELS.user).toBe('普通用户');
    });
  });

  describe('Alert Level', () => {
    const expectedLevels = ['NORMAL', 'WARNING', 'OVERDUE', 'SEVERE_OVERDUE'];

    it('should have labels for all alert levels', () => {
      expect(Object.keys(ALERT_LEVEL_LABELS)).toHaveLength(4);
      for (const level of expectedLevels) {
        expect(ALERT_LEVEL_LABELS[level]).toBeDefined();
      }
    });

    it('should have correct Chinese labels for alert levels', () => {
      expect(ALERT_LEVEL_LABELS.NORMAL).toBe('正常');
      expect(ALERT_LEVEL_LABELS.WARNING).toBe('即将到期');
      expect(ALERT_LEVEL_LABELS.OVERDUE).toBe('已延期');
      expect(ALERT_LEVEL_LABELS.SEVERE_OVERDUE).toBe('严重延期');
    });

    it('should have ALERT_LEVEL_COLORS for all levels', () => {
      for (const level of expectedLevels) {
        expect(ALERT_LEVEL_COLORS[level]).toBeDefined();
        expect(ALERT_LEVEL_COLORS[level]).toMatch(/^#[0-9a-f]{6}$/i);
      }
    });
  });

  describe('Phase Name', () => {
    it('should have exactly 6 phases', () => {
      expect(PHASE_ORDER).toHaveLength(6);
    });

    it('should have labels for all phases', () => {
      for (const phase of PHASE_ORDER) {
        expect(PHASE_LABELS[phase]).toBeDefined();
        expect(PHASE_LABELS[phase].length).toBeGreaterThan(0);
      }
    });

    it('should have correct Chinese labels for phase names', () => {
      expect(PHASE_LABELS.reqEval).toBe('需求评估');
      expect(PHASE_LABELS.solutionWrite).toBe('方案编写');
      expect(PHASE_LABELS.solutionReview).toBe('方案评审');
      expect(PHASE_LABELS.development).toBe('开发');
      expect(PHASE_LABELS.testing).toBe('测试');
      expect(PHASE_LABELS.deployment).toBe('上线');
    });

    it('should have phases in correct lifecycle order', () => {
      expect(PHASE_ORDER[0]).toBe('reqEval');
      expect(PHASE_ORDER[1]).toBe('solutionWrite');
      expect(PHASE_ORDER[2]).toBe('solutionReview');
      expect(PHASE_ORDER[3]).toBe('development');
      expect(PHASE_ORDER[4]).toBe('testing');
      expect(PHASE_ORDER[5]).toBe('deployment');
    });
  });

  describe('Constants', () => {
    it('DEFAULT_POMODORO_CONFIG should have correct structure', () => {
      expect(DEFAULT_POMODORO_CONFIG.workMinutes).toBe(25);
      expect(DEFAULT_POMODORO_CONFIG.shortBreakMinutes).toBe(5);
      expect(DEFAULT_POMODORO_CONFIG.pomodorosBeforeLongBreak).toBe(4);
    });
  });

  describe('STATUS_TRANSITIONS', () => {
    it('should have transition rules for all statuses', () => {
      for (const status of Object.keys(STATUS_TRANSITIONS)) {
        expect(Array.isArray(STATUS_TRANSITIONS[status])).toBe(true);
      }
    });

    it('should have no self-transitions', () => {
      for (const [status, transitions] of Object.entries(STATUS_TRANSITIONS)) {
        expect(transitions.includes(status as any)).toBe(false);
      }
    });

    it('CLOSED and CANCELLED should be terminal', () => {
      expect(STATUS_TRANSITIONS.CLOSED).toHaveLength(0);
      expect(STATUS_TRANSITIONS.CANCELLED).toHaveLength(0);
      expect(STATUS_TRANSITIONS.COMPLETED).toHaveLength(0);
    });
  });

  describe('Value uniqueness', () => {
    it('should have no duplicate values in TASK_STATUS_LABELS', () => {
      const labels = Object.values(TASK_STATUS_LABELS);
      expect(new Set(labels).size).toBe(labels.length);
    });

    it('should have no duplicate values in PHASE_ORDER', () => {
      expect(new Set(PHASE_ORDER).size).toBe(PHASE_ORDER.length);
    });

    it('should have no duplicate labels in PRIORITY_LABELS', () => {
      const labels = Object.values(PRIORITY_LABELS);
      expect(new Set(labels).size).toBe(labels.length);
    });
  });
});
