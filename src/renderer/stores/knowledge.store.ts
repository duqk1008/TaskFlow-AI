/**
 * TaskFlow — Knowledge Base Zustand Store
 *
 * Manages knowledge base state: pages, current page, blocks, search.
 */

import { create } from 'zustand';
import type { KbPage, KbBlock } from '@shared/ipc/types';

interface KnowledgeState {
  // Data
  pages: KbPage[];
  currentPageId: string | null;
  currentPage: KbPage | null;
  blocks: KbBlock[];
  searchQuery: string;
  isLoading: boolean;

  // Actions
  setPages: (pages: KbPage[]) => void;
  setCurrentPage: (pageId: string | null) => void;
  setCurrentPageData: (page: KbPage | null) => void;
  setBlocks: (blocks: KbBlock[]) => void;
  setSearchQuery: (query: string) => void;
  setLoading: (loading: boolean) => void;

  // Page mutations
  addPage: (page: KbPage) => void;
  updatePageInStore: (id: string, updates: Partial<KbPage>) => void;
  removePageFromStore: (id: string) => void;

  // Block mutations
  addBlock: (block: KbBlock) => void;
  updateBlockInStore: (id: string, updates: Partial<KbBlock>) => void;
  removeBlockFromStore: (id: string) => void;
}

export const useKnowledgeStore = create<KnowledgeState>((set) => ({
  // Initial state
  pages: [],
  currentPageId: null,
  currentPage: null,
  blocks: [],
  searchQuery: '',
  isLoading: false,

  // Data setters
  setPages: (pages) => set({ pages }),
  setCurrentPage: (pageId) => set({ currentPageId: pageId }),
  setCurrentPageData: (page) => set({ currentPage: page }),
  setBlocks: (blocks) => set({ blocks }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setLoading: (loading) => set({ isLoading: loading }),

  // Page mutations
  addPage: (page) =>
    set((state) => ({ pages: [...state.pages, page] })),

  updatePageInStore: (id, updates) =>
    set((state) => ({
      pages: state.pages.map((p) => (p.id === id ? { ...p, ...updates } : p)),
      currentPage:
        state.currentPage?.id === id
          ? { ...state.currentPage, ...updates }
          : state.currentPage,
    })),

  removePageFromStore: (id) =>
    set((state) => ({
      pages: state.pages.filter((p) => p.id !== id),
      currentPageId:
        state.currentPageId === id ? null : state.currentPageId,
      currentPage:
        state.currentPage?.id === id ? null : state.currentPage,
    })),

  // Block mutations
  addBlock: (block) =>
    set((state) => ({ blocks: [...state.blocks, block] })),

  updateBlockInStore: (id, updates) =>
    set((state) => ({
      blocks: state.blocks.map((b) =>
        b.id === id ? { ...b, ...updates } : b
      ),
    })),

  removeBlockFromStore: (id) =>
    set((state) => ({
      blocks: state.blocks.filter((b) => b.id !== id),
    })),
}));
