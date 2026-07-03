/**
 * TaskFlow — Image Block Component
 *
 * Embed images via URL. Click to edit src/alt/caption.
 */

import { useCallback, useState } from 'react';
import type { KbBlock } from '@shared/ipc/types';

declare global {
  interface Window {
    electronAPI?: {
      invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
    };
  }
}

interface ImageBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function ImageBlock({
  block,
  onUpdate,
  onDelete,
}: ImageBlockProps) {
  const [editing, setEditing] = useState(!block.content?.src);
  const [src, setSrc] = useState(block.content?.src || '');
  const [alt, setAlt] = useState(block.content?.alt || '');
  const [caption, setCaption] = useState(block.content?.caption || '');
  const [loadError, setLoadError] = useState(false);

  const handleSave = useCallback(() => {
    setEditing(false);
    setLoadError(false);
    onUpdate(block.id, {
      src: src.trim(),
      alt: alt.trim(),
      caption: caption.trim(),
    });
  }, [block.id, src, alt, caption, onUpdate]);

  const handleCancel = useCallback(() => {
    if (!block.content?.src) {
      onDelete(block.id);
    } else {
      setEditing(false);
      setSrc(block.content?.src || '');
      setAlt(block.content?.alt || '');
      setCaption(block.content?.caption || '');
      setLoadError(false);
    }
  }, [block, onDelete]);

  const handleUpload = useCallback(async () => {
    try {
      const filePath = await window.electronAPI?.invoke('app:selectImageFile') as string | null;
      if (!filePath) return;
      // Read the image file and get a base64 data URL
      const dataUrl = await window.electronAPI?.invoke('app:readImageFile', filePath) as string | null;
      if (dataUrl) {
        setSrc(dataUrl);
        // If alt is empty, derive from filename
        if (!alt.trim()) {
          const name = filePath.split(/[/\\]/).pop() || 'image';
          setAlt(name.replace(/\.[^.]+$/, ''));
        }
        // Auto-save after a short delay to let state settle
        setTimeout(() => {
          onUpdate(block.id, {
            src: dataUrl,
            alt: alt.trim() || filePath.split(/[/\\]/).pop()?.replace(/\.[^.]+$/, '') || 'image',
            caption: caption.trim(),
          });
        }, 100);
      }
    } catch (e: any) {
      console.error('Failed to upload image:', e);
    }
  }, [block.id, alt, caption, onUpdate]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSave();
      }
      if (e.key === 'Escape') {
        handleCancel();
      }
      if (e.key === 'Backspace' && !editing) {
        e.preventDefault();
        onDelete(block.id);
      }
    },
    [editing, handleSave, handleCancel, block.id, onDelete]
  );

  // Editing state — show URL/alt/caption inputs
  if (editing || !block.content?.src) {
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
            value={src}
            onChange={(e) => setSrc(e.target.value)}
            placeholder="图片 URL 或点击「上传」选择本地文件..."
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
            onClick={handleUpload}
            title="从本地上传图片"
            style={{
              padding: '6px 14px',
              background: '#1677ff',
              color: '#fff',
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 13,
              whiteSpace: 'nowrap',
            }}
          >
            📁 上传
          </button>
          <button
            onClick={handleSave}
            disabled={!src.trim()}
            style={{
              padding: '6px 14px',
              background: src.trim() ? '#1677ff' : '#f0f0f0',
              color: src.trim() ? '#fff' : '#bfbfbf',
              border: 'none',
              borderRadius: 4,
              cursor: src.trim() ? 'pointer' : 'default',
              fontSize: 13,
            }}
          >
            嵌入
          </button>
        </div>
        <input
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          placeholder="替代文本 (可选)"
          style={{
            padding: '6px 10px',
            border: '1px solid #d9d9d9',
            borderRadius: 4,
            fontSize: 14,
            outline: 'none',
          }}
        />
        <input
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="图片说明 (可选)"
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

  // Display state — show image
  return (
    <div
      style={{ margin: '12px 0', textAlign: 'center' }}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      {loadError ? (
        <div
          style={{
            padding: 40,
            border: '1px dashed #ff4d4f',
            borderRadius: 8,
            color: '#ff4d4f',
            cursor: 'pointer',
            fontSize: 14,
            background: '#fff2f0',
          }}
          onClick={() => setEditing(true)}
        >
          图片加载失败 — 点击重新设置 URL
        </div>
      ) : (
        <img
          src={block.content?.src}
          alt={block.content?.alt || ''}
          onError={() => setLoadError(true)}
          onClick={() => setEditing(true)}
          style={{
            maxWidth: '100%',
            maxHeight: 480,
            borderRadius: 6,
            cursor: 'pointer',
            border: '1px solid #f0f0f0',
          }}
          title="点击编辑"
        />
      )}
      {(block.content?.caption || block.content?.alt) && (
        <div
          style={{
            marginTop: 6,
            fontSize: 13,
            color: '#8c8c8c',
            fontStyle: 'italic',
          }}
        >
          {block.content?.caption || block.content?.alt}
        </div>
      )}
    </div>
  );
}
