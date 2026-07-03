/**
 * TaskFlow — Todo Block Component (Checkable Todo List)
 */

import { useRef, useEffect, useCallback } from 'react';
import type { KbBlock } from '@shared/ipc/types';

interface TodoItem {
  text: string;
  checked: boolean;
}

interface TodoBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function TodoBlock({
  block,
  onUpdate,
  onDelete,
  onSlashCommand,
}: TodoBlockProps) {
  const listRef = useRef<HTMLDivElement>(null);

  const items: TodoItem[] = block.content?.items || [{ text: '', checked: false }];

  const saveItems = useCallback(() => {
    if (!listRef.current) return;
    const newItems: TodoItem[] = [];
    listRef.current.querySelectorAll('.todo-item').forEach((el) => {
      const checkbox = el.querySelector('input[type="checkbox"]') as HTMLInputElement;
      const span = el.querySelector('.todo-text') as HTMLElement;
      newItems.push({
        text: span?.textContent || '',
        checked: checkbox?.checked || false,
      });
    });
    onUpdate(block.id, { items: newItems });
  }, [block.id, onUpdate]);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    container.innerHTML = '';

    items.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'todo-item';
      row.style.cssText =
        'display:flex;align-items:flex-start;gap:8px;padding:2px 4px;min-height:28px;';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = item.checked;
      cb.style.cssText = 'margin-top:5px;cursor:pointer;accent-color:#1677ff;';
      cb.addEventListener('change', () => saveItems());

      const span = document.createElement('span');
      span.className = 'todo-text';
      span.contentEditable = 'true';
      span.textContent = item.text;
      span.style.cssText =
        'flex:1;outline:none;font-size:15px;line-height:1.7;color:#1f1f1f;min-height:24px;padding:2px 4px;border-radius:4px;text-decoration:' +
        (item.checked ? 'line-through' : 'none') +
        ';opacity:' +
        (item.checked ? '0.5' : '1') +
        ';';

      cb.addEventListener('change', () => {
        span.style.textDecoration = cb.checked ? 'line-through' : 'none';
        span.style.opacity = cb.checked ? '0.5' : '1';
      });

      span.addEventListener('blur', () => saveItems());

      span.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          const newRow = document.createElement('div');
          newRow.className = 'todo-item';
          newRow.style.cssText = row.style.cssText;
          const newCb = document.createElement('input');
          newCb.type = 'checkbox';
          newCb.style.cssText = cb.style.cssText;
          newCb.addEventListener('change', () => saveItems());
          const newSpan = document.createElement('span');
          newSpan.className = 'todo-text';
          newSpan.contentEditable = 'true';
          newSpan.textContent = '';
          newSpan.style.cssText = span.style.cssText.replace(/text-decoration:[^;]+;?/, '').replace(/opacity:[^;]+;?/, '');
          newSpan.addEventListener('blur', () => saveItems());
          newSpan.addEventListener('keydown', span.onkeydown as any);
          newRow.appendChild(newCb);
          newRow.appendChild(newSpan);
          row.parentNode?.insertBefore(newRow, row.nextSibling);
          newSpan.focus();
          saveItems();
        }
        if (e.key === 'Backspace') {
          if (!span.textContent?.trim()) {
            e.preventDefault();
            const allRows = container.querySelectorAll('.todo-item');
            if (allRows.length <= 1) {
              onDelete(block.id);
            } else {
              const prevRow = row.previousElementSibling;
              row.remove();
              if (prevRow) {
                (prevRow.querySelector('.todo-text') as HTMLElement)?.focus();
              }
              saveItems();
            }
          }
        }
        if (e.key === '/') {
          const sel = window.getSelection();
          if (sel && !span.textContent?.trim()) {
            const rect = span.getBoundingClientRect();
            onSlashCommand(block.id, rect);
          }
        }
      });

      row.appendChild(cb);
      row.appendChild(span);
      container.appendChild(row);
    });
  }, [block.id]);

  return (
    <div
      ref={listRef}
      style={{ padding: '4px 8px' }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#f8f9fa';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
    />
  );
}
