/**
 * TaskFlow — Vault Zustand Store
 *
 * Manages Obsidian vault state: vault list, file list, view mode.
 */

import { create } from 'zustand';
import type { VaultConfig, VaultFile } from '@shared/ipc/types';

export type VaultViewMode = 'list' | 'files' | 'view';

interface VaultState {
  // Data
  vaults: VaultConfig[];
  selectedVaultId: string | null;
  files: VaultFile[];
  selectedFileId: string | null;
  selectedFile: VaultFile | null;
  viewMode: VaultViewMode;
  scanQuery: string;
  isLoading: boolean;

  // Vault actions
  setVaults: (vaults: VaultConfig[]) => void;
  addVaultToStore: (vault: VaultConfig) => void;
  updateVaultInStore: (id: string, updates: Partial<VaultConfig>) => void;
  removeVaultFromStore: (id: string) => void;
  selectVault: (id: string | null) => void;

  // File actions
  setFiles: (files: VaultFile[]) => void;
  selectFile: (id: string | null) => void;
  setSelectedFile: (file: VaultFile | null) => void;
  setViewMode: (mode: VaultViewMode) => void;
  setScanQuery: (query: string) => void;
  setLoading: (loading: boolean) => void;
}

export const useVaultStore = create<VaultState>((set) => ({
  // Initial state
  vaults: [],
  selectedVaultId: null,
  files: [],
  selectedFileId: null,
  selectedFile: null,
  viewMode: 'list',
  scanQuery: '',
  isLoading: false,

  // Vault actions
  setVaults: (vaults) => set({ vaults }),
  addVaultToStore: (vault) =>
    set((state) => ({ vaults: [...state.vaults, vault] })),
  updateVaultInStore: (id, updates) =>
    set((state) => ({
      vaults: state.vaults.map((v) => (v.id === id ? { ...v, ...updates } : v)),
    })),
  removeVaultFromStore: (id) =>
    set((state) => ({
      vaults: state.vaults.filter((v) => v.id !== id),
      selectedVaultId: state.selectedVaultId === id ? null : state.selectedVaultId,
      files: state.selectedVaultId === id ? [] : state.files,
      selectedFileId: state.selectedVaultId === id ? null : state.selectedFileId,
      selectedFile: state.selectedVaultId === id ? null : state.selectedFile,
    })),
  selectVault: (id) => set({ selectedVaultId: id, files: [], selectedFileId: null, selectedFile: null }),

  // File actions
  setFiles: (files) => set({ files }),
  selectFile: (id) => set({ selectedFileId: id }),
  setSelectedFile: (file) => set({ selectedFile: file }),
  setViewMode: (mode) => set({ viewMode: mode, selectedFileId: null, selectedFile: null }),
  setScanQuery: (query) => set({ scanQuery: query }),
  setLoading: (loading) => set({ isLoading: loading }),
}));
