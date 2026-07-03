/**
 * TaskFlow — Divider Block Component (static)
 */

import type { KbBlock } from '@shared/ipc/types';

interface DividerBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function DividerBlock({ onDelete }: DividerBlockProps) {
  return (
    <div
      style={{ padding: '12px 8px', cursor: 'pointer' }}
      onDoubleClick={onDelete as any}
      title="双击删除"
    >
      <hr
        style={{
          border: 'none',
          borderTop: '1px solid #e8e8e8',
          margin: 0,
        }}
      />
    </div>
  );
}
