/**
 * TaskFlow — Text Block Component
 */

import { useRef, useEffect, useCallback } from 'react';
import type { KbBlock } from '@shared/ipc/types';

interface TextBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function TextBlock({
  block,
  onUpdate,
  onDelete,
  onSlashCommand,
}: TextBlockProps) {
  const divRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (divRef.current) {
      divRef.current.innerHTML = block.content?.text || '';
    }
  }, [block.id]); // Only on mount, not on every content change

  const handleBlur = useCallback(() => {
    if (divRef.current) {
      const text = divRef.current.innerHTML;
      onUpdate(block.id, { text });
    }
  }, [block.id, onUpdate]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        (e.target as HTMLElement).blur();
      }
      if (e.key === 'Backspace') {
        if (divRef.current && !divRef.current.textContent?.trim()) {
          e.preventDefault();
          onDelete(block.id);
        }
      }
      // Slash command detection
      if (e.key === '/') {
        const sel = window.getSelection();
        if (sel && divRef.current && !divRef.current.textContent?.trim()) {
          const rect = divRef.current.getBoundingClientRect();
          onSlashCommand(block.id, rect);
        }
      }
    },
    [block.id, onDelete, onSlashCommand]
  );

  // Handle paste to strip formatting
  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  }, []);

  return (
    <div
      ref={divRef}
      contentEditable
      suppressContentEditableWarning
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      style={{
        minHeight: 28,
        padding: '4px 8px',
        fontSize: 15,
        lineHeight: 1.7,
        color: 'var(--text-primary, #1f1f1f)',
        borderRadius: 4,
        outline: 'none',
        cursor: 'text',
        transition: 'background 0.15s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#f8f9fa';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
      data-placeholder="输入文本，输入 / 唤出菜单..."
    />
  );
}
