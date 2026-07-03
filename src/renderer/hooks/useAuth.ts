import { useAuthStore } from '../stores/auth.store';
import { checkPermission } from '@shared/permissions';
import type { UserRole } from '@shared/types/common';

/**
 * Hook for authentication state and permission checks
 */
export function useAuth() {
  const { user, isAuthenticated, login, logout } = useAuthStore();

  const hasPermission = (action: string, resource: string): boolean => {
    if (!user) return false;
    return checkPermission(user.role as UserRole, action, resource).allowed;
  };

  const isAdmin = user?.role === 'system_admin';
  const isPM = user?.role === 'project_manager';
  const isUser = user?.role === 'user';

  return {
    user,
    isAuthenticated,
    login,
    logout,
    hasPermission,
    isAdmin,
    isPM,
    isUser,
  };
}
