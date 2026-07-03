/**
 * TaskFlow — Simple Table Block Component
 *
 * Inline editable table with add/delete row and column support.
 */

import { useRef, useEffect, useCallback, useState } from 'react';
import type { KbBlock } from '@shared/ipc/types';

interface SimpleTableBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
  onChangeType: (id: string, type: any) => void;
  onDelete: (id: string) => void;
  onSlashCommand: (id: string, rect: DOMRect) => void;
  isDragged: boolean;
}

export function SimpleTableBlock({
  block,
  onUpdate,
  onDelete,
}: SimpleTableBlockProps) {
  const tableRef = useRef<HTMLTableElement>(null);
  const [rows, setRows] = useState<string[][]>(
    block.content?.rows || [['', ''], ['', '']]
  );
  const [hoverPos, setHoverPos] = useState<{ type: 'col' | 'row'; index: number } | null>(null);

  const save = useCallback(() => {
    if (!tableRef.current) return;
    const newRows: string[][] = [];
    tableRef.current.querySelectorAll('tr').forEach((tr) => {
      const row: string[] = [];
      tr.querySelectorAll('td, th').forEach((cell) => {
        row.push(cell.textContent || '');
      });
      newRows.push(row);
    });
    setRows(newRows);
    onUpdate(block.id, { rows: newRows });
  }, [block.id, onUpdate]);

  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    table.innerHTML = '';

    const currentRows = block.content?.rows || [['', ''], ['', '']];

    currentRows.forEach((row: string[], ri: number) => {
      const tr = document.createElement('tr');
      row.forEach((cell: string, ci: number) => {
        const td = document.createElement(ri === 0 ? 'th' : 'td');
        td.contentEditable = 'true';
        td.textContent = cell;
        td.style.cssText = `
          border: 1px solid #e0e0e0;
          padding: 6px 10px;
          min-width: 80px;
          min-height: 28px;
          font-size: 14px;
          line-height: 1.5;
          outline: none;
          color: #1f1f1f;
          ${ri === 0 ? 'background: #fafafa; font-weight: 600;' : 'background: #fff;'}
        `;
        td.addEventListener('blur', () => save());
        td.addEventListener('keydown', (e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            const next = td.nextElementSibling || tr.nextElementSibling?.firstElementChild;
            if (next) (next as HTMLElement).focus();
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            const nextRow = tr.nextElementSibling?.children[ci] as HTMLElement;
            if (nextRow) nextRow.focus();
          }
        });
        tr.appendChild(td);
      });
      table.appendChild(tr);
    });

    setRows(currentRows);
  }, [block.id]);

  const addRow = (afterIndex: number) => {
    const colCount = rows[0]?.length || 2;
    const newRow = Array(colCount).fill('');
    const newRows = [...rows];
    newRows.splice(afterIndex + 1, 0, newRow);
    setRows(newRows);
    onUpdate(block.id, { rows: newRows });
  };

  const addCol = (afterIndex: number) => {
    const newRows = rows.map((row) => {
      const newRow = [...row];
      newRow.splice(afterIndex + 1, 0, '');
      return newRow;
    });
    setRows(newRows);
    onUpdate(block.id, { rows: newRows });
  };

  const deleteRow = (idx: number) => {
    if (rows.length <= 1) {
      onDelete(block.id);
      return;
    }
    const newRows = rows.filter((_, i) => i !== idx);
    setRows(newRows);
    onUpdate(block.id, { rows: newRows });
  };

  const deleteCol = (idx: number) => {
    const colCount = rows[0]?.length || 0;
    if (colCount <= 1) {
      onDelete(block.id);
      return;
    }
    const newRows = rows.map((row) => row.filter((_, i) => i !== idx));
    setRows(newRows);
    onUpdate(block.id, { rows: newRows });
  };

  const colCount = rows[0]?.length || 0;

  return (
    <div
      style={{ margin: '8px 0', position: 'relative' }}
      onMouseLeave={() => setHoverPos(null)}
    >
      {/* Column add/delete controls */}
      <div style={{ display: 'flex', marginLeft: 30 }}>
        {Array.from({ length: colCount }).map((_, ci) => (
          <div
            key={ci}
            style={{ minWidth: 80, padding: '0 10px', position: 'relative' }}
            onMouseEnter={() => setHoverPos({ type: 'col', index: ci })}
          >
            {hoverPos?.type === 'col' && hoverPos.index === ci && (
              <div
                style={{
                  position: 'absolute',
                  top: -22,
                  left: 0,
                  right: 0,
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 4,
                }}
              >
                <span
                  onClick={() => addCol(ci)}
                  style={{
                    cursor: 'pointer',
                    fontSize: 12,
                    color: '#1677ff',
                    background: '#e6f4ff',
                    borderRadius: 3,
                    padding: '1px 5px',
                  }}
                  title="在右侧添加列"
                >
                  +列
                </span>
                <span
                  onClick={() => deleteCol(ci)}
                  style={{
                    cursor: 'pointer',
                    fontSize: 12,
                    color: '#ff4d4f',
                    background: '#fff2f0',
                    borderRadius: 3,
                    padding: '1px 5px',
                  }}
                  title="删除此列"
                >
                  −列
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex' }}>
        {/* Row add/delete controls */}
        <div style={{ display: 'flex', flexDirection: 'column', marginRight: 4 }}>
          {Array.from({ length: rows.length }).map((_, ri) => (
            <div
              key={ri}
              style={{
                height: ri === 0 ? 37 : 35,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
              }}
              onMouseEnter={() => setHoverPos({ type: 'row', index: ri })}
            >
              {hoverPos?.type === 'row' && hoverPos.index === ri && (
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                  }}
                >
                  <span
                    onClick={() => addRow(ri)}
                    style={{
                      cursor: 'pointer',
                      fontSize: 11,
                      color: '#1677ff',
                      background: '#e6f4ff',
                      borderRadius: 3,
                      padding: '1px 4px',
                      whiteSpace: 'nowrap',
                    }}
                    title="在下方添加行"
                  >
                    +行
                  </span>
                  <span
                    onClick={() => deleteRow(ri)}
                    style={{
                      cursor: 'pointer',
                      fontSize: 11,
                      color: '#ff4d4f',
                      background: '#fff2f0',
                      borderRadius: 3,
                      padding: '1px 4px',
                      whiteSpace: 'nowrap',
                    }}
                    title="删除此行"
                  >
                    −行
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Table */}
        <table
          ref={tableRef}
          style={{
            borderCollapse: 'collapse',
            border: '1px solid #e0e0e0',
            borderRadius: 6,
            overflow: 'hidden',
            width: '100%',
          }}
        />
      </div>
    </div>
  );
}
