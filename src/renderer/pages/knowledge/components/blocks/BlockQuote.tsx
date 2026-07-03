/**
 * TaskFlow — BlockQuote Component
 */

import { useRef, useEffect, useCallback } from 'react';
import type { KbBlock } from '@shared/ipc/types';

interface BlockQuoteProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function BlockQuote({
  block,
  onUpdate,
  onDelete,
  onSlashCommand,
}: BlockQuoteProps) {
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
    <blockquote
      style={{
        margin: '8px 0',
        padding: '8px 16px',
        borderLeft: '3px solid #1677ff',
        background: '#f0f5ff',
        borderRadius: '0 4px 4px 0',
      }}
    >
      <div
        ref={divRef}
        contentEditable
        suppressContentEditableWarning
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        style={{
          minHeight: 24,
          fontSize: 15,
          lineHeight: 1.7,
          color: '#595959',
          outline: 'none',
          fontStyle: 'italic',
        }}
        data-placeholder="引用文本..."
      />
    </blockquote>
  );
}
