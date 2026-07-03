/**
 * TaskFlow — Kanban Board Page
 *
 * FlowUs-inspired kanban view with card drag-and-drop task management.
 * Supports both project tasks (by status) and personal tasks (by completion).
 *
 * Design principles (FlowUs style):
 *   - Clean, minimal cards with subtle shadows and rounded corners
 *   - Left priority color bar on each card
 *   - Column layout with scrollable content areas
 *   - Smooth drag-and-drop with visual feedback
 *   - Click card to open detail drawer
 */
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Typography, Tag, Space, Select, Segmented, Button, message,
  Spin, Empty, Badge, Tooltip,
} from 'antd';
import {
  PlusOutlined, AppstoreOutlined, UserOutlined, CalendarOutlined,
  ClockCircleOutlined, CloseOutlined, RightOutlined,
} from '@ant-design/icons';
import { ipc } from '../../ipc';
import { useAuthStore } from '../../stores/auth.store';
import {
  PRIORITY_COLORS, PRIORITY_LABELS, STATUS_COLORS, TASK_STATUS_LABELS,
  PHASE_LABELS, PHASE_ORDER, DEMAND_TYPE_LABELS,
} from '@shared/types/common';
import type { TaskStatus, Priority } from '@shared/types/common';
import dayjs from 'dayjs';

const { Text, Title } = Typography;

// ============================================================
// Column Definitions
// ============================================================

interface ProjectColumnDef {
  key: string;
  title: string;
  icon: React.ReactNode;
  statuses: TaskStatus[];
  dropStatus: TaskStatus;
  color: string;
  bgColor: string;
}

const PROJECT_COLUMNS: ProjectColumnDef[] = [
  {
    key: 'todo',
    title: '待办',
    icon: <ClockCircleOutlined />,
    statuses: ['PENDING', 'NOT_STARTED'],
    dropStatus: 'NOT_STARTED',
    color: '#8c8c8c',
    bgColor: '#fafafa',
  },
  {
    key: 'inProgress',
    title: '进行中',
    icon: <RightOutlined />,
    statuses: ['REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING', 'DEVELOPING', 'TESTING', 'PROCESSING'],
    dropStatus: 'PROCESSING',
    color: '#1677ff',
    bgColor: '#f0f5ff',
  },
  {
    key: 'done',
    title: '已完成',
    icon: <AppstoreOutlined />,
    statuses: ['READY_TO_DEPLOY', 'DEPLOYED', 'COMPLETED', 'CLOSED'],
    dropStatus: 'COMPLETED',
    color: '#52c41a',
    bgColor: '#f6ffed',
  },
  {
    key: 'cancelled',
    title: '已取消',
    icon: <CloseOutlined />,
    statuses: ['CANCELLED'],
    dropStatus: 'CANCELLED',
    color: '#ff4d4f',
    bgColor: '#fff2f0',
  },
];

interface PersonalColumnDef {
  key: string;
  title: string;
  icon: React.ReactNode;
  isCompleted: boolean;
  color: string;
  bgColor: string;
}

const PERSONAL_COLUMNS: PersonalColumnDef[] = [
  {
    key: 'todo',
    title: '待办',
    icon: <ClockCircleOutlined />,
    isCompleted: false,
    color: '#1677ff',
    bgColor: '#f0f5ff',
  },
  {
    key: 'done',
    title: '已完成',
    icon: <AppstoreOutlined />,
    isCompleted: true,
    color: '#52c41a',
    bgColor: '#f6ffed',
  },
];

type KanbanMode = 'project' | 'personal';

// ============================================================
// Component
// ============================================================

export function KanbanBoardPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const userDisplayName = user?.displayName || user?.username || 'system';

  // ---- Mode ----
  const [mode, setMode] = useState<KanbanMode>('project');

  // ---- Data ----
  const [projectTasks, setProjectTasks] = useState<any[]>([]);
  const [personalTasks, setPersonalTasks] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedModule, setSelectedModule] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ---- Drag state ----
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const dragSourceColumn = useRef<string | null>(null);

  // ---- Detail navigation (navigates to TaskCenter/PersonalPage) ----

  // ---- Quick add ----
  const [quickAddColumn, setQuickAddColumn] = useState<string | null>(null);
  const [quickAddText, setQuickAddText] = useState('');
  const quickAddInputRef = useRef<HTMLInputElement>(null);

  // ---- Load data ----
  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Load projects for filter
      const projResult = await ipc.invoke('project:list');
      if (projResult.success && projResult.data) {
        setProjects(projResult.data as any[]);
      }

      // Load project tasks
      const filters: any = { pageSize: 200 };
      if (selectedProjectId) filters.projectId = selectedProjectId;
      const taskResult = await ipc.invoke('task:list', filters);
      if (taskResult.success && taskResult.data) {
        setProjectTasks((taskResult.data as any).items || []);
      } else {
        setProjectTasks([]);
      }

      // Load personal tasks
      const personalResult = await ipc.invoke('personal:list', {
        createdBy: user?.username || 'admin',
      });
      if (personalResult.success && personalResult.data) {
        setPersonalTasks((personalResult.data || []) as any[]);
      } else {
        setPersonalTasks([]);
      }
    } catch (e: any) {
      console.error('[Kanban] Load failed:', e);
      setError(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, user?.username]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ---- Memoized: unique module list from tasks ----
  const moduleOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of projectTasks) {
      if (t.module && typeof t.module === 'string' && t.module.trim()) {
        set.add(t.module.trim());
      }
    }
    return Array.from(set).sort().map(m => ({ label: m, value: m }));
  }, [projectTasks]);

  // ---- Memoized: filtered tasks by module ----
  const filteredProjectTasks = useMemo(() => {
    if (!selectedModule) return projectTasks;
    return projectTasks.filter((t: any) => (t.module || '').trim() === selectedModule);
  }, [projectTasks, selectedModule]);

  // ---- Memoized: grouped project tasks by column ----
  const projectGrouped = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const col of PROJECT_COLUMNS) {
      map.set(col.key, []);
    }
    for (const task of filteredProjectTasks) {
      const status: TaskStatus = task.status;
      for (const col of PROJECT_COLUMNS) {
        if (col.statuses.includes(status)) {
          map.get(col.key)!.push(task);
          break;
        }
      }
    }
    return map;
  }, [filteredProjectTasks]);

  // ---- Memoized: grouped personal tasks by column ----
  const personalGrouped = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const col of PERSONAL_COLUMNS) {
      map.set(col.key, personalTasks.filter((t: any) => !!(t.isCompleted || t.is_completed) === col.isCompleted));
    }
    return map;
  }, [personalTasks]);

  // ---- Memoized: active columns ----
  const activeColumns = useMemo(() => {
    return mode === 'project' ? PROJECT_COLUMNS : PERSONAL_COLUMNS as any;
  }, [mode]);

  // ---- Memoized: active task map ----
  const activeTaskMap = useMemo(() => {
    return mode === 'project' ? projectGrouped : personalGrouped;
  }, [mode, projectGrouped, personalGrouped]);

  // ============================================================
  // Drag & Drop Handlers
  // ============================================================

  const handleDragStart = useCallback((e: React.DragEvent, taskId: string, sourceKey: string) => {
    setDragTaskId(taskId);
    dragSourceColumn.current = sourceKey;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
    // Use CSS class for visual feedback instead of inline opacity
    const el = e.currentTarget as HTMLElement;
    el.classList.add('tf-dragging');
  }, []);

  const handleDragEnd = useCallback((e: React.DragEvent) => {
    setDragTaskId(null);
    setDragOverColumn(null);
    dragSourceColumn.current = null;
    (e.currentTarget as HTMLElement).classList.remove('tf-dragging');
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, columnKey: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverColumn(columnKey);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    // Only reset if leaving the column container
    const target = e.currentTarget;
    const related = e.relatedTarget as Node;
    if (!target.contains(related)) {
      setDragOverColumn(null);
    }
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent, targetColumnKey: string) => {
    e.preventDefault();
    setDragOverColumn(null);
    const taskId = e.dataTransfer.getData('text/plain');
    if (!taskId || taskId !== dragTaskId) return;

    const sourceKey = dragSourceColumn.current;
    if (sourceKey === targetColumnKey) {
      setDragTaskId(null);
      return;
    }

    // Find the task
    let task: any;
    if (mode === 'project') {
      task = projectTasks.find((t: any) => t.id === taskId);
      if (!task) { setDragTaskId(null); return; }

      const targetCol = PROJECT_COLUMNS.find(c => c.key === targetColumnKey);
      if (!targetCol) { setDragTaskId(null); return; }

      const newStatus = targetCol.dropStatus;
      if (task.status === newStatus) { setDragTaskId(null); return; }

      // Optimistic update
      setProjectTasks((prev: any[]) => prev.map((t: any) => t.id === taskId ? { ...t, status: newStatus } : t));
      setDragTaskId(null);

      try {
        const result = await ipc.invoke('task:update', taskId, {
          status: newStatus,
          operator: userDisplayName,
        });
        if (!result.success) {
          message.error(result.error || '状态更新失败');
          await loadData(); // Revert
        } else {
          message.success(`已移至 ${targetCol.title}`);
        }
      } catch {
        message.error('更新失败，请重试');
        await loadData();
      }
    } else {
      // Personal task mode
      task = personalTasks.find((t: any) => t.id === taskId);
      if (!task) { setDragTaskId(null); return; }

      const targetCol = PERSONAL_COLUMNS.find(c => c.key === targetColumnKey);
      if (!targetCol) { setDragTaskId(null); return; }

      const newIsCompleted = targetCol.isCompleted;
      if (!!(task.isCompleted || task.is_completed) === newIsCompleted) {
        setDragTaskId(null);
        return;
      }

      // Optimistic update
      setPersonalTasks((prev: any[]) => prev.map((t: any) =>
        t.id === taskId ? { ...t, isCompleted: newIsCompleted, is_completed: newIsCompleted } : t,
      ));
      setDragTaskId(null);

      try {
        const result = await ipc.invoke('personal:update', taskId, { isCompleted: newIsCompleted });
        if (!result.success) {
          message.error(result.error || '更新失败');
          await loadData();
        } else {
          message.success(`已移至 ${targetCol.title}`);
        }
      } catch {
        message.error('更新失败，请重试');
        await loadData();
      }
    }
  }, [dragTaskId, mode, projectTasks, personalTasks, userDisplayName, loadData]);

  // ============================================================
  // Card Click → Detail Drawer
  // ============================================================

  const openDetail = useCallback((task: any) => {
    if (mode === 'project') {
      navigate(`/tasks?taskId=${task.id}`);
    } else {
      navigate(`/personal?taskId=${task.id}`);
    }
  }, [mode, navigate]);

  // ============================================================
  // Quick Add
  // ============================================================

  const handleQuickAdd = useCallback(async (columnKey: string) => {
    const text = quickAddText.trim();
    if (!text) { setQuickAddColumn(null); return; }

    if (mode === 'project') {
      const col = PROJECT_COLUMNS.find(c => c.key === columnKey);
      if (!col) return;
      const targetProjectId = selectedProjectId || (projects.length > 0 ? projects[0].id : null);
      if (!targetProjectId) {
        message.warning('请先选择一个项目');
        return;
      }
      try {
        const result = await ipc.invoke('task:create', {
          projectId: targetProjectId,
          system: '',
          module: '',
          demandType: 'NEW_FEATURE',
          demandCode: `KANBAN-${Date.now()}`,
          priority: 'P2',
          proposer: user?.username || 'system',
          description: text,
          plannedStartDate: dayjs().format('YYYY-MM-DD'),
          developer: user?.username || 'system',
          operator: userDisplayName,
          status: col.dropStatus,
        });
        if (result.success) {
          message.success('任务已创建');
          setQuickAddText('');
          setQuickAddColumn(null);
          await loadData();
        } else {
          message.error(result.error || '创建失败');
        }
      } catch {
        message.error('创建失败，请重试');
      }
    } else {
      try {
        const result = await ipc.invoke('personal:create', {
          title: text,
          createdBy: user?.username || 'admin',
          listName: null,
          priority: 'P2',
        });
        if (result.success) {
          message.success('个人任务已创建');
          setQuickAddText('');
          setQuickAddColumn(null);
          await loadData();
        } else {
          message.error(result.error || '创建失败');
        }
      } catch {
        message.error('创建失败，请重试');
      }
    }
  }, [quickAddText, mode, selectedProjectId, projects, user, userDisplayName, loadData]);

  const startQuickAdd = useCallback((columnKey: string) => {
    setQuickAddColumn(columnKey);
    setQuickAddText('');
    setTimeout(() => quickAddInputRef.current?.focus(), 50);
  }, []);

  // ============================================================
  // Render Helpers
  // ============================================================

  /** Render a single FlowUs-inspired kanban card */
  const renderCard = (task: any, columnKey: string) => {
    const isProject = mode === 'project';
    const priority: string = task.priority || 'P3';
    const priorityColor = PRIORITY_COLORS[priority as Priority] || '#d9d9d9';
    const title = task.title || task.description || task.demandCode || '(无标题)';
    const developer = task.developer || '';
    const dueDate = task.plannedEndDate || task.dueDate || '';
    const tags = task.tags || [];
    const isDragging = dragTaskId === task.id;

    return (
      <div
        key={task.id}
        className="kanban-card tf-list-item"
        draggable
        onDragStart={(e) => handleDragStart(e, task.id, columnKey)}
        onDragEnd={handleDragEnd}
        onClick={() => openDetail(task)}
        data-dragging={isDragging ? 'true' : 'false'}
      >
        {/* Priority color bar (left) */}
        <div className="kanban-card-bar" style={{ background: priorityColor }} />

        {/* Card content */}
        <div className="kanban-card-body">
          {/* Title row */}
          <div className="kanban-card-title-row">
            {isProject && priority !== 'P3' && (
              <span className="kanban-priority-dot" style={{ color: priorityColor }}>
                ●
              </span>
            )}
            <span className="kanban-card-title-text" title={title}>{title}</span>
          </div>

          {/* Demand code (secondary) */}
          {isProject && task.demandCode && title !== task.demandCode && (
            <div className="kanban-card-demand-code">{task.demandCode}</div>
          )}

          {/* Tags */}
          {(Array.isArray(tags) ? tags : []).slice(0, 3).length > 0 && (
            <div className="kanban-card-tags">
              {(Array.isArray(tags) ? tags : []).slice(0, 3).map((tag: string) => (
                <span key={tag} className="kanban-card-tag">{tag}</span>
              ))}
            </div>
          )}

          {/* Meta: assignee + due date */}
          <div className="kanban-card-meta">
            {isProject && developer && (
              <Tooltip title={developer}>
                <span className="kanban-card-meta-item">
                  <UserOutlined style={{ fontSize: 11 }} />
                  <span>{developer}</span>
                </span>
              </Tooltip>
            )}
            {dueDate && (
              <span className="kanban-card-meta-item">
                <CalendarOutlined style={{ fontSize: 11 }} />
                <span>{(dueDate || '').slice(0, 10)}</span>
              </span>
            )}
            {isProject && (
              <span className="kanban-card-status-tag" style={{ background: STATUS_COLORS[task.status as TaskStatus] || '#d9d9d9' }}>
                {TASK_STATUS_LABELS[task.status as TaskStatus] || task.status}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  /** Render a single kanban column */
  const renderColumn = (colDef: any) => {
    const tasks = activeTaskMap.get(colDef.key) || [];
    const isDragOver = dragOverColumn === colDef.key;

    return (
      <div
        key={colDef.key}
        className={`kanban-column ${isDragOver ? 'kanban-column-dragover tf-drag-over' : ''}`}
        onDragOver={(e) => handleDragOver(e, colDef.key)}
        onDragLeave={handleDragLeave}
        onDrop={(e) => handleDrop(e, colDef.key)}
        style={{ '--column-accent': colDef.color } as React.CSSProperties}
      >
        {/* Column header */}
        <div className="kanban-column-header">
          <div className="kanban-column-title">
            {colDef.icon}
            <span>{colDef.title}</span>
            <Badge
              count={tasks.length}
              size="small"
              style={{ backgroundColor: colDef.color, fontSize: 11, fontWeight: 600, minWidth: 18, height: 18, lineHeight: '18px' }}
              overflowCount={999}
            />
          </div>
        </div>

        {/* Column body (scrollable cards) */}
        <div className="kanban-column-body">
          {tasks.length === 0 ? (
            <div className="kanban-column-empty">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="暂无任务"
                style={{ margin: '16px 0' }}
              />
            </div>
          ) : (
            tasks.map((task: any) => renderCard(task, colDef.key))
          )}
        </div>

        {/* Quick add footer */}
        {quickAddColumn === colDef.key ? (
          <div className="kanban-quick-add-active">
            <input
              ref={quickAddInputRef}
              className="kanban-quick-add-input"
              placeholder="输入任务标题，回车保存..."
              value={quickAddText}
              onChange={(e) => setQuickAddText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleQuickAdd(colDef.key);
                if (e.key === 'Escape') { setQuickAddColumn(null); setQuickAddText(''); }
              }}
              onBlur={() => {
                if (!quickAddText.trim()) setQuickAddColumn(null);
              }}
            />
            <div className="kanban-quick-add-actions">
              <Button size="small" type="primary" onClick={() => handleQuickAdd(colDef.key)} disabled={!quickAddText.trim()}>
                添加
              </Button>
              <Button size="small" onClick={() => { setQuickAddColumn(null); setQuickAddText(''); }}>
                取消
              </Button>
            </div>
          </div>
        ) : (
          <div className="kanban-column-footer" onClick={() => startQuickAdd(colDef.key)}>
            <PlusOutlined style={{ fontSize: 12 }} />
            <span>新建</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="kanban-page page-enter">
      {/* ===== Top toolbar ===== */}
      <div className="kanban-toolbar">
        <div className="kanban-toolbar-left">
          <Segmented
            options={[
              { label: '项目任务', value: 'project' },
              { label: '个人任务', value: 'personal' },
            ]}
            value={mode}
            onChange={(val) => setMode(val as KanbanMode)}
          />
          {mode === 'project' && (
            <>
              <Select
                placeholder="全部项目"
                value={selectedProjectId}
                onChange={(val) => { setSelectedProjectId(val); setSelectedModule(null); }}
                allowClear
                style={{ width: 200 }}
                size="small"
                options={(projects || []).map((p: any) => ({ label: p.name || p.id, value: p.id }))}
                onClear={() => { setSelectedProjectId(null); setSelectedModule(null); }}
              />
              {moduleOptions.length > 0 && (
                <Select
                  placeholder="全部模块"
                  value={selectedModule}
                  onChange={setSelectedModule}
                  allowClear
                  style={{ width: 180 }}
                  size="small"
                  options={moduleOptions}
                  onClear={() => setSelectedModule(null)}
                />
              )}
            </>
          )}
        </div>

        <div className="kanban-toolbar-right">
          <Button
            type="primary"
            icon={<PlusOutlined />}
            size="small"
            onClick={() => {
              if (mode === 'project') {
                if (projects.length === 0) {
                  message.warning('请先在项目集中创建项目');
                  return;
                }
                message.info('请使用列底部的「新建」按钮快速添加任务');
              } else {
                startQuickAdd('todo');
              }
            }}
          >
            新建任务
          </Button>
          <Button size="small" onClick={loadData} loading={loading}>
            刷新
          </Button>
        </div>
      </div>

      {/* ===== Loading state ===== */}
      {loading ? (
        <div className="kanban-loading">
          <Spin size="large" tip="加载看板数据..." />
        </div>
      ) : error ? (
        /* ===== Error state ===== */
        <div className="kanban-error">
          <Text type="danger">{error}</Text>
          <br /><br />
          <Button type="primary" onClick={loadData}>重试</Button>
        </div>
      ) : (
        /* ===== Kanban board ===== */
        <div className="kanban-board">
          {activeColumns.map((col: any) => renderColumn(col))}
        </div>
      )}
    </div>
  );
}
