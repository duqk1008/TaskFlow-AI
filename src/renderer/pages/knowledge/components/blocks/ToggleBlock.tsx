/**
 * TaskFlow — Toggle Block Component (Foldable Section)
 */

import { useRef, useEffect, useCallback, useState } from 'react';
import type { KbBlock } from '@shared/ipc/types';

interface ToggleBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function ToggleBlock({
  block,
  onUpdate,
  onDelete,
  onSlashCommand,
}: ToggleBlockProps) {
  const titleRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(block.content?.expanded !== false);

  useEffect(() => {
    if (titleRef.current) {
      titleRef.current.innerHTML = block.content?.title || '';
    }
    if (bodyRef.current) {
      bodyRef.current.innerHTML = block.content?.text || '';
    }
    setExpanded(block.content?.expanded !== false);
  }, [block.id]);

  const save = useCallback(() => {
    if (!titleRef.current || !bodyRef.current) return;
    onUpdate(block.id, {
      title: titleRef.current.innerHTML,
      text: bodyRef.current.innerHTML,
      expanded,
    });
  }, [block.id, expanded, onUpdate]);

  const handleToggle = () => {
    setExpanded((prev) => {
      const next = !prev;
      // Trigger save on next tick after state update
      setTimeout(() => {
        if (titleRef.current && bodyRef.current) {
          onUpdate(block.id, {
            title: titleRef.current!.innerHTML,
            text: bodyRef.current!.innerHTML,
            expanded: next,
          });
        }
      }, 0);
      return next;
    });
  };

  const handleTitleBlur = useCallback(() => save(), [save]);
  const handleBodyBlur = useCallback(() => save(), [save]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent, source: 'title' | 'body') => {
      if (e.key === 'Enter' && !e.shiftKey && source === 'title') {
        e.preventDefault();
        bodyRef.current?.focus();
      }
      if (e.key === 'Backspace') {
        const el = source === 'title' ? titleRef.current : bodyRef.current;
        if (el && !el.textContent?.trim()) {
          e.preventDefault();
          onDelete(block.id);
        }
      }
      if (e.key === '/') {
        const el = source === 'title' ? titleRef.current : bodyRef.current;
        const sel = window.getSelection();
        if (sel && el && !el.textContent?.trim()) {
          const rect = el.getBoundingClientRect();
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
      style={{
        margin: '8px 0',
        border: '1px solid #e8e8e8',
        borderRadius: 8,
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px',
          background: '#fafafa',
          cursor: 'pointer',
          userSelect: 'none',
        }}
        onClick={(e) => {
          // Only toggle if clicking the arrow, not the title
          if ((e.target as HTMLElement).closest('.toggle-arrow')) {
            handleToggle();
          }
        }}
      >
        <span
          className="toggle-arrow"
          onClick={handleToggle}
          style={{
            fontSize: 12,
            color: '#8c8c8c',
            transition: 'transform 0.2s',
            transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
            flexShrink: 0,
            width: 20,
            textAlign: 'center',
            cursor: 'pointer',
          }}
        >
          ▶
        </span>
        <div
          ref={titleRef}
          contentEditable
          suppressContentEditableWarning
          onBlur={handleTitleBlur}
          onKeyDown={(e) => handleKeyDown(e, 'title')}
          onPaste={handlePaste}
          style={{
            flex: 1,
            fontSize: 15,
            fontWeight: 600,
            color: '#1f1f1f',
            outline: 'none',
            minHeight: 24,
            lineHeight: 1.6,
          }}
          data-placeholder="折叠标题..."
        />
      </div>

      {/* Body */}
      {expanded && (
        <div
          ref={bodyRef}
          contentEditable
          suppressContentEditableWarning
          onBlur={handleBodyBlur}
          onKeyDown={(e) => handleKeyDown(e, 'body')}
          onPaste={handlePaste}
          style={{
            padding: '8px 16px 12px 40px',
            fontSize: 15,
            lineHeight: 1.7,
            color: '#595959',
            outline: 'none',
            minHeight: 40,
            background: '#fff',
            borderTop: '1px solid #f0f0f0',
          }}
          data-placeholder="折叠内容..."
        />
      )}
    </div>
  );
}
