/**
 * TaskFlow — Code Block Component
 */

import { useRef, useEffect, useCallback } from 'react';
import type { KbBlock } from '@shared/ipc/types';

interface CodeBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function CodeBlock({
  block,
  onUpdate,
}: CodeBlockProps) {
  const codeRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (codeRef.current) {
      codeRef.current.textContent = block.content?.code || '';
    }
  }, [block.id]);

  const handleBlur = useCallback(() => {
    if (codeRef.current) {
      const code = codeRef.current.textContent || '';
      onUpdate(block.id, { code, language: block.content?.language || 'plaintext' });
    }
  }, [block.id, block.content?.language, onUpdate]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      document.execCommand('insertText', false, '  ');
    }
  }, []);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  }, []);

  return (
    <div
      style={{
        background: '#f6f8fa',
        border: '1px solid #e8e8e8',
        borderRadius: 8,
        padding: '12px 16px',
        margin: '8px 0',
        fontFamily: "'SF Mono', 'Fira Code', 'Consolas', monospace",
        fontSize: 13,
        lineHeight: 1.6,
      }}
    >
      <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
        <code
          ref={codeRef}
          contentEditable
          suppressContentEditableWarning
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          style={{
            outline: 'none',
            color: '#24292e',
          }}
        />
      </pre>
    </div>
  );
}
