/**
 * TaskFlow — Task Detail Drawer
 *
 * Right-side drawer with two modes:
 *   View Mode  — All fields read-only, show timestamps, phase duration comparison
 *   Edit Mode  — All fields editable, dropdowns, date pickers, validation
 *
 * Phase date validation: 需求评估 ≤ 方案编写 ≤ 方案评审 ≤ 开发 ≤ 测试 ≤ 上线
 * Actions: Save / Cancel / Delete (confirm) / Copy task
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Drawer, Card, Descriptions, Tag, Button, Space, Divider, Typography,
  Form, Input, Select, DatePicker, InputNumber, message, Popconfirm, Spin, Skeleton,
  Row, Col, Empty, Tooltip, Timeline, Table, Modal,
} from 'antd';
import {
  EditOutlined, SaveOutlined, CloseOutlined, DeleteOutlined, CopyOutlined,
  CalendarOutlined, ClockCircleOutlined, UserOutlined, LinkOutlined,
  EyeOutlined, ReloadOutlined, HolderOutlined, FileTextOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { ipc } from '../../ipc';

import {
  DEMAND_TYPE_LABELS, PRIORITY_LABELS, PRIORITY_COLORS, STATUS_COLORS,
  TASK_STATUS_LABELS, STATUS_TRANSITIONS, PHASE_LABELS, PHASE_ORDER,
} from '@shared/types/common';
import type { DemandType, Priority, TaskStatus } from '@shared/types/common';
import { phasesToMap, calcDuration, fmtDate, fmtDateTime } from '@shared/utils/date-utils';
import { ipc } from '../../ipc';

const { Text, Title } = Typography;

interface PhaseItem {
  id?: string;
  phase: string;
  plannedDate?: string;
  actualDate?: string;
  conclusion?: string;
}

export interface TaskDetailDrawerProps {
  taskId: string | null;
  visible: boolean;
  onClose: () => void;
  onTaskUpdated: () => void;
  canEdit: boolean;
  canDelete: boolean;
  userDisplayName: string;
}

export function TaskDetailDrawer({
  taskId, visible, onClose, onTaskUpdated,
  canEdit, canDelete, userDisplayName,
}: TaskDetailDrawerProps) {
  const navigate = useNavigate();
  const [task, setTask] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [editRdmLink, setEditRdmLink] = useState('');
  const [form] = Form.useForm();

  // ── Weekly progress state ──
  const [progressRecords, setProgressRecords] = useState<any[]>([]);
  const [progressLoading, setProgressLoading] = useState(false);
  const [currentProgress, setCurrentProgress] = useState('');
  const [currentPlan, setCurrentPlan] = useState('');
  const [savingProgress, setSavingProgress] = useState(false);

  // Draggable drawer width
  const [drawerWidth, setDrawerWidth] = useState(() => {
    try {
      const saved = localStorage.getItem('taskflow_taskDrawerWidth');
      if (saved) {
        const w = parseInt(saved, 10);
        if (w >= 400 && w <= 1200) return w;
      }
    } catch { /* ignore */ }
    return 1024; // default width in px
  });
  const dragRef = useRef<{ startX: number; startWidth: number; currentWidth: number } | null>(null);

  const handleDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startWidth: drawerWidth, currentWidth: drawerWidth };
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';

    const handleDragMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const delta = dragRef.current.startX - ev.clientX;
      const newWidth = Math.max(400, Math.min(1200, dragRef.current.startWidth + delta));
      dragRef.current.currentWidth = newWidth;
      setDrawerWidth(newWidth);
    };

    const handleDragEnd = () => {
      if (dragRef.current) {
        const finalWidth = Math.max(400, Math.min(1200, dragRef.current.currentWidth));
        try { localStorage.setItem('taskflow_taskDrawerWidth', String(finalWidth)); } catch { /* ignore */ }
      }
      dragRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', handleDragMove);
      document.removeEventListener('mouseup', handleDragEnd);
    };

    document.addEventListener('mousemove', handleDragMove);
    document.addEventListener('mouseup', handleDragEnd);
  }, [drawerWidth]);

  // Load task data
  useEffect(() => {
    if (taskId && visible) {
      loadTask(taskId);
    } else {
      setTask(null);
      setEditMode(false);
    }
  }, [taskId, visible]);

  const loadTask = async (id: string) => {
    setLoading(true);
    try {
      const result = await ipc.invoke('task:get', id);
      if (result.success && result.data) {
        const data = { ...result.data };
        // Convert phases array (from DB) to map for frontend use
        if (data.phases) {
          data.phases = phasesToMap(data.phases as any[]);
        }
        setTask(data);
        // Load history & progress
        loadHistory(id);
        loadProgress(id);
      } else {
        message.error(result.error || '加载任务失败');
        setTask(null);
      }
    } catch (e: any) {
      message.error('加载任务异常: ' + (e.message || ''));
      setTask(null);
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async (id: string) => {
    setHistoryLoading(true);
    try {
      const result = await ipc.invoke('history:list', id);
      if (result.success && result.data) {
        setHistory(result.data);
      }
    } catch { /* ignore */ }
    finally { setHistoryLoading(false); }
  };

  const loadProgress = async (id: string) => {
    // Always reset first to avoid showing previous task's content
    setCurrentProgress('');
    setCurrentPlan('');
    setProgressRecords([]);
    setProgressLoading(true);
    try {
      const result = await ipc.invoke('progress:list', id);
      if (result.success && result.data) {
        setProgressRecords(result.data);
        // Pre-fill current week from latest record
        if (result.data.length > 0) {
          const latest = result.data[0];
          const today = dayjs().format('YYYY-MM-DD');
          if (latest.weekStart <= today && latest.weekEnd >= today) {
            setCurrentProgress(latest.progress || '');
            setCurrentPlan(latest.plan || '');
          }
        }
      }
    } catch { /* ignore */ }
    finally { setProgressLoading(false); }
  };

  const handleSaveProgress = async () => {
    if (!task) return;
    setSavingProgress(true);
    try {
      const result = await ipc.invoke('progress:save', {
        taskId: task.id,
        progress: currentProgress,
        plan: currentPlan,
        operator: userDisplayName,
      });
      if (result.success) {
        message.success('进度已保存');
        loadProgress(task.id);
      } else {
        message.error(result.error || '保存失败');
      }
    } catch (e: any) {
      message.error('保存失败: ' + (e.message || ''));
    } finally {
      setSavingProgress(false);
    }
  };

  // Enter edit mode
  const handleEdit = () => {
    if (!task) return;
    form.setFieldsValue({
      system: task.system,
      module: task.module,
      demandType: task.demandType,
      description: task.description,
      priority: task.priority,
      proposer: task.proposer,
      developer: task.developer,
      plannedStartDate: task.plannedStartDate ? dayjs(task.plannedStartDate) : null,
      plannedEndDate: task.plannedEndDate ? dayjs(task.plannedEndDate) : null,
      businessContact: task.businessContact,
      businessConsultant: task.businessConsultant,
      estimatedHours: task.estimatedHours,
      actualHours: task.actualHours,
      notes: task.notes,
      status: task.status,
      // Phase dates (generated from PHASE_ORDER to eliminate duplication)
      ...PHASE_ORDER.reduce((acc, pn) => {
        const phase = task.phases?.[pn];
        acc[`phase_${pn}_planned`] = phase?.plannedDate ? dayjs(phase.plannedDate) : null;
        acc[`phase_${pn}_actual`] = phase?.actualDate ? dayjs(phase.actualDate) : null;
        acc[`phase_${pn}_conclusion`] = phase?.conclusion ?? null;
        return acc;
      }, {} as Record<string, any>),
      rdmLink: task.rdmLink || '',
    });
    setEditRdmLink(task.rdmLink || '');
    setEditMode(true);
  };

  // Validate phase date order
  const validatePhaseDates = (values: any): string | null => {
    const getPhaseDate = (prefix: string, field: string): dayjs.Dayjs | null => {
      return values[`phase_${prefix}_${field}`] || null;
    };
    for (let i = 0; i < PHASE_ORDER.length - 1; i++) {
      const curField = 'planned';
      const nextField = 'planned';
      for (const type of ['planned', 'actual']) {
        const cur = getPhaseDate(PHASE_ORDER[i], type);
        const next = getPhaseDate(PHASE_ORDER[i + 1], type);
        if (cur && next && cur.isAfter(next)) {
          return `阶段日期顺序错误：${PHASE_LABELS[PHASE_ORDER[i]]}的${type === 'planned' ? '计划' : '实际'}日期不能晚于${PHASE_LABELS[PHASE_ORDER[i + 1]]}`;
        }
      }
    }
    return null;
  };

  // Save changes
  const handleSave = async () => {
    try {
      const values = await form.validateFields();

      // Phase date order validation
      const dateError = validatePhaseDates(values);
      if (dateError) {
        message.error(dateError);
        return;
      }

      setSaving(true);

      // Build update data
      const updateData: any = {};
      const fieldMap: Record<string, string> = {
        system: 'system', module: 'module', demandType: 'demandType',
        description: 'description', priority: 'priority',
        proposer: 'proposer', developer: 'developer',
        businessContact: 'businessContact', businessConsultant: 'businessConsultant',
        estimatedHours: 'estimatedHours', actualHours: 'actualHours',
        notes: 'notes', status: 'status',
        plannedStartDate: 'plannedStartDate',
        plannedEndDate: 'plannedEndDate',
        rdmLink: 'rdmLink',
      };

      for (const [formField, dataField] of Object.entries(fieldMap)) {
        const val = values[formField];
        if (val !== undefined) {
          if ((formField === 'plannedStartDate' || formField === 'plannedEndDate') && val) {
            updateData[dataField] = val.format('YYYY-MM-DD');
          } else {
            updateData[dataField] = val;
          }
        }
      }

      // Fallback: use editRdmLink if form didn't provide rdmLink
      if (!updateData.rdmLink && editRdmLink) {
        updateData.rdmLink = editRdmLink;
      }
      updateData.operator = userDisplayName;

      // Update task
      const result = await ipc.invoke('task:update', task.id, updateData);
      if (!result.success) {
        message.error(result.error || '保存失败');
        setSaving(false);
        return;
      }

      // Update phases
      const phasePromises: Promise<any>[] = [];
      for (const pn of PHASE_ORDER) {
        const planned = values[`phase_${pn}_planned`];
        const actual = values[`phase_${pn}_actual`];
        const conclusion = values[`phase_${pn}_conclusion`];
        if (planned !== undefined || actual !== undefined || conclusion !== undefined) {
          const phaseData: any = { operator: userDisplayName };
          if (planned !== undefined && planned !== null) phaseData.plannedDate = planned.format('YYYY-MM-DD');
          if (planned === null) phaseData.plannedDate = null;
          if (actual !== undefined && actual !== null) phaseData.actualDate = actual.format('YYYY-MM-DD');
          if (actual === null) phaseData.actualDate = null;
          if (conclusion !== undefined) phaseData.conclusion = conclusion || null;
          phasePromises.push(
            ipc.invoke('task:updatePhase', task.id, pn, phaseData)
              .then(r => { if (!r.success) console.warn(`Phase ${pn} update failed:`, r.error); })
          );
        }
      }

      await Promise.all(phasePromises);
      message.success('任务已更新');
      setEditMode(false);
      loadTask(task.id);
      onTaskUpdated();
    } catch (e: any) {
      if (e.message) message.error('保存失败: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  // Cancel edit
  const handleCancelEdit = () => {
    setEditMode(false);
    form.resetFields();
  };

  // Delete task
  const handleDelete = async () => {
    if (!task) return;
    try {
      const result = await ipc.invoke('task:delete', task.id, userDisplayName);
      if (result.success) {
        message.success('任务已删除');
        onClose();
        onTaskUpdated();
      } else {
        message.error(result.error || '删除失败');
      }
    } catch (e: any) {
      message.error('删除异常: ' + (e.message || ''));
    }
  };

  // Copy task
  const handleCopy = async () => {
    if (!task) return;
    try {
      const newCode = task.demandCode + '-COPY';
      const result = await ipc.invoke('task:create', {
        projectId: task.projectId,
        system: task.system,
        module: task.module,
        demandType: task.demandType,
        demandCode: newCode,
        priority: task.priority,
        proposer: task.proposer,
        description: task.description + '\n\n(复制自 ' + task.demandCode + ')',
        plannedStartDate: task.plannedStartDate,
        businessContact: task.businessContact,
        businessConsultant: task.businessConsultant,
        developer: task.developer,
        status: 'NOT_STARTED',
        estimatedHours: task.estimatedHours,
        notes: task.notes,
        tags: task.tags,
        operator: userDisplayName,
      });
      if (result.success) {
        message.success(`任务已复制: ${newCode}`);
        onTaskUpdated();
        loadTask(result.data.id);
      } else {
        message.error(result.error || '复制失败');
      }
    } catch (e: any) {
      message.error('复制异常: ' + (e.message || ''));
    }
  };

  // Open RDM link — use saved URL or construct from demandCode
  const openRdmLink = (code: string, savedLink?: string) => {
    const url = savedLink || `https://rdm.example.com/task/${encodeURIComponent(code)}`;
    window.open(url, '_blank');
  };

  // Compute phase list for timeline
  const phaseList: PhaseItem[] = PHASE_ORDER.map(pn => {
    const ph = task?.phases?.[pn];
    return {
      id: ph?.id,
      phase: pn,
      plannedDate: ph?.plannedDate,
      actualDate: ph?.actualDate,
      conclusion: ph?.conclusion,
    };
  });

  const renderViewMode = () => {
    if (!task) return <Empty description="无任务数据" />;

    return (
      <div style={{ paddingBottom: 80 }}>
        {/* Header: demand code, status, priority */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <Title level={4} style={{ margin: 0, fontFamily: 'monospace' }}>{task.demandCode || '—'}</Title>
            <Text type="secondary" style={{ fontSize: 12 }}>创建: {fmtDateTime(task.createdAt)} | 更新: {fmtDateTime(task.updatedAt)}</Text>
          </div>
        </div>

        {/* Tags row */}
        <div style={{ marginBottom: 16 }}>
          <Tag color={STATUS_COLORS[task.status]}>{TASK_STATUS_LABELS[task.status] || task.status}</Tag>
          <Tag color={PRIORITY_COLORS[task.priority]}>{PRIORITY_LABELS[task.priority] || task.priority}</Tag>
          <Tag>{DEMAND_TYPE_LABELS[task.demandType] || task.demandType}</Tag>
          <Tag icon={<UserOutlined />}>{task.developer || '未分配'}</Tag>
          {task.projectName && <Tag color="purple">{task.projectName}</Tag>}
          {(task.tags || []).map((t: string) => <Tag key={t} color="blue">{t}</Tag>)}
        </div>

        <Divider style={{ margin: '8px 0 16px' }} />

        {/* Basic Info — Card grid layout */}
        <Card title="基本信息" size="small" style={{ marginBottom: 12 }}>
          <Descriptions column={2} size="small" bordered>
            <Descriptions.Item label="所属系统">{task.system || '-'}</Descriptions.Item>
            <Descriptions.Item label="功能模块">{task.module || '-'}</Descriptions.Item>
            <Descriptions.Item label="需求类型">{DEMAND_TYPE_LABELS[task.demandType] || task.demandType}</Descriptions.Item>
            <Descriptions.Item label="优先级">
              <Tag color={PRIORITY_COLORS[task.priority]}>{PRIORITY_LABELS[task.priority]}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="需求提出人">{task.proposer || '-'}</Descriptions.Item>
            <Descriptions.Item label="开发负责人">{task.developer || '-'}</Descriptions.Item>
            <Descriptions.Item label="业务对接人">{task.businessContact || '-'}</Descriptions.Item>
            <Descriptions.Item label="业务顾问">{task.businessConsultant || '-'}</Descriptions.Item>
            <Descriptions.Item label="计划开始日期">{fmtDate(task.plannedStartDate)}</Descriptions.Item>
            <Descriptions.Item label="计划完成日期">{fmtDate(task.plannedEndDate)}</Descriptions.Item>
            <Descriptions.Item label="所属项目">{task.projectName || '-'}</Descriptions.Item>
            <Descriptions.Item label="预估耗时(h)">{task.estimatedHours ?? '-'}</Descriptions.Item>
            <Descriptions.Item label="实际耗时(h)">{task.actualHours ?? 0}h</Descriptions.Item>
            <Descriptions.Item label="备注" span={2}>{task.notes || '-'}</Descriptions.Item>
          </Descriptions>
        </Card>

        {/* Description */}
        <Card title="需求描述" size="small" style={{ marginBottom: 12 }}>
          <Text style={{ whiteSpace: 'pre-wrap' }}>{task.description || '—'}</Text>
        </Card>

        {/* RDM Link */}
        {task.demandCode && (
          <Card title="链接" size="small" style={{ marginBottom: 12 }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              {task.rdmLink ? (
                <Button type="link" icon={<LinkOutlined />} onClick={() => openRdmLink(task.demandCode, task.rdmLink)} style={{ padding: 0 }}>
                  打开 RDM 链接: {task.rdmLink}
                </Button>
              ) : (
                <Button type="link" icon={<LinkOutlined />} onClick={() => openRdmLink(task.demandCode)} style={{ padding: 0 }}>
                  在 RDM 中打开 (需求编码: {task.demandCode})
                </Button>
              )}
              {editMode && (
                <Input placeholder="RDM 链接" defaultValue={editRdmLink} onChange={(e) => setEditRdmLink(e.target.value)}
                  style={{ marginTop: 4 }} />
              )}
            </Space>
          </Card>
        )}

        {/* Phase Timeline with Duration Comparison */}
        <Card title="阶段时间线与耗时对比" size="small" style={{ marginBottom: 12 }}>
          <Table
            dataSource={phaseList}
            rowKey="phase"
            pagination={false}
            size="small"
            columns={[
              { title: '阶段', dataIndex: 'phase', key: 'phase', width: 100,
                render: (p: string) => <Text strong>{PHASE_LABELS[p] || p}</Text>,
              },
              { title: '计划日期', dataIndex: 'plannedDate', key: 'plannedDate', width: 120,
                render: (d: string) => fmtDate(d),
              },
              { title: '实际日期', dataIndex: 'actualDate', key: 'actualDate', width: 120,
                render: (d: string) => fmtDate(d),
              },
              { title: '计划耗时', key: 'plannedDuration', width: 100,
                render: (_: any, record: PhaseItem) => {
                  const idx = PHASE_ORDER.indexOf(record.phase);
                  if (idx < PHASE_ORDER.length - 1) {
                    const nextPhase = phaseList[idx + 1];
                    const dur = calcDuration(record.plannedDate, nextPhase.plannedDate);
                    return dur ? <Text type="secondary">{dur}</Text> : '-';
                  }
                  return '-';
                },
              },
              { title: '实际耗时', key: 'actualDuration', width: 100,
                render: (_: any, record: PhaseItem) => {
                  const idx = PHASE_ORDER.indexOf(record.phase);
                  if (idx < PHASE_ORDER.length - 1) {
                    const nextPhase = phaseList[idx + 1];
                    const dur = calcDuration(record.actualDate, nextPhase.actualDate);
                    if (!dur) return '-';
                    // Compare with planned
                    const plannedDur = calcDuration(record.plannedDate, nextPhase.plannedDate);
                    if (plannedDur && dur !== plannedDur) {
                      return <Text type={dur.includes('⚠') ? 'danger' : 'warning'}>{dur}</Text>;
                    }
                    return dur;
                  }
                  return '-';
                },
              },
              { title: '结论', dataIndex: 'conclusion', key: 'conclusion', width: 150,
                render: (c: string) => c ? <Text ellipsis style={{ maxWidth: 140 }}>{c}</Text> : '-',
              },
            ]}
          />
        </Card>

        {/* ── Weekly Progress & Plan ── */}
        <Card
          title={<Space><FileTextOutlined style={{ color: '#1677ff' }} />本周进度与下周计划</Space>}
          size="small"
          style={{ marginBottom: 12 }}
          extra={
            <Button
              type="primary"
              size="small"
              icon={<SaveOutlined />}
              loading={savingProgress}
              onClick={handleSaveProgress}
            >
              保存进度
            </Button>
          }
        >
          <div style={{ marginBottom: 12 }}>
            <Text strong style={{ fontSize: 13, display: 'block', marginBottom: 4 }}>本周进度</Text>
            <Input.TextArea
              value={currentProgress}
              onChange={(e) => setCurrentProgress(e.target.value)}
              placeholder="描述本周完成的工作内容..."
              autoSize={{ minRows: 3, maxRows: 8 }}
              style={{ borderRadius: 6 }}
            />
          </div>
          <div style={{ marginBottom: 12 }}>
            <Text strong style={{ fontSize: 13, display: 'block', marginBottom: 4 }}>下周计划</Text>
            <Input.TextArea
              value={currentPlan}
              onChange={(e) => setCurrentPlan(e.target.value)}
              placeholder="描述下周的工作计划..."
              autoSize={{ minRows: 3, maxRows: 8 }}
              style={{ borderRadius: 6 }}
            />
          </div>
          {/* History records */}
          {progressRecords.length > 0 && (
            <>
              <Divider style={{ margin: '8px 0 12px' }} />
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
                历史记录（共 {progressRecords.length} 条，周报自动引用最新记录）
              </Text>
              <Timeline
                size="small"
                items={progressRecords.slice(0, 10).map((r: any) => ({
                  color: 'blue',
                  children: (
                    <div>
                      <Text style={{ fontSize: 11, color: '#999' }}>
                        {r.weekStart} ~ {r.weekEnd} · {dayjs(r.createdAt).format('MM-DD HH:mm')}
                      </Text>
                      {r.progress && (
                        <div style={{ marginTop: 2 }}>
                          <Text type="secondary" style={{ fontSize: 12 }}>进度：</Text>
                          <Text style={{ fontSize: 12 }}>{r.progress}</Text>
                        </div>
                      )}
                      {r.plan && (
                        <div style={{ marginTop: 2 }}>
                          <Text type="secondary" style={{ fontSize: 12 }}>计划：</Text>
                          <Text style={{ fontSize: 12 }}>{r.plan}</Text>
                        </div>
                      )}
                      {r.operator && (
                        <Text type="secondary" style={{ fontSize: 11 }}>{r.operator}</Text>
                      )}
                    </div>
                  ),
                }))}
              />
            </>
          )}
        </Card>

        {/* History Timeline */}
        <Card title="操作历史" size="small" style={{ marginBottom: 12 }}>
          {historyLoading ? (
            <Spin size="small" />
          ) : history.length === 0 ? (
            <Text type="secondary">暂无操作记录</Text>
          ) : (
            <Timeline
              items={history.map((h: any) => ({
                color: h.operationType === 'CREATE' ? 'green' : h.operationType === 'STATUS_CHANGE' ? 'blue' : 'gray',
                children: (
                  <div>
                    <Text style={{ fontSize: 12 }}>{fmtDateTime(h.operatedAt)}</Text>
                    <div>
                      <Text>{h.operator}</Text>
                      <Text type="secondary"> {h.operationType === 'CREATE' ? '创建了任务' : h.operationType === 'STATUS_CHANGE' ? '变更了状态' : '编辑了任务'}</Text>
                    </div>
                    {h.notes && <Text type="secondary" style={{ fontSize: 12 }}>{h.notes}</Text>}
                  </div>
                ),
              }))}
            />
          )}
        </Card>
      </div>
    );
  };

  const renderEditMode = () => {
    return (
      <div style={{ paddingBottom: 80 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <Title level={4} style={{ margin: 0 }}>编辑任务: {task?.demandCode}</Title>
          <Space>
            <Button loading={saving} type="primary" icon={<SaveOutlined />} onClick={handleSave}>保存</Button>
            <Button icon={<CloseOutlined />} onClick={handleCancelEdit}>取消</Button>
          </Space>
        </div>

        <Form form={form} layout="vertical" size="small">
          <Card title="基本信息" size="small" style={{ marginBottom: 12 }}>
            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="system" label="所属系统" rules={[{ required: true }]}>
                  <Input placeholder="如：资产管理平台" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="module" label="功能模块" rules={[{ required: true }]}>
                  <Input placeholder="如：折旧模块" />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="demandType" label="需求类型" rules={[{ required: true }]}>
                  <Select placeholder="选择需求类型">
                    {Object.entries(DEMAND_TYPE_LABELS).map(([v, l]) => (
                      <Select.Option key={v} value={v}>{l}</Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="priority" label="优先级" rules={[{ required: true }]}>
                  <Select placeholder="选择优先级">
                    {Object.entries(PRIORITY_LABELS).map(([v, l]) => (
                      <Select.Option key={v} value={v}>{l}</Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="status" label="状态" rules={[{ required: true }]}>
                  <Select placeholder="选择状态">
                    {Object.entries(TASK_STATUS_LABELS).map(([v, l]) => (
                      <Select.Option key={v} value={v}>{l}</Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="plannedStartDate" label="计划开始日期">
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="plannedEndDate" label="计划完成日期">
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col span={8}>
                <Form.Item name="proposer" label="需求提出人">
                  <Input />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="developer" label="开发负责人">
                  <Input />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item name="estimatedHours" label="预估耗时(h)">
                  <InputNumber min={0} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="businessContact" label="业务对接人">
                  <Input />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="businessConsultant" label="业务顾问">
                  <Input />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="actualHours" label="实际耗时(h)">
                  <InputNumber min={0} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="rdmLink" label="RDM 链接">
                  <Input prefix={<LinkOutlined />} placeholder="https://rdm.example.com/task/xxx" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card title="需求描述" size="small" style={{ marginBottom: 12 }}>
            <Form.Item name="description" rules={[{ required: true }]}>
              <Input.TextArea rows={3} placeholder="需求描述..." />
            </Form.Item>
            <Form.Item name="notes" label="备注">
              <Input.TextArea rows={2} placeholder="备注信息..." />
            </Form.Item>
          </Card>

          {/* Phase dates — editable */}
          <Card title="阶段日期" size="small" style={{ marginBottom: 12 }}>
            <Table
              dataSource={PHASE_ORDER.map(pn => ({
                phase: pn,
                label: PHASE_LABELS[pn],
              }))}
              rowKey="phase"
              pagination={false}
              size="small"
              columns={[
                { title: '阶段', dataIndex: 'label', key: 'label', width: 100 },
                {
                  title: '计划日期', key: 'planned',
                  width: 180,
                  render: (_: any, record: any) => (
                    <Form.Item name={`phase_${record.phase}_planned`} style={{ margin: 0 }}>
                      <DatePicker style={{ width: '100%' }} />
                    </Form.Item>
                  ),
                },
                {
                  title: '实际日期', key: 'actual',
                  width: 180,
                  render: (_: any, record: any) => (
                    <Form.Item name={`phase_${record.phase}_actual`} style={{ margin: 0 }}>
                      <DatePicker style={{ width: '100%' }} />
                    </Form.Item>
                  ),
                },
                {
                  title: '结论', key: 'conclusion',
                  render: (_: any, record: any) => (
                    <Form.Item name={`phase_${record.phase}_conclusion`} style={{ margin: 0 }}>
                      <Input placeholder={record.phase === 'solutionReview' || record.phase === 'testing' ? '评审结论' : '备注'} />
                    </Form.Item>
                  ),
                },
              ]}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: '#888' }}>
              <CalendarOutlined /> 日期校验规则: 需求评估 ≤ 方案编写 ≤ 方案评审 ≤ 开发 ≤ 测试 ≤ 上线
            </div>
          </Card>
        </Form>
      </div>
    );
  };

  return (
    <div style={{ position: 'relative' }}>
      {/* Drag handle on the left edge of the drawer */}
      {visible && (
        <div
          onMouseDown={handleDragStart}
          style={{
            position: 'fixed',
            top: 0,
            bottom: 0,
            left: `calc(100vw - ${drawerWidth}px - 4px)`,
            width: 8,
            zIndex: 1060,
            cursor: 'ew-resize',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'transparent',
            transition: 'background 0.2s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(22,119,255,0.12)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          title="拖拽调整宽度"
        >
          <div style={{
            width: 3,
            height: 40,
            borderRadius: 2,
            background: 'rgba(22,119,255,0.3)',
            transition: 'all 0.2s',
          }} />
        </div>
      )}
      <Drawer
        title={
          <Space>
            <HolderOutlined style={{ color: '#bfbfbf', cursor: 'grab', fontSize: 14 }} title="拖拽左侧边缘调整宽度" />
            <Text strong style={{ fontSize: 16 }}>任务详情</Text>
            {task && <Tag color={STATUS_COLORS[task.status]}>{TASK_STATUS_LABELS[task.status] || task.status}</Tag>}
            {task && <Tag color={PRIORITY_COLORS[task.priority]}>{PRIORITY_LABELS[task.priority]}</Tag>}
          </Space>
        }
        open={visible}
        onClose={onClose}
        width={drawerWidth}
        styles={{ body: { padding: 24, background: '#f5f5f5', overflow: 'auto' } }}
        maskStyle={{ backdropFilter: 'blur(4px)' }}
        extra={
          !editMode ? (
            <Space>
              {canEdit && <Button icon={<EditOutlined />} onClick={handleEdit}>编辑</Button>}
              {canDelete && (
                <Popconfirm title="确定删除此任务？此操作不可撤销。" onConfirm={handleDelete}>
                  <Button danger icon={<DeleteOutlined />}>删除</Button>
                </Popconfirm>
              )}
              <Button icon={<CopyOutlined />} onClick={handleCopy}>复制</Button>
            </Space>
          ) : (
            <Space>
              <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>保存</Button>
              <Button icon={<CloseOutlined />} onClick={handleCancelEdit}>取消</Button>
            </Space>
          )
        }
      >
        <ErrorBoundary fallbackTitle="任务详情渲染异常" fallbackMessage="任务数据加载成功但渲染时发生错误，请点击重试或联系管理员。">
          {loading ? (
            <div style={{ padding: 24 }}>
              <Skeleton active avatar paragraph={{ rows: 2 }} style={{ marginBottom: 24 }} />
              <Skeleton active paragraph={{ rows: 6 }} />
              <div style={{ marginTop: 24 }}>
                <Skeleton active paragraph={{ rows: 3 }} />
              </div>
            </div>
          ) : !task ? (
            <Empty description="无法加载任务" />
          ) : editMode ? (
            renderEditMode()
          ) : (
            renderViewMode()
          )}
        </ErrorBoundary>
      </Drawer>
    </div>
  );
}
