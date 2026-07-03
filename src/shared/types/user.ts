import type { UserRole, UserStatus } from './common';

export interface User {
  id: string;
  username: string;
  passwordHash: string;
  displayName: string;
  role: UserRole;
  projectIds: string[]; // Associated projects
  status: UserStatus;
  createdAt: string;
  lastLoginAt?: string;
}

// User without sensitive fields (for client-side)
export type UserSafe = Omit<User, 'passwordHash'>;

export interface AuthState {
  user: UserSafe | null;
  isAuthenticated: boolean;
  token?: string;
}

// Permission check result
export interface PermissionCheck {
  allowed: boolean;
  reason?: string;
}
