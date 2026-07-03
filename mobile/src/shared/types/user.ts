import type { UserRole, UserStatus } from './common';

export interface User {
  id: string;
  username: string;
  passwordHash: string;
  displayName: string;
  role: UserRole;
  projectIds: string;
  status: UserStatus;
  createdAt: string;
  lastLoginAt?: string;
}

export type UserSafe = Omit<User, 'passwordHash'>;
