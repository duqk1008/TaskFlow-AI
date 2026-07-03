/**
 * TaskFlow — Renderer IPC Client
 *
 * Type-safe wrapper for calling IPC from the renderer process.
 * Uses the `window.electronAPI` bridge exposed by the preload script.
 *
 * Usage:
 *   import { ipc } from '@/ipc';
 *   const result = await ipc.invoke('task:list', { status: ['DEVELOPING'] });
 *   if (result.success) { console.log(result.data); }
 */

import type { IpcSchema, IpcResult } from '@shared/ipc/types';

// ============================================================
// Type declarations for window.electronAPI
// ============================================================

interface ElectronAPI {
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
  send: (channel: string, ...args: unknown[]) => void;
  on: (channel: string, callback: (...args: unknown[]) => void) => () => void;
  once: (channel: string, callback: (...args: unknown[]) => void) => void;
  removeAllListeners: (channel: string) => void;
  platform: string;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

// ============================================================
// Type-safe IPC client
// ============================================================

type Channel = keyof IpcSchema;

/**
 * Check if we're running inside Electron.
 */
export function isElectron(): boolean {
  return typeof window !== 'undefined' && typeof window.electronAPI !== 'undefined';
}

/**
 * Invoke an IPC handler on the main process.
 *
 * @param channel - The IPC channel name (type-checked against IpcSchema)
 * @param args - Arguments for the handler (type-checked)
 * @returns Promise with IpcResult<T>
 */
export async function invoke<C extends Channel>(
  channel: C,
  ...args: IpcSchema[C]['params']
): Promise<IpcResult<IpcSchema[C]['result'] extends IpcResult<infer T> ? T : IpcSchema[C]['result']>> {
  if (!isElectron()) {
    console.warn('[IPC] Not running in Electron, using mock mode');
    return { success: false, error: 'Not running in Electron environment' };
  }

  try {
    const result = await window.electronAPI.invoke(channel, ...args);
    return result as IpcResult<IpcSchema[C]['result'] extends IpcResult<infer T> ? T : IpcSchema[C]['result']>;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[IPC] Error invoking ${channel}:`, error);
    return { success: false, error: message };
  }
}

/**
 * Invoke a raw IPC handler (app-level, not wrapped in IpcResult).
 * Used for channels like app:getVersion, app:getPath.
 */
export async function invokeRaw<C extends Channel>(
  channel: C,
  ...args: IpcSchema[C]['params']
): Promise<IpcSchema[C]['result']> {
  if (!isElectron()) {
    throw new Error('Not running in Electron environment');
  }

  return window.electronAPI.invoke(channel, ...args) as Promise<IpcSchema[C]['result']>;
}

/**
 * Send a one-way message to the main process (fire-and-forget).
 */
export function send<C extends Channel>(
  channel: C,
  ...args: IpcSchema[C]['params']
): void {
  if (!isElectron()) {
    console.warn('[IPC] Not running in Electron, send ignored');
    return;
  }

  window.electronAPI.send(channel, ...args);
}

/**
 * Listen for messages from the main process.
 * Returns an unsubscribe function.
 */
export function on(channel: string, callback: (...args: unknown[]) => void): () => void {
  if (!isElectron()) {
    return () => {};
  }

  return window.electronAPI.on(channel, callback);
}

/**
 * Listen for a single message from the main process, then auto-remove.
 */
export function once(channel: string, callback: (...args: unknown[]) => void): void {
  if (!isElectron()) {
    return;
  }

  window.electronAPI.once(channel, callback);
}

// ============================================================
// Convenience namespace export
// ============================================================

/**
 * IPC client object with all methods.
 *
 * Usage:
 *   import { ipc } from '@/ipc';
 *
 *   // Type-safe invoke with IpcResult
 *   const result = await ipc.invoke('task:list', filters);
 *   if (result.success) { renderTasks(result.data); }
 *
 *   // Type-safe raw invoke (for app-level channels)
 *   const version = await ipc.invokeRaw('app:getVersion');
 */
export const ipc = {
  invoke,
  invokeRaw,
  send,
  on,
  once,
  isElectron,
};
