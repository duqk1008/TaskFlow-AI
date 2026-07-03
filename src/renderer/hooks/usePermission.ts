import { useMemo } from 'react';
import { useAuth } from './useAuth';
import type { UserRole } from '@shared/types/common';
import { USER_EDITABLE_TASK_FIELDS } from '@shared/permissions';

/**
 * Hook to check if the current user can edit a specific task field
 */
export function useTaskPermission(taskDeveloperId?: string) {
  const { user, hasPermission } = useAuth();

  const canEditField = useMemo(() => {
    return (fieldName: string): boolean => {
      if (!user) return false;

      // Admin and PM can edit all fields
      if (user.role === 'system_admin' || user.role === 'project_manager') {
        return true;
      }

      // Regular users can only edit limited fields on assigned tasks
      if (user.role === 'user') {
        if (taskDeveloperId && taskDeveloperId !== user.username) {
          return false; // Not assigned to this user
        }
        return (USER_EDITABLE_TASK_FIELDS as readonly string[]).includes(fieldName);
      }

      return false;
    };
  }, [user, taskDeveloperId]);

  const canCreateTask = hasPermission('create', 'project-task');
  const canDeleteTask = hasPermission('delete', 'project-task');
  const canImportData = hasPermission('import', 'data');
  const canExportData = hasPermission('export', 'data');
  const canManageUsers = hasPermission('create', 'user');

  return {
    canEditField,
    canCreateTask,
    canDeleteTask,
    canImportData,
    canExportData,
    canManageUsers,
  };
}
