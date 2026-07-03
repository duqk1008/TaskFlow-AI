/**
 * TaskFlow — List Block Component (BulletList / NumberedList)
 */

import { useRef, useEffect, useCallback } from 'react';
import type { KbBlock } from '@shared/ipc/types';

interface ListBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function ListBlock({
  block,
  onUpdate,
  onDelete,
  onSlashCommand,
}: ListBlockProps) {
  const listRef = useRef<HTMLUListElement | HTMLOListElement>(null);

  const items: string[] = block.content?.items || [''];

  useEffect(() => {
    if (listRef.current) {
      listRef.current.innerHTML = '';
      items.forEach((item, idx) => {
        const li = document.createElement('li');
        li.contentEditable = 'true';
        li.textContent = item;
        li.style.cssText =
          'padding: 2px 4px; outline: none; min-height: 24px; line-height: 1.6; font-size: 15px;';
        li.addEventListener('blur', () => {
          const newItems: string[] = [];
          listRef.current?.querySelectorAll('li').forEach((l) => {
            newItems.push(l.textContent || '');
          });
          onUpdate(block.id, { items: newItems });
        });
        li.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            const newLi = document.createElement('li');
            newLi.contentEditable = 'true';
            newLi.textContent = '';
            Object.assign(newLi.style, li.style);
            li.parentNode?.insertBefore(newLi, li.nextSibling);
            newLi.focus();
          }
          if (e.key === 'Backspace' && !li.textContent?.trim()) {
            e.preventDefault();
            const prev = li.previousElementSibling as HTMLElement | null;
            li.remove();
            prev?.focus();
            if (!listRef.current?.querySelector('li')) {
              onDelete(block.id);
            }
          }
        });
        listRef.current?.appendChild(li);
      });
    }
  }, [block.id]);

  const Tag = block.type === 'numberedList' ? 'ol' : 'ul';

  return (
    <div
      style={{ padding: '4px 8px' }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#f8f9fa';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
    >
      <Tag
        ref={listRef as any}
        style={{
          margin: 0,
          paddingLeft: 24,
          color: 'var(--text-primary, #1f1f1f)',
        }}
      />
    </div>
  );
}
