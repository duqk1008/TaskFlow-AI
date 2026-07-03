/**
 * TaskFlow — Database Block Component
 *
 * Embedded multi-dimensional database with Table and Kanban views.
 * Full inline editing, column management, and row operations.
 */

import { useEffect, useState, useCallback } from 'react';
import {
  Table, Button, Segmented, Modal, Input, Select, DatePicker,
  Checkbox, InputNumber, Space, message, Popconfirm, Tag,
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, EditOutlined, TableOutlined,
  AppstoreOutlined, ColumnHeightOutlined,
} from '@ant-design/icons';
import { ipc } from '../../../../ipc';
import type { KbBlock, KbDatabase, KbRecord } from '@shared/ipc/types';
import { DbKanbanView } from './DbKanbanView';
import dayjs from 'dayjs';

interface DbColumnDef {
  key: string;
  name: string;
  type: 'text' | 'number' | 'select' | 'date' | 'checkbox';
  options?: string[];
  width?: number;
}

interface DatabaseBlockProps {
  block: KbBlock;
  onUpdate: (id: string, content: Record<string, any>) => void;
}

export function DatabaseBlock({ block, onUpdate }: DatabaseBlockProps) {
  const [dbDef, setDbDef] = useState<KbDatabase | null>(null);
  const [records, setRecords] = useState<KbRecord[]>([]);
  const [columns, setColumns] = useState<DbColumnDef[]>([]);
  const [viewType, setViewType] = useState<'table' | 'kanban'>('table');
  const [loading, setLoading] = useState(true);
  const [colModalOpen, setColModalOpen] = useState(false);
  const [editingCol, setEditingCol] = useState<DbColumnDef | null>(null);

  // Initialize or load database
  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const dbId = block.content?.databaseId;

        if (dbId) {
          // Load existing database
          const dbResult = await ipc.invoke('kb:getDatabase', dbId);
          if (dbResult.success && dbResult.data) {
            setDbDef(dbResult.data);
            const parsedSchema = parseSchema(dbResult.data.schema);
            setColumns(parsedSchema);
            setViewType((dbResult.data.viewType as 'table' | 'kanban') || 'table');

            const recordsResult = await ipc.invoke('kb:listRecords', dbId);
            if (recordsResult.success && recordsResult.data) {
              setRecords(recordsResult.data);
            }
          }
        } else {
          // Create new database
          const defaultSchema = JSON.stringify([
            { key: 'col-1', name: '名称', type: 'text' as const },
            { key: 'col-2', name: '状态', type: 'select' as const, options: ['待办', '进行中', '已完成'] },
          ]);
          const result = await ipc.invoke('kb:createDatabase', block.pageId, {
            schema: defaultSchema,
          });
          if (result.success && result.data) {
            setDbDef(result.data);
            setColumns(parseSchema(result.data.schema));
            onUpdate(block.id, { databaseId: result.data.id });
          }
        }
      } catch (e: any) {
        message.error(e.message || '加载数据库失败');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [block.id]);

  const parseSchema = (schemaStr: string): DbColumnDef[] => {
    try {
      return JSON.parse(schemaStr);
    } catch {
      return [];
    }
  };

  // Update column schema
  const updateSchema = useCallback(
    async (newColumns: DbColumnDef[]) => {
      if (!dbDef) return;
      setColumns(newColumns);
      const schemaStr = JSON.stringify(newColumns);
      const result = await ipc.invoke('kb:updateDatabase', dbDef.id, {
        schema: schemaStr,
      } as any);
      if (!result.success) {
        message.error('更新列定义失败');
      }
    },
    [dbDef]
  );

  // Switch view type
  const handleViewChange = useCallback(
    async (val: string) => {
      setViewType(val as 'table' | 'kanban');
      if (dbDef) {
        await ipc.invoke('kb:updateDatabase', dbDef.id, {
          viewType: val,
        } as any);
      }
    },
    [dbDef]
  );

  // Add column
  const handleAddColumn = () => {
    const newCol: DbColumnDef = {
      key: `col-${Date.now()}`,
      name: '新列',
      type: 'text',
    };
    setEditingCol(newCol);
    setColModalOpen(true);
  };

  // Save column edit
  const handleSaveColumn = async () => {
    if (!editingCol || !editingCol.name.trim()) {
      message.warning('请输入列名称');
      return;
    }
    const existing = columns.find((c) => c.key === editingCol.key);
    let newColumns: DbColumnDef[];
    if (existing) {
      newColumns = columns.map((c) => (c.key === editingCol.key ? editingCol : c));
    } else {
      newColumns = [...columns, editingCol];
    }
    await updateSchema(newColumns);
    setColModalOpen(false);
    setEditingCol(null);
    message.success(existing ? '列已更新' : '列已添加');
  };

  // Delete column
  const handleDeleteColumn = async (colKey: string) => {
    const newColumns = columns.filter((c) => c.key !== colKey);
    await updateSchema(newColumns);

    // Also remove this key from all records
    const updatedRecords = records.map((r) => {
      const newData = { ...r.data };
      delete newData[colKey];
      return r;
    });
    setRecords(updatedRecords);
    for (const rec of updatedRecords) {
      await ipc.invoke('kb:updateRecord', rec.id, rec.data).catch(() => {});
    }
    message.success('列已删除');
  };

  // Add row
  const handleAddRow = async () => {
    if (!dbDef) return;
    const row: Record<string, any> = {};
    for (const col of columns) {
      row[col.key] = col.type === 'checkbox' ? false : '';
    }
    const result = await ipc.invoke('kb:createRecord', dbDef.id, row);
    if (result.success && result.data) {
      setRecords([...records, result.data]);
    } else {
      message.error('添加行失败');
    }
  };

  // Delete row
  const handleDeleteRow = async (recordId: string) => {
    const result = await ipc.invoke('kb:deleteRecord', recordId);
    if (result.success) {
      setRecords(records.filter((r) => r.id !== recordId));
    } else {
      message.error('删除行失败');
    }
  };

  // Update cell
  const handleCellUpdate = async (recordId: string, colKey: string, value: any) => {
    const updated = records.map((r) => {
      if (r.id === recordId) {
        return { ...r, data: { ...r.data, [colKey]: value } };
      }
      return r;
    });
    setRecords(updated);
    await ipc.invoke('kb:updateRecord', recordId, { [colKey]: value }).catch(() => {});
  };

  // Build Ant Design Table columns
  const tableColumns = columns.map((col) => ({
    title: (
      <Space size={4}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>{col.name}</span>
        <Tag style={{ fontSize: 9, margin: 0 }}>{col.type}</Tag>
      </Space>
    ),
    dataIndex: col.key,
    key: col.key,
    width: col.width || 150,
    render: (_: any, record: KbRecord) => (
      <EditableCell
        value={record.data?.[col.key]}
        colType={col.type}
        options={col.options}
        onChange={(val) => handleCellUpdate(record.id, col.key, val)}
      />
    ),
  }));

  // Add actions column
  tableColumns.push({
    title: '',
    key: 'actions',
    width: 60,
    fixed: 'right' as const,
    render: (_: any, record: KbRecord) => (
      <Popconfirm
        title="确认删除此行？"
        onConfirm={() => handleDeleteRow(record.id)}
        okText="删除"
        cancelText="取消"
      >
        <Button type="text" size="small" icon={<DeleteOutlined />} danger />
      </Popconfirm>
    ),
  });

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 24, color: '#8c8c8c' }}>加载数据库...</div>;
  }

  return (
    <div
      style={{
        border: '1px solid #e8e8e8',
        borderRadius: 8,
        background: '#fff',
        margin: '8px 0',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 16px',
          borderBottom: '1px solid #f0f0f0',
          background: '#fafafa',
        }}
      >
        <Space>
          <ColumnHeightOutlined style={{ color: '#8c8c8c' }} />
          <span style={{ fontWeight: 500, fontSize: 13 }}>
            {dbDef?.name || '未命名数据库'}
          </span>
        </Space>

        <Space size={8}>
          <Segmented
            size="small"
            value={viewType}
            onChange={handleViewChange}
            options={[
              { value: 'table', icon: <TableOutlined /> },
              { value: 'kanban', icon: <AppstoreOutlined /> },
            ]}
          />

          <Button size="small" icon={<EditOutlined />} onClick={handleAddColumn}>
            管理列
          </Button>
          <Button size="small" type="primary" icon={<PlusOutlined />} onClick={handleAddRow}>
            添加行
          </Button>
        </Space>
      </div>

      {/* Content */}
      {viewType === 'table' ? (
        <div style={{ padding: 0, overflow: 'auto' }}>
          <Table
            dataSource={records}
            columns={tableColumns}
            rowKey="id"
            pagination={false}
            size="small"
            scroll={{ x: 'max-content' }}
            locale={{ emptyText: '暂无数据' }}
            style={{ fontSize: 13 }}
          />
        </div>
      ) : (
        <DbKanbanView
          records={records}
          columns={columns}
          onUpdate={handleCellUpdate}
          onDelete={handleDeleteRow}
          onAdd={handleAddRow}
        />
      )}

      {/* Column management modal */}
      <Modal
        title={editingCol?.key && columns.find((c) => c.key === editingCol.key) ? '编辑列' : '添加列'}
        open={colModalOpen}
        onOk={handleSaveColumn}
        onCancel={() => {
          setColModalOpen(false);
          setEditingCol(null);
        }}
        okText="确认"
        cancelText="取消"
        width={400}
      >
        {editingCol && (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            <div>
              <div style={{ marginBottom: 4, fontSize: 12, color: '#8c8c8c' }}>列名称</div>
              <Input
                value={editingCol.name}
                onChange={(e) => setEditingCol({ ...editingCol, name: e.target.value })}
                placeholder="列名称"
              />
            </div>
            <div>
              <div style={{ marginBottom: 4, fontSize: 12, color: '#8c8c8c' }}>列类型</div>
              <Select
                value={editingCol.type}
                onChange={(val) => setEditingCol({ ...editingCol, type: val as DbColumnDef['type'] })}
                style={{ width: '100%' }}
                options={[
                  { value: 'text', label: '文本' },
                  { value: 'number', label: '数字' },
                  { value: 'select', label: '选择' },
                  { value: 'date', label: '日期' },
                  { value: 'checkbox', label: '复选框' },
                ]}
              />
            </div>
            {editingCol.type === 'select' && (
              <div>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#8c8c8c' }}>选项（每行一个）</div>
                <Input.TextArea
                  value={(editingCol.options || []).join('\n')}
                  onChange={(e) =>
                    setEditingCol({
                      ...editingCol,
                      options: e.target.value.split('\n').filter(Boolean),
                    })
                  }
                  placeholder="选项1&#10;选项2&#10;选项3"
                  rows={3}
                />
              </div>
            )}
            {columns.find((c) => c.key === editingCol.key) && (
              <Button
                danger
                size="small"
                icon={<DeleteOutlined />}
                onClick={() => {
                  handleDeleteColumn(editingCol.key);
                  setColModalOpen(false);
                  setEditingCol(null);
                }}
              >
                删除此列
              </Button>
            )}
          </Space>
        )}
      </Modal>
    </div>
  );
}

// ============================================================
// Editable Cell Component
// ============================================================

interface EditableCellProps {
  value: any;
  colType: string;
  options?: string[];
  onChange: (value: any) => void;
}

function EditableCell({ value, colType, options, onChange }: EditableCellProps) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(value);

  const handleStartEdit = () => {
    if (colType === 'checkbox') {
      onChange(!value);
      return;
    }
    setEditing(true);
    setEditValue(value);
  };

  const handleFinishEdit = () => {
    setEditing(false);
    if (editValue !== value) {
      onChange(editValue);
    }
  };

  if (colType === 'checkbox') {
    return (
      <Checkbox checked={!!value} onChange={() => onChange(!value)} />
    );
  }

  if (!editing) {
    return (
      <div
        onClick={handleStartEdit}
        style={{
          minHeight: 28,
          padding: '4px 8px',
          cursor: 'text',
          fontSize: 13,
          color: value ? 'var(--text-primary, #1f1f1f)' : '#bfbfbf',
          borderRadius: 4,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = '#f5f5f5';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
        }}
      >
        {renderCellValue(value, colType, options)}
      </div>
    );
  }

  switch (colType) {
    case 'number':
      return (
        <InputNumber
          value={editValue || 0}
          onChange={(val) => setEditValue(val)}
          onBlur={handleFinishEdit}
          onPressEnter={handleFinishEdit}
          autoFocus
          size="small"
          style={{ width: '100%' }}
        />
      );
    case 'select':
      return (
        <Select
          value={editValue || undefined}
          onChange={(val) => {
            onChange(val);
            setEditing(false);
          }}
          onBlur={() => setEditing(false)}
          autoFocus
          size="small"
          style={{ width: '100%' }}
          options={(options || []).map((o) => ({ value: o, label: o }))}
        />
      );
    case 'date':
      return (
        <DatePicker
          value={editValue ? dayjs(editValue) : null}
          onChange={(date) => {
            onChange(date ? date.format('YYYY-MM-DD') : '');
            setEditing(false);
          }}
          onBlur={() => setEditing(false)}
          autoFocus
          size="small"
          style={{ width: '100%' }}
        />
      );
    default:
      return (
        <Input
          value={editValue || ''}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={handleFinishEdit}
          onPressEnter={handleFinishEdit}
          autoFocus
          size="small"
          variant="borderless"
        />
      );
  }
}

function renderCellValue(value: any, type: string, options?: string[]): React.ReactNode {
  if (value === undefined || value === null || value === '') {
    return <span style={{ color: '#bfbfbf' }}>空</span>;
  }

  switch (type) {
    case 'select':
      return <Tag color="blue">{value}</Tag>;
    case 'date':
      return <span style={{ fontSize: 12 }}>{value}</span>;
    case 'number':
      return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</span>;
    default:
      return <span>{String(value)}</span>;
  }
}
