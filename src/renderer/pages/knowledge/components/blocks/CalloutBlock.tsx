/**
 * TaskFlow — Callout Block Component
 *
 * Styled callout boxes: info (blue), warning (orange), success (green), tip (purple).
 */

import { useRef, useEffect, useCallback, useState } from 'react';
import type { KbBlock } from '@shared/ipc/types';

type CalloutStyle = 'info' | 'warning' | 'success' | 'tip';

interface CalloutBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

const CALLOUT_CONFIG: Record<CalloutStyle, {
  icon: string;
  bg: string;
  border: string;
  color: string;
  label: string;
}> = {
  info:    { icon: 'ℹ️', bg: '#e6f4ff', border: '#1677ff', color: '#0958d9', label: '信息' },
  warning: { icon: '⚠️', bg: '#fff7e6', border: '#fa8c16', color: '#ad4e00', label: '警告' },
  success: { icon: '✅', bg: '#f6ffed', border: '#52c41a', color: '#237804', label: '成功' },
  tip:     { icon: '💡', bg: '#f9f0ff', border: '#722ed1', color: '#531dab', label: '提示' },
};

export function CalloutBlock({
  block,
  onUpdate,
  onDelete,
  onSlashCommand,
}: CalloutBlockProps) {
  const divRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CalloutStyle>(
    (block.content?.style as CalloutStyle) || 'info'
  );
  const [showStylePicker, setShowStylePicker] = useState(false);

  useEffect(() => {
    if (divRef.current) {
      divRef.current.innerHTML = block.content?.text || '';
    }
  }, [block.id]);

  const handleBlur = useCallback(() => {
    if (divRef.current) {
      const text = divRef.current.innerHTML;
      onUpdate(block.id, { text, style });
    }
  }, [block.id, style, onUpdate]);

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

  const changeStyle = (s: CalloutStyle) => {
    setStyle(s);
    setShowStylePicker(false);
    if (divRef.current) {
      onUpdate(block.id, { text: divRef.current.innerHTML, style: s });
    }
  };

  const cfg = CALLOUT_CONFIG[style];

  return (
    <div
      style={{
        margin: '8px 0',
        padding: '10px 16px',
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderLeft: `4px solid ${cfg.border}`,
        borderRadius: '0 6px 6px 0',
        position: 'relative',
      }}
      onMouseEnter={() => setShowStylePicker(true)}
      onMouseLeave={() => setShowStylePicker(false)}
    >
      {/* Style picker */}
      {showStylePicker && (
        <div
          style={{
            position: 'absolute',
            top: -8,
            right: 8,
            display: 'flex',
            gap: 4,
            background: '#fff',
            border: '1px solid #e8e8e8',
            borderRadius: 6,
            padding: '4px 8px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
            zIndex: 10,
          }}
        >
          {(Object.keys(CALLOUT_CONFIG) as CalloutStyle[]).map((key) => (
            <span
              key={key}
              onClick={() => changeStyle(key)}
              title={CALLOUT_CONFIG[key].label}
              style={{
                cursor: 'pointer',
                width: 24,
                height: 24,
                borderRadius: 4,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
                background: style === key ? '#f0f0f0' : 'transparent',
                border: style === key ? '1px solid #d9d9d9' : '1px solid transparent',
              }}
            >
              {CALLOUT_CONFIG[key].icon}
            </span>
          ))}
        </div>
      )}

      {/* Icon + content */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <span style={{ fontSize: 18, lineHeight: '28px', flexShrink: 0, marginTop: 1 }}>
          {cfg.icon}
        </span>
        <div
          ref={divRef}
          contentEditable
          suppressContentEditableWarning
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          style={{
            flex: 1,
            minHeight: 24,
            fontSize: 15,
            lineHeight: 1.7,
            color: cfg.color,
            outline: 'none',
          }}
          data-placeholder="输入提示内容..."
        />
      </div>
    </div>
  );
}
