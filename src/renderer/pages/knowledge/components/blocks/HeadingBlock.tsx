/**
 * TaskFlow — Heading Block Component (H1/H2/H3)
 */

import { useRef, useEffect, useCallback } from 'react';
import type { KbBlock } from '@shared/ipc/types';

interface HeadingBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

const HEADING_STYLES: Record<string, React.CSSProperties> = {
  h1: { fontSize: 28, fontWeight: 700, margin: '12px 0 8px' },
  h2: { fontSize: 22, fontWeight: 600, margin: '10px 0 6px' },
  h3: { fontSize: 18, fontWeight: 600, margin: '8px 0 4px' },
};

export function HeadingBlock({
  block,
  onUpdate,
  onDelete,
  onSlashCommand,
}: HeadingBlockProps) {
  const divRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (divRef.current) {
      divRef.current.innerHTML = block.content?.text || '';
    }
  }, [block.id]);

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
        ...(HEADING_STYLES[block.type] || HEADING_STYLES.h2),
        padding: '2px 8px',
        lineHeight: 1.4,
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
      data-placeholder={`${
        block.type === 'h1' ? '标题 1' : block.type === 'h2' ? '标题 2' : '标题 3'
      }...`}
    />
  );
}
