import type { UserRole } from './types/common';
import type { PermissionCheck } from './types/user';

// ============================================================
// Permission definitions per role
// ============================================================

interface Permission {
  action: string;
  resource: string;
  roles: UserRole[];
  condition?: string; // Additional condition description
}

const permissions: Permission[] = [
  // User management - admin only
  { action: 'create', resource: 'user', roles: ['system_admin'] },
  { action: 'edit', resource: 'user', roles: ['system_admin'] },
  { action: 'delete', resource: 'user', roles: ['system_admin'] },
  { action: 'assign-role', resource: 'user', roles: ['system_admin'] },

  // System config - admin only
  { action: 'configure', resource: 'system', roles: ['system_admin'] },
  { action: 'backup', resource: 'system', roles: ['system_admin'] },
  { action: 'restore', resource: 'system', roles: ['system_admin'] },

  // Portfolio - admin & PM
  { action: 'create', resource: 'portfolio', roles: ['system_admin', 'project_manager'] },
  { action: 'edit', resource: 'portfolio', roles: ['system_admin', 'project_manager'] },
  { action: 'delete', resource: 'portfolio', roles: ['system_admin', 'project_manager'] },

  // Project - admin & PM
  { action: 'create', resource: 'project', roles: ['system_admin', 'project_manager'] },
  { action: 'edit', resource: 'project', roles: ['system_admin', 'project_manager'] },
  { action: 'delete', resource: 'project', roles: ['system_admin', 'project_manager'] },

  // Project task - complex rules
  { action: 'create', resource: 'project-task', roles: ['system_admin', 'project_manager'] },
  { action: 'delete', resource: 'project-task', roles: ['system_admin', 'project_manager'] },
  { action: 'edit-all', resource: 'project-task', roles: ['system_admin', 'project_manager'] },
  {
    action: 'edit-limited',
    resource: 'project-task',
    roles: ['user'],
    condition: 'only assigned tasks, limited fields',
  },
  { action: 'view', resource: 'project-task', roles: ['system_admin', 'project_manager', 'user'] },

  // Personal task - everyone for own tasks
  { action: 'create', resource: 'personal-task', roles: ['system_admin', 'project_manager', 'user'] },
  { action: 'edit', resource: 'personal-task', roles: ['system_admin', 'project_manager', 'user'], condition: 'only own tasks' },
  { action: 'delete', resource: 'personal-task', roles: ['system_admin', 'project_manager', 'user'], condition: 'only own tasks' },

  // Import/Export - admin & PM
  { action: 'import', resource: 'data', roles: ['system_admin', 'project_manager'] },
  { action: 'export', resource: 'data', roles: ['system_admin', 'project_manager'] },

  // Analytics - admin & PM (users see own projects)
  { action: 'view', resource: 'analytics', roles: ['system_admin', 'project_manager'] },
];

/**
 * Check if a role has permission for a specific action on a resource
 */
export function checkPermission(
  role: UserRole,
  action: string,
  resource: string,
): PermissionCheck {
  const perm = permissions.find(
    (p) => p.action === action && p.resource === resource && p.roles.includes(role),
  );

  if (perm) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: `角色 "${role}" 没有执行 "${action}" "${resource}" 的权限`,
  };
}

/**
 * Get all permissions for a role
 */
export function getRolePermissions(role: UserRole): Permission[] {
  return permissions.filter((p) => p.roles.includes(role));
}

/**
 * Fields that regular users can edit on assigned project tasks
 */
export const USER_EDITABLE_TASK_FIELDS = [
  'status',
  'actualHours',
  'notes',
  'attachments',
  'phases.reqEval.actualDate',
  'phases.solutionWrite.actualDate',
  'phases.solutionReview.actualDate',
  'phases.development.actualDate',
  'phases.testing.actualDate',
  'phases.deployment.actualDate',
  'phases.reqEval.conclusion',
  'phases.solutionReview.conclusion',
  'phases.testing.conclusion',
] as const;
