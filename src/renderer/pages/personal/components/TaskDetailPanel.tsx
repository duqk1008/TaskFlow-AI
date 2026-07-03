/**
 * TaskFlow — Task Detail Panel (right column)
 *
 * Displays and allows inline editing of a personal task's details:
 * title, priority, list, due date, time range, description, Markdown notes,
 * checklist, tags and metadata.
 */
import { useState, useEffect, memo } from 'react';
import {
  Card, Typography, Input, Button, Checkbox, Tag, Space, Select, DatePicker,
  TimePicker, Row, Col,
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, CloseOutlined, ClockCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { PRIORITY_COLORS } from '@shared/types/common';
import { PRIORITY_LABELS } from '../constants';
import { renderMarkdown } from '../utils/markdown';
import type { PersonalTask, ChecklistItem } from '../types';

const { Text } = Typography;

interface TaskDetailPanelProps {
  task: PersonalTask;
  checklist: ChecklistItem[];
  lists: string[];
  onToggleComplete: (t: PersonalTask) => void;
  onDelete: (id: string) => void;
  onSaveNotes: (t: PersonalTask, notes: string) => void;
  onToggleChecklist: (item: ChecklistItem) => void;
  onAddChecklistItem: () => void;
  onDeleteChecklist: (id: string) => void;
  newChecklistItem: string;
  onNewChecklistItemChange: (v: string) => void;
  onClose: () => void;
  onQuickUpdate: (field: string, value: any) => Promise<void>;
}

export const TaskDetailPanel = memo(function TaskDetailPanel({
  task, checklist, lists,
  onToggleComplete, onDelete, onSaveNotes,
  onToggleChecklist, onAddChecklistItem, onDeleteChecklist,
  newChecklistItem, onNewChecklistItemChange, onClose,
  onQuickUpdate,
}: TaskDetailPanelProps) {
  const [notesText, setNotesText] = useState(task.notes || '');
  const [notesPreview, setNotesPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [titleEditing, setTitleEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);

  useEffect(() => { setNotesText(task.notes || ''); setNotesPreview(false); }, [task.id]);
  useEffect(() => { setTitleDraft(task.title); setTitleEditing(false); }, [task.id]);

  const handleSave = async () => {
    setSaving(true);
    await onSaveNotes(task, notesText);
    setSaving(false);
  };

  const handleSaveTitle = async () => {
    if (titleDraft.trim() && titleDraft !== task.title) {
      await onQuickUpdate('title', titleDraft.trim());
    }
    setTitleEditing(false);
  };

  return (
    <div>
      {/* ======== Title bar (inline editable) ======== */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 12 }}>
        <Checkbox checked={task.isCompleted} onChange={() => onToggleComplete(task)} style={{ marginTop: 3 }} />
        <div style={{ flex: 1 }}>
          {titleEditing ? (
            <Input
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={handleSaveTitle}
              onPressEnter={handleSaveTitle}
              autoFocus
              size="small"
              style={{ fontWeight: 600, fontSize: 15 }}
            />
          ) : (
            <Text
              strong
              onClick={() => { setTitleDraft(task.title); setTitleEditing(true); }}
              style={{
                fontSize: 16, cursor: 'pointer', display: 'block',
                textDecoration: task.isCompleted ? 'line-through' : 'none',
                lineHeight: 1.4, padding: '2px 4px', borderRadius: 4,
              }}
              onMouseEnter={(e) => (e.currentTarget as HTMLElement).style.background = '#f5f5f5'}
              onMouseLeave={(e) => (e.currentTarget as HTMLElement).style.background = 'transparent'}
            >
              {task.title} ✏️
            </Text>
          )}
        </div>
        <Button type="text" size="small" danger icon={<DeleteOutlined />} onClick={() => onDelete(task.id)} />
        <Button type="text" size="small" icon={<CloseOutlined />} onClick={onClose} />
      </div>

      {/* ======== Editable status & meta row ======== */}
      <div style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {/* Status */}
        {task.isCompleted ? <Tag color="green">已完成</Tag> : <Tag color="processing">进行中</Tag>}

        {/* Priority (inline Select) */}
        <Select
          value={task.priority || 'P3'}
          size="small"
          style={{ width: 80 }}
          onChange={(val) => onQuickUpdate('priority', val)}
          options={Object.entries(PRIORITY_LABELS).map(([v, l]) => ({
            value: v, label: <span><span style={{ color: PRIORITY_COLORS[v], fontWeight: 600 }}>●</span> {l}</span>,
          }))}
        />

        {/* List name (inline Select) */}
        <Select
          value={task.listName || undefined}
          size="small"
          style={{ width: 90 }}
          placeholder="清单"
          allowClear
          onChange={(val) => onQuickUpdate('listName', val || null)}
          options={(lists.length > 0 ? lists : ['收集箱', '工作', '生活', '学习']).map(l => ({
            value: l, label: l,
          }))}
        />

        {/* Due date (inline DatePicker) */}
        <DatePicker
          size="small"
          value={task.dueDate ? dayjs(task.dueDate) : null}
          style={{ width: 120 }}
          placeholder="截止日期"
          onChange={(date) => onQuickUpdate('dueDate', date ? date.format('YYYY-MM-DD') : null)}
        />
      </div>

      {/* ======== Time pickers ======== */}
      <Card size="small" style={{ marginBottom: 8 }} styles={{ body: { padding: '6px 12px' } }}>
        <Space>
          <ClockCircleOutlined style={{ color: '#1677ff' }} />
          <TimePicker
            size="small"
            value={task.startTime ? dayjs(task.startTime, 'HH:mm') : null}
            format="HH:mm"
            style={{ width: 90 }}
            placeholder="开始"
            onChange={(t) => onQuickUpdate('startTime', t ? t.format('HH:mm') : null)}
          />
          <Text type="secondary">—</Text>
          <TimePicker
            size="small"
            value={task.endTime ? dayjs(task.endTime, 'HH:mm') : null}
            format="HH:mm"
            style={{ width: 90 }}
            placeholder="结束"
            onChange={(t) => onQuickUpdate('endTime', t ? t.format('HH:mm') : null)}
          />
          {task.dueDate && <Tag color={new Date(task.dueDate) < new Date() && !task.isCompleted ? 'red' : 'default'}>
            {task.dueDate.slice(0, 10)}
          </Tag>}
        </Space>
      </Card>

      {/* ======== Description ======== */}
      {task.description && (
        <Card size="small" style={{ marginBottom: 8 }} styles={{ body: { padding: '8px 12px' } }} title={<Text style={{ fontSize: 12 }}>描述</Text>}>
          <Text style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{task.description}</Text>
        </Card>
      )}

      {/* ======== Notes (Markdown, already editable) ======== */}
      <Card size="small" style={{ marginBottom: 8 }} styles={{ body: { padding: '8px 12px' } }}
        title={<Text style={{ fontSize: 12 }}>备注</Text>}
        extra={
          <Space size={4}>
            <Button type="link" size="small" onClick={() => setNotesPreview(!notesPreview)}>
              {notesPreview ? '编辑' : '预览'}
            </Button>
            <Button type="primary" size="small" loading={saving} onClick={handleSave}>保存</Button>
          </Space>
        }>
        {notesPreview ? (
          <div style={{ fontSize: 13, lineHeight: 1.6, minHeight: 60 }}
            dangerouslySetInnerHTML={{ __html: renderMarkdown(notesText) }} />
        ) : (
          <Input.TextArea
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            rows={4}
            placeholder="使用 Markdown 语法添加备注..."
            style={{ fontSize: 13 }}
          />
        )}
      </Card>

      {/* ======== Checklist ======== */}
      <Card size="small" style={{ marginBottom: 8 }} styles={{ body: { padding: '8px 12px' } }}
        title={<Text style={{ fontSize: 12 }}>子清单 ({checklist.filter(c => c.isCompleted).length}/{checklist.length})</Text>}>
        {checklist.length > 0 && (
          <ProgressMini checklist={checklist} />
        )}
        {checklist.map(item => (
          <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
            <Checkbox checked={!!item.isCompleted} onChange={() => onToggleChecklist(item)} />
            <span style={{
              textDecoration: item.isCompleted ? 'line-through' : 'none',
              color: item.isCompleted ? '#999' : 'var(--text-primary, #1f1f1f)', flex: 1, fontSize: 13,
            }}>{item.text}</span>
            <Button type="text" size="small" danger icon={<DeleteOutlined />}
              onClick={() => onDeleteChecklist(item.id)} />
          </div>
        ))}
        <Input size="small" placeholder="添加子清单项，回车确认"
          value={newChecklistItem}
          onChange={(e) => onNewChecklistItemChange(e.target.value)}
          onPressEnter={onAddChecklistItem}
          style={{ marginTop: 4 }}
          prefix={<PlusOutlined style={{ color: '#999', fontSize: 11 }} />}
        />
      </Card>

      {/* ======== Tags ======== */}
      {task.tags && task.tags.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          <Space size={[4, 4]}>
            {task.tags.map((tag: string) => <Tag key={tag} style={{ fontSize: 11 }}>{tag}</Tag>)}
          </Space>
        </div>
      )}

      {/* ======== Metadata ======== */}
      <Card size="small" styles={{ body: { padding: '8px 12px' } }}>
        <Row gutter={[8, 4]}>
          <Col span={12}>
            <div style={{ fontSize: 11, color: '#999' }}>创建时间</div>
            <Text style={{ fontSize: 12 }}>{task.createdAt ? new Date(task.createdAt).toLocaleString('zh-CN') : '-'}</Text>
          </Col>
          <Col span={12}>
            <div style={{ fontSize: 11, color: '#999' }}>关联项目任务</div>
            <Text style={{ fontSize: 12 }}>{task.relatedProjectTaskId || '无'}</Text>
          </Col>
        </Row>
      </Card>
    </div>
  );
});

/** Mini progress bar for checklist */
function ProgressMini({ checklist }: { checklist: ChecklistItem[] }) {
  const completed = checklist.filter(c => c.isCompleted).length;
  const percent = checklist.length > 0 ? Math.round(completed / checklist.length * 100) : 0;
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{
        height: 4, background: '#f0f0f0', borderRadius: 2, overflow: 'hidden',
      }}>
        <div style={{
          width: `${percent}%`, height: '100%',
          background: percent === 100 ? '#52c41a' : '#1677ff',
          borderRadius: 2, transition: 'width 0.3s',
        }} />
      </div>
      <Text style={{ fontSize: 11, color: '#999', display: 'block', textAlign: 'right' }}>
        {completed}/{checklist.length}
      </Text>
    </div>
  );
}
