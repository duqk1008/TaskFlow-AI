/**
 * TaskFlow — Database Kanban View
 *
 * Kanban board view for database records, grouped by a selected column.
 * Reuses FlowUs-style card design from KanbanBoardPage.
 */

import { useState, useMemo } from 'react';
import { Select, Button, Tag, Popconfirm, Empty } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import type { KbRecord } from '@shared/ipc/types';

interface DbColumnDef {
  key: string;
  name: string;
  type: string;
  options?: string[];
  width?: number;
}

interface DbKanbanViewProps {
  records: KbRecord[];
  columns: DbColumnDef[];
  onUpdate: (recordId: string, colKey: string, value: any) => void;
  onDelete: (recordId: string) => void;
  onAdd: () => void;
}

export function DbKanbanView({
  records,
  columns,
  onUpdate,
  onDelete,
  onAdd,
}: DbKanbanViewProps) {
  // Group-by column selector
  const [groupByCol, setGroupByCol] = useState<string>(
    columns.find((c) => c.type === 'select')?.key || columns[0]?.key || ''
  );

  const groupColumn = columns.find((c) => c.key === groupByCol);

  // Group records by the selected column
  const groupedRecords = useMemo(() => {
    const groups: Record<string, KbRecord[]> = {};

    if (!groupByCol) {
      groups['全部'] = [...records];
      return groups;
    }

    for (const rec of records) {
      const val = rec.data?.[groupByCol] || '未分组';
      if (!groups[val]) groups[val] = [];
      groups[val].push(rec);
    }

    return groups;
  }, [records, groupByCol]);

  // Available columns for grouping (select or text types preferred)
  const groupableColumns = columns.filter(
    (c) => c.type === 'select' || c.type === 'text'
  );

  // Get display value for a record
  const getDisplayTitle = (record: KbRecord): string => {
    // Use the first text column as title
    const titleCol = columns.find((c) => c.type === 'text' && c.key !== groupByCol);
    if (titleCol) return record.data?.[titleCol.key] || '未命名';
    return record.data?.[columns[0]?.key] || '未命名';
  };

  return (
    <div style={{ padding: 16 }}>
      {/* Controls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 12, color: '#8c8c8c' }}>分组依据:</span>
          <Select
            size="small"
            value={groupByCol}
            onChange={setGroupByCol}
            style={{ width: 150 }}
            options={groupableColumns.map((c) => ({
              value: c.key,
              label: c.name,
            }))}
          />
        </div>

        <Button size="small" type="primary" icon={<PlusOutlined />} onClick={onAdd}>
          添加卡片
        </Button>
      </div>

      {/* Board */}
      <div
        style={{
          display: 'flex',
          gap: 16,
          overflow: 'auto',
          paddingBottom: 8,
          minHeight: 200,
        }}
      >
        {Object.entries(groupedRecords).map(([groupName, groupRecords]) => (
          <div
            key={groupName}
            className="kanban-column"
            style={{
              flex: '0 0 260px',
              background: '#f5f5f5',
              borderRadius: 10,
              padding: '8px 8px 12px',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: 400,
            }}
          >
            {/* Column header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '4px 8px',
                marginBottom: 8,
              }}
            >
              <span style={{ fontWeight: 600, fontSize: 13 }}>
                {groupName}
                <span style={{ marginLeft: 6, color: '#8c8c8c', fontWeight: 400, fontSize: 12 }}>
                  {groupRecords.length}
                </span>
              </span>
            </div>

            {/* Cards */}
            <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {groupRecords.length === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="暂无数据"
                  style={{ margin: '20px 0' }}
                />
              ) : (
                groupRecords.map((record) => (
                  <div
                    key={record.id}
                    className="kanban-card"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', record.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    style={{
                      background: '#fff',
                      borderRadius: 8,
                      padding: '10px 12px',
                      borderLeft: '3px solid #1677ff',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-2px)';
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = '0 1px 2px rgba(0,0,0,0.06)';
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ fontWeight: 500, fontSize: 13, marginBottom: 4, flex: 1 }}>
                        {getDisplayTitle(record)}
                      </div>
                      <Popconfirm
                        title="删除此卡片？"
                        onConfirm={() => onDelete(record.id)}
                        okText="删除"
                        cancelText="取消"
                      >
                        <DeleteOutlined
                          style={{ fontSize: 11, color: '#d9d9d9', cursor: 'pointer' }}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </Popconfirm>
                    </div>

                    {/* Additional fields shown as tags */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                      {columns
                        .filter(
                          (c) =>
                            c.key !== groupByCol &&
                            c.key !== columns[0]?.key &&
                            record.data?.[c.key] &&
                            record.data[c.key] !== ''
                        )
                        .slice(0, 3)
                        .map((col) => (
                          <Tag key={col.key} style={{ fontSize: 10, margin: 0 }} color="default">
                            {col.name}: {String(record.data[col.key])}
                          </Tag>
                        ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Add card button */}
            <div
              style={{ marginTop: 8, cursor: 'pointer', padding: '6px 8px', borderRadius: 6, color: '#8c8c8c', fontSize: 13 }}
              onClick={onAdd}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#e8e8e8'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <PlusOutlined style={{ marginRight: 4 }} />
              新建
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
