import { create } from 'zustand';
import type { Portfolio, Project } from '@shared/types/portfolio';

interface PortfolioState {
  portfolios: Portfolio[];
  projects: Project[];
  selectedPortfolio: Portfolio | null;
  selectedProject: Project | null;
  isLoading: boolean;

  // Actions
  setPortfolios: (portfolios: Portfolio[]) => void;
  setProjects: (projects: Project[]) => void;
  setSelectedPortfolio: (portfolio: Portfolio | null) => void;
  setSelectedProject: (project: Project | null) => void;
  addPortfolio: (portfolio: Portfolio) => void;
  updatePortfolio: (id: string, updates: Partial<Portfolio>) => void;
  removePortfolio: (id: string) => void;
  addProject: (project: Project) => void;
  updateProject: (id: string, updates: Partial<Project>) => void;
  removeProject: (id: string) => void;
  setLoading: (loading: boolean) => void;
}

export const usePortfolioStore = create<PortfolioState>((set) => ({
  portfolios: [],
  projects: [],
  selectedPortfolio: null,
  selectedProject: null,
  isLoading: false,

  setPortfolios: (portfolios) => set({ portfolios }),
  setProjects: (projects) => set({ projects }),
  setSelectedPortfolio: (portfolio) => set({ selectedPortfolio: portfolio }),
  setSelectedProject: (project) => set({ selectedProject: project }),
  addPortfolio: (portfolio) =>
    set((state) => ({ portfolios: [...state.portfolios, portfolio] })),
  updatePortfolio: (id, updates) =>
    set((state) => ({
      portfolios: state.portfolios.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    })),
  removePortfolio: (id) =>
    set((state) => ({ portfolios: state.portfolios.filter((p) => p.id !== id) })),
  addProject: (project) =>
    set((state) => ({ projects: [...state.projects, project] })),
  updateProject: (id, updates) =>
    set((state) => ({
      projects: state.projects.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    })),
  removeProject: (id) =>
    set((state) => ({ projects: state.projects.filter((p) => p.id !== id) })),
  setLoading: (loading) => set({ isLoading: loading }),
}));
