/**
 * TaskFlow — Input Context Menu
 *
 * Provides right-click context menu (Cut/Copy/Paste/Select All) for input
 * elements across the entire app. Needed because Menu.setApplicationMenu(null)
 * in main process disables the native context menu.
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';

interface MenuState {
  visible: boolean;
  x: number;
  y: number;
  target: HTMLElement | null;
}

export function InputContextMenuProvider({ children }: { children: React.ReactNode }) {
  const [menu, setMenu] = useState<MenuState>({ visible: false, x: 0, y: 0, target: null });
  const menuRef = useRef<HTMLDivElement>(null);

  const hideMenu = useCallback(() => {
    setMenu((prev) => ({ ...prev, visible: false }));
  }, []);

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT'
        || target.tagName === 'TEXTAREA'
        || target.isContentEditable
        || target.closest('input, textarea, [contenteditable]');

      if (isInput) {
        e.preventDefault();
        const inputEl: HTMLElement | null = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'
          ? target
          : target.closest('input, textarea') as HTMLElement | null;

        setMenu({
          visible: true,
          x: e.clientX,
          y: e.clientY,
          target: inputEl,
        });
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        hideMenu();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hideMenu();
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [hideMenu]);

  const exec = useCallback((command: string) => {
    const el = menu.target;
    if (!el) return;

    if (command === 'cut') {
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        const input = el as HTMLInputElement | HTMLTextAreaElement;
        const start = input.selectionStart ?? 0;
        const end = input.selectionEnd ?? 0;
        const text = input.value.slice(start, end);
        navigator.clipboard.writeText(text).then(() => {
          input.value = input.value.slice(0, start) + input.value.slice(end);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
      }
    } else if (command === 'copy') {
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        const input = el as HTMLInputElement | HTMLTextAreaElement;
        const start = input.selectionStart ?? 0;
        const end = input.selectionEnd ?? 0;
        const text = input.value.slice(start, end);
        navigator.clipboard.writeText(text || input.value);
      } else {
        const selection = window.getSelection();
        if (selection) navigator.clipboard.writeText(selection.toString());
      }
    } else if (command === 'paste') {
      navigator.clipboard.readText().then((text) => {
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
          const input = el as HTMLInputElement | HTMLTextAreaElement;
          const start = input.selectionStart ?? input.value.length;
          const end = input.selectionEnd ?? input.value.length;
          input.value = input.value.slice(0, start) + text + input.value.slice(end);
          input.selectionStart = input.selectionEnd = start + text.length;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          document.execCommand('insertText', false, text);
        }
      }).catch(() => {
        // Fallback for clipboard read permission denied
        document.execCommand('paste');
      });
    } else if (command === 'selectAll') {
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        (el as HTMLInputElement | HTMLTextAreaElement).select();
      } else {
        document.execCommand('selectAll');
      }
    }

    hideMenu();
  }, [menu.target, hideMenu]);

  const actions = [
    { key: 'cut', label: '剪切', shortcut: 'Ctrl+X' },
    { key: 'copy', label: '复制', shortcut: 'Ctrl+C' },
    { key: 'paste', label: '粘贴', shortcut: 'Ctrl+V' },
    { type: 'divider' as const },
    { key: 'selectAll', label: '全选', shortcut: 'Ctrl+A' },
  ];

  // Adjust position to keep menu within viewport
  const adjustedX = menu.x + 160 > window.innerWidth ? window.innerWidth - 170 : menu.x;
  const adjustedY = menu.y + actions.length * 36 + 8 > window.innerHeight ? window.innerHeight - actions.length * 36 - 12 : menu.y;

  return (
    <>
      {children}

      {menu.visible && createPortal(
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            left: adjustedX,
            top: adjustedY,
            zIndex: 99999,
            minWidth: 160,
            background: '#fff',
            borderRadius: 8,
            boxShadow: '0 6px 24px rgba(0,0,0,0.15), 0 0 0 1px rgba(0,0,0,0.06)',
            padding: '4px',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 13,
            userSelect: 'none',
          }}
        >
          {actions.map((action, i) =>
            action.type === 'divider' ? (
              <div key={`div-${i}`} style={{ height: 1, background: '#f0f0f0', margin: '4px 0' }} />
            ) : (
              <div
                key={action.key}
                onClick={() => exec(action.key)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '6px 12px',
                  borderRadius: 4,
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = '#f5f5f5')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <span>{action.label}</span>
                <span style={{ color: '#999', fontSize: 11, marginLeft: 24 }}>{action.shortcut}</span>
              </div>
            )
          )}
        </div>,
        document.body
      )}
    </>
  );
}
