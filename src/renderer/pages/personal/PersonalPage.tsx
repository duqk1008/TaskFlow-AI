/**
 * TaskFlow — Personal Task Page
 *
 * Three-column layout:
 *   Left   (220px) — 清单分类
 *   Center (380px) — 任务列表 (日/周/月/时间轴/全部 视图)
 *   Right  (flex)  — 任务详情 (Markdown备注)
 */
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Card, Typography, Input, Button, List, Checkbox, Tag, Space, Select, DatePicker,
  Modal, Form, message, Empty, Divider, Progress, Pagination,
  Row, Col, Calendar, Badge, Segmented, Timeline, Skeleton,
} from 'antd';
import {
  PlusOutlined, StarFilled, DeleteOutlined, UnorderedListOutlined, FileTextOutlined,
} from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import weekday from 'dayjs/plugin/weekday';
import isoWeek from 'dayjs/plugin/isoWeek';
import { ipc } from '../../ipc';
import { useAuthStore } from '../../stores/auth.store';
import { ErrorBoundary } from '../../components/common/ErrorBoundary';
import { PRIORITY_COLORS } from '@shared/types/common';
import { PRIORITY_LABELS, VIEW_OPTIONS } from './constants';
import { CollapsibleStats } from './components/CollapsibleStats';
import { TaskDetailPanel } from './components/TaskDetailPanel';
import type { PersonalTask, ChecklistItem, PersonalTaskStats, ViewMode } from './types';

// ---- Dayjs plugins ----
dayjs.extend(isSameOrBefore);
dayjs.extend(isSameOrAfter);
dayjs.extend(weekday);
dayjs.extend(isoWeek);

const { Title, Text } = Typography;

// ============================================================
// Component
// ============================================================

export function PersonalPage() {
  const user = useAuthStore((s) => s.user);
  const [tasks, setTasks] = useState<PersonalTask[]>([]);
  const [lists, setLists] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [quickInput, setQuickInput] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [selectedList, setSelectedList] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<PersonalTask | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTask, setEditingTask] = useState<PersonalTask | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newChecklistItem, setNewChecklistItem] = useState('');
  const [stats, setStats] = useState<PersonalTaskStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [filterPriority, setFilterPriority] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string | null>(null);
  const [taskPage, setTaskPage] = useState(1);
  const [taskPageSize, setTaskPageSize] = useState(20);
  const [calendarDate, setCalendarDate] = useState<Dayjs>(dayjs());
  const [form] = Form.useForm();
  const [listModalOpen, setListModalOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // ---- Filtered tasks ----
  const filteredTasks = useMemo(() => {
    let result = [...tasks];
    if (selectedList) result = result.filter(t => (t.listName || '收集箱') === selectedList);
    if (searchText) result = result.filter(t => t.title.toLowerCase().includes(searchText.toLowerCase()));
    if (filterPriority) result = result.filter(t => t.priority === filterPriority);
    if (filterStatus === 'completed') result = result.filter(t => t.isCompleted);
    else if (filterStatus === 'active') result = result.filter(t => !t.isCompleted);
    return result;
  }, [tasks, selectedList, searchText, filterPriority, filterStatus]);

  // ---- Paginated tasks ----
  const paginatedTasks = useMemo(() => {
    const start = (taskPage - 1) * taskPageSize;
    return filteredTasks.slice(start, start + taskPageSize);
  }, [filteredTasks, taskPage, taskPageSize]);

  // ---- Task dates for current month (calendar view) ----
  const taskDates = useMemo(() => {
    const map = new Map<string, PersonalTask[]>();
    for (const t of tasks) {
      if (t.isCompleted) continue;
      // Use dueDate, or fallback to startTime (first 10 chars if datetime), or createdAt
      const d = (t.dueDate || '').slice(0, 10)
        || (t.startTime && t.startTime.length >= 10 ? t.startTime.slice(0, 10) : '')
        || (t.createdAt || '').slice(0, 10);
      if (d) {
        if (!map.has(d)) map.set(d, []);
        map.get(d)!.push(t);
      }
    }
    return map;
  }, [tasks]);

  // ---- Tasks for selected calendar date ----
  const calendarDayTasks = useMemo(() => {
    const dateStr = calendarDate.format('YYYY-MM-DD');
    return taskDates.get(dateStr) || [];
  }, [taskDates, calendarDate]);

  // ---- Views ----

  const listNamesSet = useMemo(() => {
    const names = [...new Set(lists.length > 0 ? lists : ['收集箱'])];
    return ['全部', ...names];
  }, [lists]);

  // Reset page on filter change
  useEffect(() => { setTaskPage(1); }, [viewMode, selectedList, searchText, filterPriority, filterStatus]);
  // Clear selected task on list change
  useEffect(() => { setSelectedTask(null); }, [selectedList]);

  // ---- Load data ----
  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const filters: any = { createdBy: user?.username || 'admin' };
      const result = await ipc.invoke('personal:list', filters);
      if (result.success && result.data) {
        setTasks((result.data || []) as PersonalTask[]);
      } else { setTasks([]); }

      const listsResult = await ipc.invoke('personal:lists', user?.username || 'admin');
      if (listsResult.success && listsResult.data) {
        setLists((listsResult.data || []) as string[]);
      }

      const statsResult = await ipc.invoke('personal:stats', user?.username || 'admin');
      if (statsResult.success && statsResult.data) {
        setStats(statsResult.data as PersonalTaskStats);
      }
    } catch (e: any) {
      console.error('[Personal] Load failed:', e);
      setError(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [user?.username]);

  useEffect(() => { loadTasks(); }, [loadTasks]);

  // ---- Quick add ----
  const handleQuickAdd = async () => {
    const title = quickInput.trim();
    if (!title) return;
    const prevInput = title;
    setQuickInput('');
    try {
      const result = await ipc.invoke('personal:create', {
        title: prevInput,
        createdBy: user?.username || 'admin',
        listName: selectedList || null,
      });
      if (result.success) {
        message.success('任务已添加');
        await loadTasks();
      } else {
        message.error(result.error || '添加失败');
        setQuickInput(prevInput);
      }
    } catch {
      message.error('添加失败，请重试');
      setQuickInput(prevInput);
    }
  };

  // ---- Selection helpers ----
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const toggleSelectAll = () => {
    if (selectedIds.size === filteredTasks.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTasks.map(t => t.id)));
    }
  };
  const clearSelection = () => setSelectedIds(new Set());

  // ---- Batch delete ----
  const handleBatchDelete = () => {
    if (selectedIds.size === 0) return;
    Modal.confirm({
      title: '批量删除确认',
      content: `确定要删除选中的 ${selectedIds.size} 个个人任务吗？此操作不可恢复。`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        const result = await ipc.invoke('personal:batchDelete', Array.from(selectedIds));
        if (result.success) {
          message.success(`成功删除 ${result.data?.deleted || 0} 个任务`);
          clearSelection();
          await loadTasks();
        } else {
          message.error(result.error || '批量删除失败');
        }
      },
    });
  };

  // ---- Toggle completion with celebration animation ----
  const handleToggleComplete = async (task: PersonalTask) => {
    const completing = !task.isCompleted;
    // Optimistic UI update for instant feedback
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, isCompleted: completing } : t));
    if (selectedTask?.id === task.id) setSelectedTask({ ...task, isCompleted: completing });
    const result = await ipc.invoke('personal:update', task.id, { isCompleted: completing });
    if (result.success) {
      await loadTasks();
      if (completing) {
        message.success({ content: `🎉 「${task.title}」已完成！`, duration: 2 });
      }
    } else {
      // Revert on failure
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, isCompleted: !completing } : t));
      message.error(result.error || '操作失败');
    }
  };

  // ---- Delete ----
  const handleDeleteTask = (taskId: string) => {
    Modal.confirm({
      title: '确认删除',
      content: '确定要删除这个任务吗？',
      onOk: async () => {
        const result = await ipc.invoke('personal:delete', taskId);
        if (result.success) { await loadTasks(); if (selectedTask?.id === taskId) setSelectedTask(null); message.success('已删除'); }
        else { message.error(result.error || '删除失败'); }
      },
    });
  };

  // ---- Create with full form ----
  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      const result = await ipc.invoke('personal:create', {
        title: values.title,
        description: values.description || null,
        listName: values.listName || null,
        priority: values.priority || null,
        dueDate: values.dueDate ? values.dueDate.format('YYYY-MM-DD') : null,
        startTime: values.startTime ? values.startTime.format('HH:mm') : null,
        endTime: values.endTime ? values.endTime.format('HH:mm') : null,
        notes: values.notes || null,
        tags: values.tags || [],
        createdBy: user?.username || 'admin',
      });
      if (result.success) {
        setShowCreateModal(false);
        form.resetFields();
        await loadTasks();
        message.success('任务已创建');
      } else { message.error(result.error || '创建失败'); }
    } catch (e: any) {
      if (e?.errorFields) return;
    }
  };

  // ---- Update ----
  const handleUpdate = async () => {
    if (!editingTask) return;
    try {
      const values = await form.validateFields();
      const result = await ipc.invoke('personal:update', editingTask.id, {
        title: values.title,
        description: values.description || null,
        listName: values.listName || null,
        priority: values.priority || null,
        dueDate: values.dueDate ? values.dueDate.format('YYYY-MM-DD') : null,
        startTime: values.startTime ? values.startTime.format('HH:mm') : null,
        endTime: values.endTime ? values.endTime.format('HH:mm') : null,
        notes: values.notes || null,
        tags: values.tags || [],
      });
      if (result.success) {
        setEditingTask(null);
        form.resetFields();
        await loadTasks();
        setSelectedTask(null);
        message.success('已更新');
      } else { message.error(result.error || '更新失败'); }
    } catch (e: any) {
      if (e?.errorFields) return;
    }
  };

  // ---- Save notes inline ----
  const handleSaveNotes = async (task: PersonalTask, notes: string) => {
    const result = await ipc.invoke('personal:update', task.id, { notes });
    if (result.success) {
      setTasks(tasks.map(t => t.id === task.id ? { ...t, notes } : t));
      setSelectedTask({ ...task, notes });
      message.success('备注已保存');
    } else { message.error(result.error || '保存失败'); }
  };

  // ---- Checklist ----
  const handleExpandTask = async (task: PersonalTask) => {
    if (expandedTaskId === task.id) { setExpandedTaskId(null); setChecklist([]); return; }
    setExpandedTaskId(task.id);
    try {
      const result = await ipc.invoke('checklist:list', task.id);
      setChecklist((result.success && result.data) ? (result.data as ChecklistItem[]) : []);
    } catch { setChecklist([]); }
  };

  const handleAddChecklistItem = async () => {
    if (!newChecklistItem.trim() || !expandedTaskId) return;
    const result = await ipc.invoke('checklist:add', { personalTaskId: expandedTaskId, text: newChecklistItem.trim() });
    if (result.success && result.data) {
      setChecklist([...checklist, result.data as ChecklistItem]);
      setNewChecklistItem('');
    } else { message.error(result.error || '添加失败'); }
  };

  const handleToggleChecklist = async (item: ChecklistItem) => {
    const result = await ipc.invoke('checklist:update', item.id, { isCompleted: !item.isCompleted });
    if (result.success && result.data) {
      setChecklist(checklist.map(c => c.id === item.id ? (result.data as ChecklistItem) : c));
    }
  };

  const handleDeleteChecklist = async (itemId: string) => {
    const result = await ipc.invoke('checklist:delete', itemId);
    if (result.success) setChecklist(checklist.filter(c => c.id !== itemId));
  };

  // ---- Open detail ----
  const openDetail = (task: PersonalTask) => {
    setSelectedTask(task);
    setExpandedTaskId(task.id);
    (async () => {
      try {
        const result = await ipc.invoke('checklist:list', task.id);
        setChecklist((result.success && result.data) ? (result.data as ChecklistItem[]) : []);
      } catch (e) {
        console.warn('[Personal] Failed to load checklist:', e);
        setChecklist([]);
      }
    })();
  };

  // ---- Stats ----
  const completedCount = tasks.filter(t => t.isCompleted).length;
  const totalCount = tasks.length;
  const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // ---- Helper ----
  const getPriorityColorBar = (p: string | null) => (!p || p === 'P3') ? '#f0f0f0' : PRIORITY_COLORS[p] || '#f0f0f0';
  const getDueLabel = (dueDate: string | null) => {
    if (!dueDate) return null;
    const d = dueDate.slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    if (d < today) return { text: d, color: 'red' };
    if (d === today) return { text: '今天', color: 'orange' };
    return { text: d, color: 'default' };
  };

  // ---- Calendar date cell render ----
  const dateCellRender = (date: Dayjs) => {
    const dateStr = date.format('YYYY-MM-DD');
    const dayTasks = taskDates.get(dateStr);
    if (!dayTasks || dayTasks.length === 0) return null;
    return (
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {dayTasks.slice(0, 3).map(t => (
          <li key={t.id} style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}
            onClick={() => openDetail(t)}>
            <Badge color={PRIORITY_COLORS[t.priority || 'P3']} />
            <span style={{ marginLeft: 4 }}>{t.title}</span>
          </li>
        ))}
        {dayTasks.length > 3 && <li style={{ fontSize: 11, color: '#999' }}>+{dayTasks.length - 3} 更多</li>}
      </ul>
    );
  };

  // ---- Open edit modal ----
  const openEditModal = (task: PersonalTask) => {
    setEditingTask(task);
    form.setFieldsValue({
      title: task.title,
      description: task.description,
      listName: task.listName,
      priority: task.priority,
      dueDate: task.dueDate ? dayjs(task.dueDate) : null,
      startTime: task.startTime ? dayjs(task.startTime, 'HH:mm') : null,
      endTime: task.endTime ? dayjs(task.endTime, 'HH:mm') : null,
      notes: task.notes,
      tags: task.tags || [],
    });
  };

  // ---- Quick update task field from detail panel ----
  const handleQuickUpdate = async (field: string, value: any) => {
    if (!selectedTask) return;
    const result = await ipc.invoke('personal:update', selectedTask.id, { [field]: value });
    if (result.success) {
      setSelectedTask({ ...selectedTask, [field]: value } as PersonalTask);
      setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, [field]: value } : t));
    } else { message.error(result.error || '更新失败'); }
  };

  // ============================================================
  // RENDER: View content (center panel)
  // ============================================================

  /** Day view — tasks grouped by time of day */
  const renderDayView = () => {
    const today = new Date().toISOString().slice(0, 10);
    const todayTasks = tasks.filter(t => {
      if (t.isCompleted) return false;
      const d = (t.dueDate || '').slice(0, 10);
      return d === today;
    });
    const morning = todayTasks.filter(t => t.startTime && t.startTime < '12:00');
    const afternoon = todayTasks.filter(t => t.startTime && t.startTime >= '12:00');
    const noTime = todayTasks.filter(t => !t.startTime);

    return (
      <div style={{ padding: '0 4px' }}>
        <Text strong style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>
          {dayjs().format('M月D日 dddd')} — {todayTasks.length} 项待办
        </Text>
        {morning.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <Text type="secondary" style={{ fontSize: 11 }}>上午</Text>
            {morning.map(t => renderTaskCardCompact(t))}
          </div>
        )}
        {afternoon.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <Text type="secondary" style={{ fontSize: 11 }}>下午</Text>
            {afternoon.map(t => renderTaskCardCompact(t))}
          </div>
        )}
        {noTime.map(t => renderTaskCardCompact(t))}
        {todayTasks.length === 0 && <Empty description="今日无待办任务" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
      </div>
    );
  };

  /** Week view — 7-day grid */
  const renderWeekView = () => {
    const today = dayjs();
    const startOfWeek = today.weekday(1); // Monday
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = startOfWeek.add(i, 'day');
      const dateStr = d.format('YYYY-MM-DD');
      const dayTasks = tasks.filter(t => {
        if (t.isCompleted) return false;
        return (t.dueDate || '').slice(0, 10) === dateStr;
      });
      const isToday = d.format('YYYY-MM-DD') === today.format('YYYY-MM-DD');
      days.push({ date: d, dateStr, tasks: dayTasks, isToday });
    }

    return (
      <div>
        <Text strong style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>
          {startOfWeek.format('M月D日')} — {startOfWeek.add(6, 'day').format('M月D日')}
        </Text>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
          {['一', '二', '三', '四', '五', '六', '日'].map(name => (
            <div key={name} style={{ textAlign: 'center', fontSize: 12, color: '#999', padding: '4px 0' }}>{name}</div>
          ))}
          {days.map(day => (
            <div key={day.dateStr} style={{
              minHeight: 80, borderRadius: 6, padding: 4,
              background: day.isToday ? 'var(--menu-selected-bg, #e6f4ff)' : 'var(--bg-card, #fff)',
              border: day.isToday ? '1px solid #1677ff' : '1px solid var(--border-color, #f0f0f0)',
            }}>
              <div style={{ fontSize: 11, fontWeight: day.isToday ? 600 : 400, color: day.isToday ? '#1677ff' : '#666', marginBottom: 4 }}>
                {day.date.format('D')}
              </div>
              {day.tasks.slice(0, 3).map(t => (
                <div key={t.id} onClick={() => openDetail(t)}
                  style={{ fontSize: 10, cursor: 'pointer', padding: '1px 2px', borderRadius: 3, marginBottom: 1, background: getPriorityColorBar(t.priority), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.title}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  };

  /** Month view — Ant Design Calendar */
  const renderMonthView = () => {
    return (
      <Calendar
        fullscreen={false}
        value={calendarDate}
        onChange={(date) => { setCalendarDate(date); }}
        dateCellRender={dateCellRender}
        style={{ background: 'var(--bg-card, #fff)', borderRadius: 8, padding: 8 }}
      />
    );
  };

  /** Timeline view — vertical timeline */
  const renderTimelineView = () => {
    const sorted = [...tasks].filter(t => !t.isCompleted && t.dueDate)
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    const today = new Date().toISOString().slice(0, 10);
    const items = sorted.map(t => {
      const overdue = (t.dueDate || '').slice(0, 10) < today;
      return {
        color: overdue ? 'red' : PRIORITY_COLORS[t.priority || 'P3'],
        children: (
          <div key={t.id} onClick={() => openDetail(t)} style={{ cursor: 'pointer' }}>
            <div style={{ fontWeight: 500, fontSize: 13 }}>{t.title}</div>
            <div style={{ fontSize: 11, color: '#999' }}>
              {(t.dueDate || '').slice(0, 10)} {overdue && <Tag color="red" style={{ fontSize: 10, marginLeft: 4 }}>已过期</Tag>}
            </div>
          </div>
        ),
      };
    });

    return (
      <div style={{ padding: '0 4px' }}>
        <Text strong style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>任务时间轴</Text>
        {items.length > 0 ? (
          <Timeline items={items} style={{ marginTop: 8 }} />
        ) : (
          <Empty description="暂无任务" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        )}
      </div>
    );
  };

  /** All view — standard list (original) */
  const renderAllView = () => (
    <div>
      {loading ? (
        <div style={{ padding: 24 }}>
          <Skeleton.Input active style={{ width: 200, marginBottom: 16 }} />
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} size="small" style={{ marginBottom: 8, borderRadius: 8 }}>
              <Skeleton active paragraph={{ rows: 1 }} title={{ width: '70%' }} />
            </Card>
          ))}
        </div>
      ) : (
        <>
          {/* Select-all bar */}
          {filteredTasks.length > 0 && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8,
              padding: '2px 4px', fontSize: 12,
            }}>
              <Checkbox
                checked={filteredTasks.length > 0 && selectedIds.size === filteredTasks.length}
                indeterminate={selectedIds.size > 0 && selectedIds.size < filteredTasks.length}
                onChange={toggleSelectAll}
              />
              <span style={{ color: 'var(--text-secondary, #999)' }}>
                {selectedIds.size > 0 ? `已选择 ${selectedIds.size} 项` : '全选'}
              </span>
            </div>
          )}
          <List
            dataSource={paginatedTasks}
            locale={{ emptyText: <Empty description="暂无任务，快添加一个吧！" /> }}
            renderItem={(task, idx) => (
              <Card
                size="small"
                hoverable
                className="tf-list-item"
                style={{
                  marginBottom: 6,
                  borderLeft: `3px solid ${getPriorityColorBar(task.priority)}`,
                  opacity: task.isCompleted ? 0.5 : 1,
                  background: selectedTask?.id === task.id ? 'var(--menu-selected-bg, #e6f4ff)' : 'var(--bg-card, #fff)',
                  animationDelay: `${Math.min(idx * 0.03, 0.3)}s`,
                }}
                styles={{ body: { padding: '8px 12px', cursor: 'pointer' } }}
                onClick={() => openDetail(task)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Checkbox
                    checked={selectedIds.has(task.id)}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleSelect(task.id)}
                  />
                  <Checkbox checked={task.isCompleted} onChange={(e) => { e.stopPropagation(); handleToggleComplete(task); }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {task.priority && task.priority !== 'P3' && (
                        <StarFilled style={{ color: PRIORITY_COLORS[task.priority], fontSize: 11 }} />
                      )}
                      <span style={{ textDecoration: task.isCompleted ? 'line-through' : 'none', fontWeight: 500, fontSize: 13 }}>{task.title}</span>
                      {task.dueDate && (() => {
                        const dl = getDueLabel(task.dueDate);
                        return dl ? <Tag color={dl.color} style={{ fontSize: 10, lineHeight: '16px' }}>{dl.text}</Tag> : null;
                      })()}
                      {task.listName && <Tag style={{ fontSize: 10, lineHeight: '16px' }}>{task.listName}</Tag>}
                      {task.startTime && <Text type="secondary" style={{ fontSize: 11 }}>{task.startTime}{task.endTime ? `-${task.endTime}` : ''}</Text>}
                    </div>
                  </div>
                </div>
              </Card>
            )}
          />
        </>
      )}
    </div>
  );

  /** Compact task card for day/week views */
  const renderTaskCardCompact = (task: PersonalTask) => (
    <div key={task.id} onClick={() => openDetail(task)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', marginBottom: 4,
        borderRadius: 6, cursor: 'pointer', background: 'var(--bg-card, #fff)',
        borderLeft: `3px solid ${getPriorityColorBar(task.priority)}`,
      }}>
      <Checkbox checked={task.isCompleted} onChange={(e) => { e.stopPropagation(); handleToggleComplete(task); }} />
      <div style={{ flex: 1, fontSize: 12, fontWeight: 500 }}>{task.title}</div>
      {task.startTime && <Text type="secondary" style={{ fontSize: 11 }}>{task.startTime}</Text>}
      {task.dueDate && getDueLabel(task.dueDate) && <Tag color={getDueLabel(task.dueDate)!.color} style={{ fontSize: 10 }}>{getDueLabel(task.dueDate)!.text}</Tag>}
    </div>
  );

  /** Render center panel content based on view mode */
  const renderCenterContent = () => {
    switch (viewMode) {
      case 'day': return renderDayView();
      case 'week': return renderWeekView();
      case 'month': return renderMonthView();
      case 'timeline': return renderTimelineView();
      default: return renderAllView();
    }
  };

  // ============================================================
  // Render
  // ============================================================

  if (error) {
    return (
      <div style={{ textAlign: 'center', padding: 60 }}>
        <Text type="danger">{error}</Text>
        <br /><br />
        <Button onClick={loadTasks}>重试</Button>
      </div>
    );
  }

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 100px)' }}>
      {/* Top bar: View Switcher + Search + Filters */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12, padding: '0 0 12px 0',
        borderBottom: '1px solid var(--border-color, #f0f0f0)', flexWrap: 'wrap',
      }}>
        <Segmented
          options={VIEW_OPTIONS.map(v => ({ label: v.label, value: v.value }))}
          value={viewMode}
          onChange={(val) => setViewMode(val as ViewMode)}
          size="small"
        />
        <Input.Search
          placeholder="搜索任务..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          allowClear
          style={{ width: 180 }}
          size="small"
        />
        <Select
          placeholder="优先级"
          value={filterPriority}
          onChange={setFilterPriority}
          allowClear
          size="small"
          style={{ width: 90 }}
          options={Object.entries(PRIORITY_LABELS).map(([v, l]) => ({ label: l, value: v }))}
        />
        <Select
          placeholder="状态"
          value={filterStatus}
          onChange={setFilterStatus}
          allowClear
          size="small"
          style={{ width: 100 }}
          options={[
            { label: '进行中', value: 'active' },
            { label: '已完成', value: 'completed' },
          ]}
        />
        <Button type="primary" icon={<PlusOutlined />} size="small"
          onClick={() => { setShowCreateModal(true); form.resetFields(); }}>
          新建
        </Button>
      </div>

      {/* Main three-column area */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', paddingTop: 12, gap: 12 }}>
        {/* ========== LEFT: 清单分类 ========== */}
        <div style={{
          width: 200, minWidth: 200, display: 'flex', flexDirection: 'column',
          borderRight: '1px solid var(--border-color, #f0f0f0)', paddingRight: 12, overflow: 'auto',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <Title level={5} style={{ margin: 0, fontSize: 14 }}>清单分类</Title>
            <Button type="text" size="small" icon={<PlusOutlined />}
              onClick={() => { setNewListName(''); setListModalOpen(true); }} />
          </div>

          {/* List filter items */}
          <div style={{ fontSize: 12, color: 'var(--text-secondary, #999)', marginBottom: 8, paddingLeft: 12 }}>清单</div>
          <div style={{ flex: 1, overflow: 'auto' }}>
            {lists.map(list => {
              const count = tasks.filter(t => t.listName === list).length;
              const completed = tasks.filter(t => t.listName === list && t.isCompleted).length;
              return (
                <div key={list}
                  onClick={() => { setViewMode('all'); setSelectedList(list); }}
                  style={{
                    padding: '6px 12px', cursor: 'pointer', borderRadius: 6,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13,
                    background: selectedList === list ? 'var(--menu-selected-bg, #e6f4ff)' : 'transparent',
                  }}>
                  <span><UnorderedListOutlined style={{ marginRight: 6 }} />{list}</span>
                  <Text type="secondary" style={{ fontSize: 11 }}>{completed}/{count}</Text>
                </div>
              );
            })}
          </div>

          {/* Historical stats — collapsible */}
          {stats && (
            <div style={{ padding: '8px 12px', marginTop: 8 }}>
              <CollapsibleStats stats={stats} />
            </div>
          )}

          {/* Completion rate */}
          {totalCount > 0 && (
            <div style={{ marginTop: 'auto', padding: '8px 12px' }}>
              <Progress percent={completionRate} size="small" format={() => `${completedCount}/${totalCount}`} />
              <Text type="secondary" style={{ fontSize: 11, display: 'block', textAlign: 'center', marginTop: 4 }}>
                整体完成率 {completionRate}%
              </Text>
            </div>
          )}
        </div>

        {/* ========== CENTER: 任务列表 ========== */}
        <div style={{
          width: viewMode === 'month' ? 'auto' : 380, minWidth: viewMode === 'month' ? 300 : 340,
          flex: viewMode === 'month' ? 1 : '0 0 auto',
          display: 'flex', flexDirection: 'column', overflow: 'auto',
        }}>
          {/* Quick input */}
          {viewMode !== 'month' && (
            <div style={{ marginBottom: 8 }}>
              <Input
                placeholder="快速添加任务，回车确认..."
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                onPressEnter={handleQuickAdd}
                prefix={<PlusOutlined style={{ color: '#1677ff' }} />}
                size="small"
                allowClear
              />
            </div>
          )}

          {/* Batch action bar */}
          {selectedIds.size > 0 && (
            <div style={{
              marginBottom: 8, padding: '6px 12px',
              background: '#fff2f0', borderRadius: 6,
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              border: '1px solid #ffccc7',
            }}>
              <span style={{ fontSize: 13, color: '#cf1322' }}>
                已选择 <strong>{selectedIds.size}</strong> 项
              </span>
              <Space size={8}>
                <Button size="small" onClick={clearSelection}>取消选择</Button>
                <Button size="small" danger icon={<DeleteOutlined />} onClick={handleBatchDelete}>
                  批量删除
                </Button>
              </Space>
            </div>
          )}

          {/* Task list content */}
          <div style={{ flex: 1, overflow: 'auto' }}>
            {renderCenterContent()}
          </div>
          {/* Pagination pinned to bottom */}
          {viewMode === 'all' && filteredTasks.length > 0 && (
            <Pagination
              current={taskPage}
              pageSize={taskPageSize}
              total={filteredTasks.length}
              showSizeChanger
              pageSizeOptions={['10', '20', '50', '100']}
              showTotal={(total, range) => `${range[0]}-${range[1]} / 共 ${total} 条`}
              onChange={(page, size) => { setTaskPage(page); setTaskPageSize(size); }}
              style={{ marginTop: 'auto', paddingTop: 8, textAlign: 'center' }}
              size="small"
            />
          )}
        </div>

        {/* ========== RIGHT: 任务详情 ========== */}
        <div style={{
          flex: 1, minWidth: 300,
          borderLeft: '1px solid var(--border-color, #f0f0f0)', paddingLeft: 12,
          display: 'flex', flexDirection: 'column', overflow: 'auto',
        }}>
          {!selectedTask ? (
            <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-secondary, #999)' }}>
              <FileTextOutlined style={{ fontSize: 48, display: 'block', marginBottom: 16, opacity: 0.3 }} />
              <Text type="secondary">选择一个任务查看详情</Text>
            </div>
          ) : (
            <ErrorBoundary fallbackTitle="任务详情渲染异常" fallbackMessage="任务数据加载成功但渲染时发生错误，请重试或关闭后重新打开。">
              <TaskDetailPanel
                task={selectedTask}
                checklist={checklist}
                lists={lists}
                onToggleComplete={handleToggleComplete}
                onDelete={handleDeleteTask}
                onSaveNotes={handleSaveNotes}
                onToggleChecklist={handleToggleChecklist}
                onAddChecklistItem={handleAddChecklistItem}
                onDeleteChecklist={handleDeleteChecklist}
                newChecklistItem={newChecklistItem}
                onNewChecklistItemChange={setNewChecklistItem}
                onClose={() => setSelectedTask(null)}
                onQuickUpdate={handleQuickUpdate}
              />
            </ErrorBoundary>
          )}

        </div>
      </div>

      {/* Create/Edit Modal */}
      <Modal
        title={editingTask ? '编辑任务' : '新建任务'}
        open={showCreateModal || !!editingTask}
        onOk={editingTask ? handleUpdate : handleCreate}
        onCancel={() => { setShowCreateModal(false); setEditingTask(null); form.resetFields(); }}
        width={560}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入标题' }]}>
            <Input placeholder="任务标题" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} placeholder="任务描述（可选）" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="listName" label="清单">
                <Select placeholder="选择清单" allowClear
                  options={lists.map(l => ({ label: l, value: l }))} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="priority" label="优先级">
                <Select placeholder="选择优先级" allowClear
                  options={Object.entries(PRIORITY_LABELS).map(([v, l]) => ({ label: l, value: v }))} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="dueDate" label="截止日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="startTime" label="开始时间">
                <DatePicker picker="time" style={{ width: '100%' }} format="HH:mm" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="endTime" label="结束时间">
                <DatePicker picker="time" style={{ width: '100%' }} format="HH:mm" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="tags" label="标签">
                <Select mode="tags" placeholder="输入标签后回车" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label="备注 (Markdown)">
            <Input.TextArea rows={3} placeholder="支持 Markdown 语法" />
          </Form.Item>
        </Form>
      </Modal>

      {/* New List Modal */}
      <Modal
        title="新增清单"
        open={listModalOpen}
        onOk={async () => {
          const name = newListName.trim();
          if (!name) { message.warning('请输入清单名称'); return; }
          const result = await ipc.invoke('personal:createList', name, user?.username || 'admin');
          if (result.success) {
            if (!lists.includes(name)) setLists([...lists, name]);
            setListModalOpen(false);
            setNewListName('');
            message.success(`清单「${name}」已创建`);
            await loadTasks();
          } else {
            message.error(result.error || '创建失败');
          }
        }}
        onCancel={() => { setListModalOpen(false); setNewListName(''); }}
        width={360}
        okText="创建"
        cancelText="取消"
      >
        <Input
          placeholder="输入清单名称，如「出差」「会议」"
          value={newListName}
          onChange={(e) => setNewListName(e.target.value)}
          onPressEnter={async () => {
            const name = newListName.trim();
            if (!name) return;
            const result = await ipc.invoke('personal:createList', name, user?.username || 'admin');
            if (result.success) {
              if (!lists.includes(name)) setLists([...lists, name]);
              setListModalOpen(false);
              setNewListName('');
              message.success(`清单「${name}」已创建`);
              await loadTasks();
            } else {
              message.error(result.error || '创建失败');
            }
          }}
          autoFocus
        />
      </Modal>
    </div>
  );
}
