import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark';

function loadTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem('taskflow_theme');
    if (stored === 'dark' || stored === 'light') return stored;
  } catch { /* localStorage may be unavailable (private browsing) */ }
  return 'light';
}

function applyTheme(mode: ThemeMode) {
  if (mode === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  try { localStorage.setItem('taskflow_theme', mode); } catch { /* localStorage may be unavailable */ }
}

interface AppState {
  themeMode: ThemeMode;
  sidebarCollapsed: boolean;
  globalSearchQuery: string;
  isLoading: boolean;

  toggleTheme: () => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setGlobalSearchQuery: (query: string) => void;
  setLoading: (loading: boolean) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  themeMode: loadTheme(),
  sidebarCollapsed: false,
  globalSearchQuery: '',
  isLoading: false,

  toggleTheme: () => {
    const newMode = get().themeMode === 'dark' ? 'light' : 'dark';
    set({ themeMode: newMode });
    applyTheme(newMode);
  },
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setGlobalSearchQuery: (query) => set({ globalSearchQuery: query }),
  setLoading: (loading) => set({ isLoading: loading }),
}));

// Apply initial theme
applyTheme(loadTheme());
