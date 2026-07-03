import { create } from 'zustand';
import type { UserSafe } from '@shared/types/user';
import type { UserRole } from '@shared/types/common';
import { ipc } from '../ipc';

interface AuthState {
  user: UserSafe | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  needsSetup: boolean;
  error: string | null;
  dbReady: boolean;
  dbError: string | null;

  // Actions
  login: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  setup: (username: string, password: string, displayName: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  checkDbStatus: () => Promise<void>;
  setUser: (user: UserSafe) => void;
  hasRole: (role: UserRole) => boolean;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  needsSetup: false,
  error: null,
  dbReady: false,
  dbError: null,

  /**
   * Check database status — called before auth operations.
   */
  checkDbStatus: async () => {
    try {
      const result = await ipc.invoke('app:getDbStatus');
      if (result.success && result.data) {
        const { ready, error } = result.data as { ready: boolean; error: string | null };
        set({ dbReady: ready, dbError: error });
        if (!ready) {
          console.error('[Auth] Database NOT ready:', error);
        }
      } else {
        set({ dbReady: false, dbError: '无法获取数据库状态' });
      }
    } catch (error) {
      console.error('[Auth] Failed to check DB status:', error);
      set({ dbReady: false, dbError: '无法连接到主进程' });
    }
  },

  login: async (username: string, password: string) => {
    set({ isLoading: true, error: null });

    try {
      // First check if database is ready
      await get().checkDbStatus();
      const { dbReady, dbError } = get();

      if (!dbReady) {
        const errorMsg = dbError || '数据库未就绪，请重启应用';
        console.error('[Auth] Login blocked — DB not ready:', errorMsg);
        set({ isLoading: false, error: errorMsg });
        return { success: false, error: errorMsg };
      }

      const result = await ipc.invoke('auth:login', username, password);

      if (result.success && result.data) {
        const user = result.data as UserSafe;
        set({
          user,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });
        try {
          localStorage.setItem('taskflow_user', JSON.stringify(user));
        } catch (e) {
          console.warn('[Auth] Failed to persist user to localStorage:', e);
        }
        return { success: true };
      } else {
        const errorMsg = result.error || '登录失败，请检查用户名和密码';
        console.warn('[Auth] Login failed:', errorMsg);
        set({ isLoading: false, error: errorMsg });
        return { success: false, error: errorMsg };
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : '登录异常，请稍后重试';
      console.error('[Auth] Login exception:', error);
      set({ isLoading: false, error: errorMsg });
      return { success: false, error: errorMsg };
    }
  },

  setup: async (username: string, password: string, displayName: string) => {
    set({ isLoading: true, error: null });
    try {
      const result = await ipc.invoke('auth:setup', username, password, displayName);
      if (result.success && result.data) {
        const user = result.data as UserSafe;
        set({
          user,
          isAuthenticated: true,
          isLoading: false,
          needsSetup: false,
          error: null,
        });
        try {
          localStorage.setItem('taskflow_user', JSON.stringify(user));
        } catch (e) {
          console.warn('[Auth] Failed to persist user to localStorage:', e);
        }
        return { success: true };
      } else {
        const errorMsg = result.error || '初始化失败';
        console.warn('[Auth] Setup failed:', errorMsg);
        set({ isLoading: false, error: errorMsg });
        return { success: false, error: errorMsg };
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : '初始化异常';
      console.error('[Auth] Setup exception:', error);
      set({ isLoading: false, error: errorMsg });
      return { success: false, error: errorMsg };
    }
  },

  logout: async () => {
    try {
      await ipc.invoke('auth:logout');
    } catch (e) {
      console.warn('[Auth] Logout IPC error (ignored):', e);
    }
    localStorage.removeItem('taskflow_user');
    set({ user: null, isAuthenticated: false, error: null });
  },

  checkAuth: async () => {
    // Step 0: Restore session from localStorage for instant UI
    try {
      const saved = localStorage.getItem('taskflow_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.id && parsed.username) {
          set({ user: parsed as UserSafe, isAuthenticated: true, isLoading: false, error: null });
          // Continue with background verification but don't block UI
        }
      }
    } catch (e) {
      console.warn('[Auth] Failed to restore session:', e);
    }

    set({ isLoading: true, error: null });

    try {
      // Step 0.5: If we restored from localStorage, keep user authenticated even if background fails
      const hadSavedSession = get().isAuthenticated && get().user !== null;

      // Step 1: Check database status with retries
      let dbChecked = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        await get().checkDbStatus();
        const { dbReady, dbError } = get();
        if (dbReady) {
          dbChecked = true;
          break;
        }
        console.warn(`[Auth] DB not ready (attempt ${attempt}/3):`, dbError);
        if (attempt < 3) {
          await new Promise(r => setTimeout(r, 500)); // Wait 500ms before retry
        }
      }

      if (!dbChecked) {
        const msg = get().dbError || '数据库初始化失败';
        console.error('[Auth] DB never became ready');
        set({ user: null, isAuthenticated: false, isLoading: false, error: msg });
        return;
      }

      // Step 2: Try auto-login (with retries)
      for (let attempt = 1; attempt <= 3; attempt++) {
        const autoResult = await ipc.invoke('auth:autoLogin');

        if (autoResult.success && autoResult.data) {
          const user = autoResult.data as UserSafe;
          set({ user, isAuthenticated: true, isLoading: false, needsSetup: false, error: null });
          try { localStorage.setItem('taskflow_user', JSON.stringify(user)); } catch (_) { /* localStorage may be unavailable in private browsing */ }
          return;
        }

        console.warn(`[Auth] autoLogin failed (attempt ${attempt}/3):`, autoResult.error);
        if (attempt < 3) {
          await new Promise(r => setTimeout(r, 1000));
        }
      }

      // Step 3: All autoLogin attempts failed. Try manual login with default admin.
      const loginResult = await ipc.invoke('auth:login', 'admin', 'admin123');
      if (loginResult.success && loginResult.data) {
        const user = loginResult.data as UserSafe;
        set({ user, isAuthenticated: true, isLoading: false, error: null });
        try { localStorage.setItem('taskflow_user', JSON.stringify(user)); } catch (_) { /* localStorage may be unavailable in private browsing */ }
        return;
      }

      // Step 4: Complete failure — but if we had a saved session, keep it
      if (hadSavedSession) {
        set({ isLoading: false });
        return;
      }
      const finalError = '无法登录：数据库已初始化但自动登录和手动登录均失败。请删除数据库文件后重试。';
      set({ user: null, isAuthenticated: false, isLoading: false, error: finalError });
    } catch (error) {
      // If we had a saved session, don't de-authenticate
      if (get().isAuthenticated) {
        console.warn('[Auth] checkAuth exception but keeping saved session:', error);
        set({ isLoading: false });
        return;
      }
      const msg = error instanceof Error ? error.message : '认证检查异常';
      console.error('[Auth] checkAuth exception:', error);
      set({ user: null, isAuthenticated: false, isLoading: false, error: msg });
    }
  },

  setUser: (user) => set({ user }),

  hasRole: (role: UserRole) => {
    const { user } = get();
    if (!user) return false;
    if (user.role === 'system_admin') return true;
    return user.role === role;
  },

  clearError: () => set({ error: null }),
}));
