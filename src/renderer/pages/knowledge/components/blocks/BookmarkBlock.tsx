/**
 * TaskFlow — Bookmark Block Component (Link Preview Card)
 */

import { useCallback, useState } from 'react';
import type { KbBlock } from '@shared/ipc/types';

interface BookmarkBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function BookmarkBlock({
  block,
  onUpdate,
  onDelete,
}: BookmarkBlockProps) {
  const [editing, setEditing] = useState(!block.content?.url);
  const [url, setUrl] = useState(block.content?.url || '');
  const [title, setTitle] = useState(block.content?.title || '');
  const [desc, setDesc] = useState(block.content?.desc || '');

  const handleSave = useCallback(() => {
    setEditing(false);
    onUpdate(block.id, {
      url: url.trim(),
      title: title.trim() || url.trim(),
      desc: desc.trim(),
    });
  }, [block.id, url, title, desc, onUpdate]);

  const handleCancel = useCallback(() => {
    if (!block.content?.url) {
      onDelete(block.id);
    } else {
      setEditing(false);
      setUrl(block.content?.url || '');
      setTitle(block.content?.title || '');
      setDesc(block.content?.desc || '');
    }
  }, [block, onDelete]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey && editing) {
        e.preventDefault();
        handleSave();
      }
      if (e.key === 'Escape' && editing) {
        handleCancel();
      }
      if (e.key === 'Backspace' && !editing) {
        e.preventDefault();
        onDelete(block.id);
      }
    },
    [editing, handleSave, handleCancel, block.id, onDelete]
  );

  // Extract domain from URL for display
  const getDomain = (u: string) => {
    try {
      return new URL(u).hostname;
    } catch {
      return '';
    }
  };

  // Editing state
  if (editing || !block.content?.url) {
    return (
      <div
        style={{
          margin: '8px 0',
          padding: 12,
          border: '1px dashed #d9d9d9',
          borderRadius: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
        onKeyDown={handleKeyDown}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="网页 URL..."
            style={{
              flex: 1,
              padding: '6px 10px',
              border: '1px solid #d9d9d9',
              borderRadius: 4,
              fontSize: 14,
              outline: 'none',
            }}
            onFocus={(e) => e.target.select()}
          />
          <button
            onClick={handleSave}
            disabled={!url.trim()}
            style={{
              padding: '6px 14px',
              background: url.trim() ? '#1677ff' : '#f0f0f0',
              color: url.trim() ? '#fff' : '#bfbfbf',
              border: 'none',
              borderRadius: 4,
              cursor: url.trim() ? 'pointer' : 'default',
              fontSize: 13,
            }}
          >
            保存
          </button>
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="标题 (可选)"
          style={{
            padding: '6px 10px',
            border: '1px solid #d9d9d9',
            borderRadius: 4,
            fontSize: 14,
            outline: 'none',
          }}
        />
        <input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="描述 (可选)"
          style={{
            padding: '6px 10px',
            border: '1px solid #d9d9d9',
            borderRadius: 4,
            fontSize: 14,
            outline: 'none',
          }}
        />
      </div>
    );
  }

  // Display state — card preview
  return (
    <div
      style={{
        margin: '8px 0',
        border: '1px solid #e8e8e8',
        borderRadius: 8,
        overflow: 'hidden',
        cursor: 'pointer',
        transition: 'box-shadow 0.15s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.08)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'none';
      }}
      onClick={() => setEditing(true)}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      title="点击编辑"
    >
      <div style={{ display: 'flex', padding: 12, gap: 12, alignItems: 'center' }}>
        {/* Favicon / link icon */}
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 8,
            background: '#f0f5ff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            flexShrink: 0,
          }}
        >
          {block.content?.favicon ? (
            <img
              src={block.content.favicon}
              alt=""
              style={{ width: 20, height: 20 }}
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            '🔗'
          )}
        </div>

        {/* Title + description */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 14,
              fontWeight: 600,
              color: '#1677ff',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              marginBottom: 2,
            }}
          >
            {block.content?.title || block.content?.url}
          </div>
          {block.content?.desc && (
            <div
              style={{
                fontSize: 12,
                color: '#8c8c8c',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                marginBottom: 2,
              }}
            >
              {block.content.desc}
            </div>
          )}
          <div style={{ fontSize: 11, color: '#bfbfbf' }}>
            {getDomain(block.content?.url)}
          </div>
        </div>

        {/* Open link arrow */}
        <span
          style={{ fontSize: 14, color: '#bfbfbf', flexShrink: 0 }}
          onClick={(e) => {
            e.stopPropagation();
            // Open in external browser via shell
            const { shell } = (window as any).require
              ? (window as any).require('electron')
              : null;
            if (shell) {
              shell.openExternal(block.content?.url);
            } else {
              window.open(block.content?.url, '_blank');
            }
          }}
          title="在浏览器中打开"
        >
          ↗
        </span>
      </div>
    </div>
  );
}
