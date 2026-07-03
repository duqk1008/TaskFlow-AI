/**
 * TaskFlow — 任务详情页面
 *
 * 完整的任务详情查看、编辑、评论、阶段时间线、操作历史
 */

import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Typography, Button, Tag, Descriptions, Space, Tabs, Timeline, Form, Input, Select,
  DatePicker, InputNumber, message, Modal, Popconfirm, Row, Col, Divider, Empty, Spin, List, Badge,
} from 'antd';
import {
  EditOutlined, DeleteOutlined, ArrowLeftOutlined, RollbackOutlined,
  ClockCircleOutlined, CheckCircleOutlined, CloseCircleOutlined,
  SyncOutlined, PlusOutlined, SendOutlined, ExclamationCircleOutlined,
  LoadingOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import {
  TASK_STATUS_LABELS, STATUS_TRANSITIONS,
  DEMAND_TYPE_LABELS, PRIORITY_LABELS, PRIORITY_COLORS, STATUS_COLORS,
} from '@shared/types/common';
import type { DemandType, Priority, TaskStatus } from '@shared/types/common';
import { ipc } from '../../ipc';
import { useAuthStore } from '../../stores/auth.store';

const { Title, Text, Paragraph } = Typography;

const PHASE_LABELS: Record<string, string> = {
  reqEval: '需求评估', solutionWrite: '方案编写', solutionReview: '方案评审',
  development: '开发', testing: '测试', deployment: '上线',
};

interface TaskData {
  id: string; projectId: string; projectName?: string;
  system: string; module: string; demandType: DemandType;
  demandCode: string; priority: Priority; proposer: string;
  description: string; plannedStartDate: string;
  businessContact?: string; businessConsultant?: string;
  developer: string; status: TaskStatus;
  actualHours: number; estimatedHours?: number;
  notes?: string; tags: string[];
  phases: any[]; attachments: any[];
  createdAt: string; updatedAt: string;
}

export function TaskDetailPage() {
  const { id: taskId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const [task, setTask] = useState<TaskData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editForm] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Phase editing
  const [phaseEditModal, setPhaseEditModal] = useState(false);
  const [editingPhase, setEditingPhase] = useState<any>(null);
  const [phaseForm] = Form.useForm();

  // Comments
  const [comments, setComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);

  // History
  const [history, setHistory] = useState<any[]>([]);

  const canEdit = user?.role === 'system_admin' || user?.role === 'project_manager';
  const canDelete = user?.role === 'system_admin';

  // Load task data
  const loadTask = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const result = await ipc.invoke('task:get', taskId);
      if (result.success && result.data) {
        const t = result.data as unknown as TaskData;
        setTask(t);

        // Load history and comments in parallel
        const [histResult, cmtResult] = await Promise.all([
          ipc.invoke('history:list', taskId),
          ipc.invoke('comment:list', taskId),
        ]);
        if (histResult.success && histResult.data) setHistory(histResult.data as any[]);
        if (cmtResult.success && cmtResult.data) setComments(cmtResult.data as any[]);
      } else {
        message.error(result.error || '加载任务失败');
      }
    } catch (e: any) {
      message.error(e.message || '加载任务异常');
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => { loadTask(); }, [loadTask]);

  // ============================================================
  // Edit
  // ============================================================
  const handleOpenEdit = () => {
    if (!task) return;
    editForm.setFieldsValue({
      demandCode: task.demandCode,
      system: task.system,
      module: task.module,
      demandType: task.demandType,
      priority: task.priority,
      proposer: task.proposer,
      description: task.description,
      plannedStartDate: task.plannedStartDate ? dayjs(task.plannedStartDate) : null,
      developer: task.developer,
      businessContact: task.businessContact || '',
      businessConsultant: task.businessConsultant || '',
      estimatedHours: task.estimatedHours,
      notes: task.notes || '',
      tags: task.tags?.join(', ') || '',
    });
    setEditModalVisible(true);
  };

  const handleSaveEdit = async () => {
    if (!task) return;
    try {
      const values = await editForm.validateFields();
      setSaving(true);
      const result = await ipc.invoke('task:update', task.id, {
        demandCode: values.demandCode,
        system: values.system,
        module: values.module,
        demandType: values.demandType,
        priority: values.priority,
        proposer: values.proposer,
        description: values.description,
        plannedStartDate: values.plannedStartDate ? (typeof values.plannedStartDate === 'string' ? values.plannedStartDate : dayjs(values.plannedStartDate).format('YYYY-MM-DD')) : '',
        developer: values.developer,
        businessContact: values.businessContact || '',
        businessConsultant: values.businessConsultant || '',
        estimatedHours: values.estimatedHours || null,
        notes: values.notes || '',
        tags: values.tags ? String(values.tags).split(',').map((t: string) => t.trim()).filter(Boolean) : [],
      });
      if (result.success) {
        message.success('任务已更新');
        setEditModalVisible(false);
        loadTask();
      } else {
        message.error(result.error || '更新失败');
      }
    } catch (e: any) {
      if (e?.errorFields) return; // validation
      message.error(e.message || '更新异常');
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // Status transition
  // ============================================================
  const handleStatusChange = async (newStatus: TaskStatus) => {
    if (!task) return;
    try {
      const result = await ipc.invoke('task:update', task.id, { status: newStatus });
      if (result.success) {
        message.success(`状态已更新为 ${TASK_STATUS_LABELS[newStatus]}`);
        loadTask();
      } else {
        message.error(result.error || '状态更新失败');
      }
    } catch (e: any) {
      message.error(e.message || '状态更新异常');
    }
  };

  // ============================================================
  // Phase editing
  // ============================================================
  const handleOpenPhaseEdit = (phase: any) => {
    setEditingPhase(phase);
    phaseForm.setFieldsValue({
      plannedDate: phase.plannedDate ? dayjs(phase.plannedDate) : null,
      actualDate: phase.actualDate ? dayjs(phase.actualDate) : null,
      conclusion: phase.conclusion || '',
    });
    setPhaseEditModal(true);
  };

  const handleSavePhase = async () => {
    if (!task || !editingPhase) return;
    try {
      const values = await phaseForm.validateFields();
      const result = await ipc.invoke('task:updatePhase', task.id, editingPhase.phase, {
        plannedDate: values.plannedDate ? dayjs(values.plannedDate).format('YYYY-MM-DD') : null,
        actualDate: values.actualDate ? dayjs(values.actualDate).format('YYYY-MM-DD') : null,
        conclusion: values.conclusion || null,
      });
      if (result.success) {
        message.success('阶段已更新');
        setPhaseEditModal(false);
        loadTask();
      } else {
        message.error(result.error || '阶段更新失败');
      }
    } catch { /* validation */ }
  };

  // ============================================================
  // Delete
  // ============================================================
  const handleDelete = async () => {
    if (!task) return;
    setDeleteLoading(true);
    try {
      const result = await ipc.invoke('task:delete', task.id);
      if (result.success) {
        message.success('任务已删除');
        navigate('/tasks', { replace: true });
      } else {
        message.error(result.error || '删除失败');
        setDeleteLoading(false);
      }
    } catch (e: any) {
      message.error(e.message || '删除异常');
      setDeleteLoading(false);
    }
  };

  // ============================================================
  // Add comment
  // ============================================================
  const handleAddComment = async () => {
    if (!task || !commentText.trim()) return;
    setCommentLoading(true);
    try {
      const result = await ipc.invoke('comment:create', {
        taskId: task.id,
        content: commentText.trim(),
        author: user?.displayName || user?.username || 'system',
        attachments: [],
      });
      if (result.success) {
        setCommentText('');
        message.success('评论已添加');
        const cmtResult = await ipc.invoke('comment:list', task.id);
        if (cmtResult.success && cmtResult.data) setComments(cmtResult.data as any[]);
      } else {
        message.error(result.error || '评论添加失败');
      }
    } catch (e: any) {
      message.error(e.message || '评论异常');
    } finally {
      setCommentLoading(false);
    }
  };

  // ============================================================
  // Render
  // ============================================================
  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}>
        <Spin indicator={<LoadingOutlined spin />} size="large" />
      </div>
    );
  }

  if (!task) {
    return (
      <div style={{ textAlign: 'center', padding: 80 }}>
        <Empty description="任务不存在或已被删除" />
        <Button type="primary" style={{ marginTop: 16 }} onClick={() => navigate('/tasks')}>
          返回任务中心
        </Button>
      </div>
    );
  }

  const transitions = STATUS_TRANSITIONS[task.status] || [];

  return (
    <div>
      {/* ============================================================ */}
      {/* Header */}
      {/* ============================================================ */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <Space size={16} align="center">
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)} title="返回" />
          <div>
            <Space size={8} style={{ marginBottom: 4 }}>
              <Tag color={STATUS_COLORS[task.status]} style={{ fontSize: 13, padding: '2px 10px', borderRadius: 4 }}>
                {TASK_STATUS_LABELS[task.status]}
              </Tag>
              <Tag color={PRIORITY_COLORS[task.priority]} style={{ fontSize: 13, padding: '2px 10px', borderRadius: 4 }}>
                {PRIORITY_LABELS[task.priority]}
              </Tag>
              <Title level={4} style={{ margin: 0 }}>{task.demandCode}</Title>
            </Space>
            <div style={{ marginTop: 4 }}>
              <Text type="secondary">{task.projectName ? `所属项目: ${task.projectName}` : ''}</Text>
            </div>
          </div>
        </Space>

        <Space>
          {/* Status transition */}
          {transitions.length > 0 && (
            <Select
              value={task.status}
              onChange={handleStatusChange}
              size="middle"
              style={{ width: 140 }}
              options={[
                { value: task.status, label: TASK_STATUS_LABELS[task.status], disabled: true },
                { type: 'divider' } as any,
                ...transitions.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] })),
              ]}
              dropdownRender={(menu) => (
                <div>
                  <div style={{ padding: '6px 12px', fontSize: 12, color: '#8c8c8c' }}>流转到:</div>
                  {menu}
                </div>
              )}
            />
          )}
          {canEdit && (
            <Button type="primary" icon={<EditOutlined />} onClick={handleOpenEdit}>
              编辑任务
            </Button>
          )}
          {canDelete && (
            <Popconfirm title="确认删除此任务？" description="此操作不可恢复" onConfirm={handleDelete} okText="删除" cancelText="取消" okButtonProps={{ danger: true }}>
              <Button danger icon={<DeleteOutlined />} loading={deleteLoading}>删除</Button>
            </Popconfirm>
          )}
        </Space>
      </div>

      {/* ============================================================ */}
      {/* Main content — Tabs */}
      {/* ============================================================ */}
      <Tabs defaultActiveKey="info" items={[
        // ---- Tab 1: Basic Info ----
        {
          key: 'info',
          label: '基本信息',
          children: (
            <div>
              <Descriptions bordered column={{ xs: 1, sm: 2, md: 3 }} size="small" style={{ marginBottom: 24 }}>
                <Descriptions.Item label="需求编码" span={3}>
                  <Text strong style={{ fontSize: 15 }}>{task.demandCode}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="所属系统">{task.system || '-'}</Descriptions.Item>
                <Descriptions.Item label="功能模块">{task.module || '-'}</Descriptions.Item>
                <Descriptions.Item label="需求类型">{DEMAND_TYPE_LABELS[task.demandType] || task.demandType}</Descriptions.Item>
                <Descriptions.Item label="需求提出人">{task.proposer || '-'}</Descriptions.Item>
                <Descriptions.Item label="开发负责人">
                  <Tag color="blue">{task.developer || '-'}</Tag>
                </Descriptions.Item>
                <Descriptions.Item label="业务对接人">{task.businessContact || '-'}</Descriptions.Item>
                <Descriptions.Item label="业务顾问">{task.businessConsultant || '-'}</Descriptions.Item>
                <Descriptions.Item label="计划开始日期">
                  {task.plannedStartDate || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="预估耗时">
                  {task.estimatedHours ? `${task.estimatedHours} 小时` : '-'}
                </Descriptions.Item>
                <Descriptions.Item label="实际耗时">
                  <Text strong style={{ color: '#1677ff' }}>{task.actualHours || 0} 小时</Text>
                </Descriptions.Item>
                {task.notes && (
                  <Descriptions.Item label="备注" span={3}>
                    <Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{task.notes}</Paragraph>
                  </Descriptions.Item>
                )}
                {task.tags && task.tags.length > 0 && (
                  <Descriptions.Item label="标签" span={3}>
                    <Space size={4}>
                      {task.tags.map((tag: string) => <Tag key={tag}>{tag}</Tag>)}
                    </Space>
                  </Descriptions.Item>
                )}
                <Descriptions.Item label="创建时间">{new Date(task.createdAt).toLocaleString('zh-CN')}</Descriptions.Item>
                <Descriptions.Item label="更新时间" span={2}>{new Date(task.updatedAt).toLocaleString('zh-CN')}</Descriptions.Item>
              </Descriptions>

              {/* Description */}
              <Card title="需求描述" size="small" style={{ marginBottom: 24 }}>
                <Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>
                  {task.description || '暂无描述'}
                </Paragraph>
              </Card>
            </div>
          ),
        },

        // ---- Tab 2: Phase Timeline ----
        {
          key: 'phases',
          label: `阶段时间线 (${(task.phases || []).length})`,
          children: (
            <div>
              {task.phases && task.phases.length > 0 ? (
                <Timeline
                  items={task.phases.map((phase: any) => {
                    const phaseName = phase.phase || phase.phaseName || '';
                    const phaseLabel = PHASE_LABELS[phaseName] || phaseName;
                    const hasActual = !!phase.actualDate;
                    const hasPlanned = !!phase.plannedDate;
                    return {
                      color: hasActual ? '#52c41a' : hasPlanned ? '#1677ff' : '#d9d9d9',
                      dot: hasActual ? <CheckCircleOutlined style={{ fontSize: 16, color: '#52c41a' }} /> :
                           hasPlanned ? <ClockCircleOutlined style={{ fontSize: 16, color: '#1677ff' }} /> :
                                        <ClockCircleOutlined style={{ fontSize: 16, color: '#d9d9d9' }} />,
                      children: (
                        <div style={{ paddingBottom: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text strong style={{ fontSize: 15 }}>{phaseLabel}</Text>
                            {canEdit && (
                              <Button type="link" size="small" icon={<EditOutlined />}
                                onClick={() => handleOpenPhaseEdit(phase)}>
                                编辑
                              </Button>
                            )}
                          </div>
                          <div style={{ marginTop: 4 }}>
                            {hasPlanned ? (
                              <Text type="secondary">计划: {phase.plannedDate}</Text>
                            ) : (
                              <Text type="secondary">计划: 未设置</Text>
                            )}
                          </div>
                          <div>
                            {hasActual ? (
                              <Text style={{ color: '#52c41a' }}>
                                <CheckCircleOutlined style={{ marginRight: 4 }} />
                                已完成: {phase.actualDate}
                              </Text>
                            ) : (
                              <Text type="warning">
                                <ClockCircleOutlined style={{ marginRight: 4 }} />
                                进行中
                              </Text>
                            )}
                          </div>
                          {phase.conclusion && (
                            <div style={{ marginTop: 4, padding: '4px 8px', background: '#f6ffed', borderRadius: 4, borderLeft: '3px solid #52c41a' }}>
                              <Text style={{ fontSize: 13 }}>{phase.conclusion}</Text>
                            </div>
                          )}
                        </div>
                      ),
                    };
                  })}
                  style={{ padding: '0 12px' }}
                />
              ) : (
                <Empty description="暂无阶段数据" />
              )}
            </div>
          ),
        },

        // ---- Tab 3: Comments ----
        {
          key: 'comments',
          label: `评论 (${comments.length})`,
          children: (
            <div>
              {/* Add comment */}
              <div style={{ marginBottom: 24, padding: 16, background: '#fafafa', borderRadius: 8 }}>
                <Input.TextArea
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="输入评论内容..."
                  style={{ marginBottom: 12 }}
                />
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  loading={commentLoading}
                  disabled={!commentText.trim()}
                  onClick={handleAddComment}
                >
                  发送评论
                </Button>
              </div>

              {/* Comment list */}
              {comments.length === 0 ? (
                <Empty description="暂无评论" />
              ) : (
                <List
                  dataSource={comments}
                  renderItem={(cmt: any) => (
                    <List.Item
                      style={{ padding: '12px 16px', borderRadius: 8, marginBottom: 8, background: '#fafafa' }}
                    >
                      <List.Item.Meta
                        avatar={
                          <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#1677ff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 600 }}>
                            {(cmt.author || '?').charAt(0).toUpperCase()}
                          </div>
                        }
                        title={
                          <Space>
                            <Text strong>{cmt.author}</Text>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              {cmt.createdAt ? new Date(cmt.createdAt).toLocaleString('zh-CN') : ''}
                            </Text>
                          </Space>
                        }
                        description={
                          <Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap', marginTop: 4 }}>
                            {cmt.content}
                          </Paragraph>
                        }
                      />
                    </List.Item>
                  )}
                />
              )}
            </div>
          ),
        },

        // ---- Tab 4: Operation History ----
        {
          key: 'history',
          label: `操作历史 (${history.length})`,
          children: (
            <div>
              {history.length === 0 ? (
                <Empty description="暂无操作记录" />
              ) : (
                <Timeline
                  items={history.map((h: any) => ({
                    color: h.operationType === 'CREATE' ? '#52c41a' :
                           h.operationType === 'STATUS_CHANGE' ? '#fa8c16' :
                           h.operationType === 'EDIT' ? '#1677ff' :
                           h.operationType === 'DELETE' ? '#ff4d4f' : '#8c8c8c',
                    children: (
                      <div style={{ paddingBottom: 8 }}>
                        <Space size={8}>
                          <Tag color={h.operationType === 'CREATE' ? 'green' :
                                h.operationType === 'STATUS_CHANGE' ? 'orange' :
                                h.operationType === 'EDIT' ? 'blue' :
                                h.operationType === 'DELETE' ? 'red' : 'default'}>
                            {h.operationType === 'CREATE' ? '创建' :
                             h.operationType === 'STATUS_CHANGE' ? '状态变更' :
                             h.operationType === 'EDIT' ? '编辑' :
                             h.operationType === 'DELETE' ? '删除' :
                             h.operationType === 'COMMENT' ? '评论' : h.operationType}
                          </Tag>
                          <Text style={{ fontWeight: 500 }}>{h.operator || '系统'}</Text>
                          <Text type="secondary">{h.operatedAt ? new Date(h.operatedAt).toLocaleString('zh-CN') : ''}</Text>
                        </Space>
                        {h.notes && (
                          <div style={{ marginTop: 4, paddingLeft: 4 }}>
                            <Text type="secondary">{h.notes}</Text>
                          </div>
                        )}
                        {h.changes && (() => {
                          try {
                            const changes = typeof h.changes === 'string' ? JSON.parse(h.changes) : h.changes;
                            return Object.entries(changes).slice(0, 3).map(([key, val]: [string, any]) => (
                              <div key={key} style={{ fontSize: 12, color: '#595959', marginTop: 2, paddingLeft: 4 }}>
                                {key}: {String(val?.old ?? '')} → {String(val?.new ?? '')}
                              </div>
                            ));
                          } catch { return null; }
                        })()}
                      </div>
                    ),
                  }))}
                  style={{ padding: '0 12px' }}
                />
              )}
            </div>
          ),
        },
      ]} />

      {/* ============================================================ */}
      {/* Edit Modal */}
      {/* ============================================================ */}
      <Modal
        title="编辑任务"
        open={editModalVisible}
        onOk={handleSaveEdit}
        onCancel={() => setEditModalVisible(false)}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        width={800}
        destroyOnClose
      >
        <Form form={editForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="demandCode" label="需求编码" rules={[{ required: true }]}>
                <Input placeholder="REQ-系统-模块-001" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="system" label="所属系统" rules={[{ required: true }]}>
                <Input placeholder="如：资产管理平台" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="module" label="功能模块" rules={[{ required: true }]}>
                <Input placeholder="如：折旧模块" />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="demandType" label="需求类型" rules={[{ required: true }]}>
                <Select placeholder="选择类型">
                  {Object.entries(DEMAND_TYPE_LABELS).map(([v, l]) => (
                    <Select.Option key={v} value={v}>{l}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="priority" label="优先级" rules={[{ required: true }]}>
                <Select placeholder="选择优先级">
                  {Object.entries(PRIORITY_LABELS).map(([v, l]) => (
                    <Select.Option key={v} value={v}>{l}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="proposer" label="需求提出人" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="developer" label="开发负责人" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="plannedStartDate" label="计划开始日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="需求描述" rules={[{ required: true }]}>
            <Input.TextArea rows={3} />
          </Form.Item>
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
            <Col span={8}>
              <Form.Item name="estimatedHours" label="预估耗时(h)">
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item name="tags" label="标签（逗号分隔）">
                <Input placeholder="标签1, 标签2" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      {/* ============================================================ */}
      {/* Phase Edit Modal */}
      {/* ============================================================ */}
      <Modal
        title={`编辑阶段 — ${editingPhase ? (PHASE_LABELS[editingPhase.phase] || editingPhase.phase) : ''}`}
        open={phaseEditModal}
        onOk={handleSavePhase}
        onCancel={() => setPhaseEditModal(false)}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={phaseForm} layout="vertical">
          <Form.Item name="plannedDate" label="计划日期">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="actualDate" label="实际日期">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="conclusion" label="结论">
            <Input.TextArea rows={3} placeholder="阶段结论或备注" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
