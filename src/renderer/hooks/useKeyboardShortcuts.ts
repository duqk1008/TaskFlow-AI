/**
 * TaskFlow — useKeyboardShortcuts Hook
 *
 * Global keyboard shortcut registration for the renderer process.
 * Shortcuts are ignored when user is typing in input/textarea/select elements.
 */

import { useEffect, useCallback } from 'react';

type ShortcutMap = Record<string, (e: KeyboardEvent) => void>;

/**
 * Check if the event target is a focusable input element.
 * When user is typing, we should NOT trigger global shortcuts.
 */
function isInputTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  // Check if the target or any parent is a rich text editor
  if (target.closest('.ant-select, .ant-picker, .ant-modal, .ant-drawer')) {
    // Allow Escape inside modals/drawers
    return true;
  }
  return false;
}

/**
 * Register global keyboard shortcuts.
 *
 * @param shortcuts - Map of shortcut keys to handler functions.
 *   Key format: "Ctrl+F", "Ctrl+Shift+N", "Escape", etc.
 *   Only "Ctrl+Letter", "Ctrl+Shift+Letter", and "Escape" are supported.
 *
 * @param enabled - Whether shortcuts are enabled (default: true)
 *
 * @example
 * ```tsx
 * useKeyboardShortcuts({
 *   'Ctrl+N': () => navigate('/tasks'),
 *   'Escape': () => setIsModalOpen(false),
 * });
 * ```
 */
export function useKeyboardShortcuts(
  shortcuts: ShortcutMap,
  enabled: boolean = true,
): void {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!enabled) return;

      // Allow Escape even in inputs
      if (e.key === 'Escape') {
        const handler = shortcuts['Escape'];
        if (handler) {
          e.preventDefault();
          handler(e);
        }
        return;
      }

      // Ignore shortcuts when typing in input elements
      if (isInputTarget(e.target)) return;

      const isCtrl = e.ctrlKey || e.metaKey;
      const isShift = e.shiftKey;
      const key = e.key.toLowerCase();

      // Build shortcut key string
      let shortcutKey = '';
      if (isCtrl && isShift) {
        shortcutKey = `Ctrl+Shift+${key.toUpperCase()}`;
      } else if (isCtrl) {
        shortcutKey = `Ctrl+${key.toUpperCase()}`;
      } else if (e.key === 'Escape') {
        shortcutKey = 'Escape';
      }

      if (shortcutKey && shortcuts[shortcutKey]) {
        e.preventDefault();
        shortcuts[shortcutKey](e);
      }
    },
    [shortcuts, enabled],
  );

  useEffect(() => {
    if (!enabled) return;
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown, enabled]);
}
