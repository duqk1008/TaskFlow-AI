/**
 * TaskFlow — 任务详情弹窗（卡片式平铺布局 + DatePicker 日期选择）
 *
 * 替代 TaskDetailPage + TaskListPage 中的 Drawer，
 * 以 Modal 弹窗形式展示任务详情，采用卡片式平铺字段布局，
 * 日期字段使用 DatePicker 下拉选择，方便快速编辑。
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Modal, Typography, Button, Tag, Space, Tabs, Timeline, Form, Input, Select,
  DatePicker, InputNumber, message, Popconfirm, Row, Col, Divider, Empty, Spin,
  List, Card, Tooltip,
} from 'antd';
import {
  EditOutlined, DeleteOutlined, SendOutlined,
  ClockCircleOutlined, CheckCircleOutlined,
  PlusOutlined, ArrowLeftOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import {
  TASK_STATUS_LABELS, STATUS_TRANSITIONS,
  DEMAND_TYPE_LABELS, PRIORITY_LABELS, PRIORITY_COLORS, STATUS_COLORS,
} from '@shared/types/common';
import type { DemandType, Priority, TaskStatus } from '@shared/types/common';
import { ipc } from '../../ipc';

const { Text, Paragraph } = Typography;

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

interface TaskDetailModalProps {
  taskId: string | null;
  visible: boolean;
  onClose: () => void;
  onTaskUpdated: () => void;
  canEdit: boolean;
  canDelete: boolean;
  userDisplayName: string;
  /** 打开编辑模态框的回调 */
  onOpenEdit?: (task: TaskData) => void;
}

export function TaskDetailModal({
  taskId,
  visible,
  onClose,
  onTaskUpdated,
  canEdit,
  canDelete,
  userDisplayName,
  onOpenEdit,
}: TaskDetailModalProps) {
  const [task, setTask] = useState<TaskData | null>(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);

  // Phase edit
  const [phaseEditModal, setPhaseEditModal] = useState(false);
  const [editingPhase, setEditingPhase] = useState<any>(null);
  const [phaseForm] = Form.useForm();

  // Comments
  const [commentText, setCommentText] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);

  // Load data
  const loadData = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const [taskResult, histResult, cmtResult] = await Promise.all([
        ipc.invoke('task:get', taskId),
        ipc.invoke('history:list', taskId),
        ipc.invoke('comment:list', taskId),
      ]);
      if (taskResult.success && taskResult.data) {
        setTask(taskResult.data as unknown as TaskData);
      } else {
        message.error(taskResult.error || '加载任务失败');
      }
      if (histResult.success && histResult.data) setHistory(histResult.data as any[]);
      if (cmtResult.success && cmtResult.data) setComments(cmtResult.data as any[]);
    } catch (e: any) {
      message.error(e.message || '加载异常');
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    if (visible && taskId) loadData();
  }, [visible, taskId, loadData]);

  // ============================================================
  // Status transition
  // ============================================================
  const handleStatusChange = async (newStatus: TaskStatus) => {
    if (!task) return;
    try {
      const result = await ipc.invoke('task:update', task.id, {
        status: newStatus,
        operator: userDisplayName || 'system',
      });
      if (result.success) {
        message.success(`状态已更新为 ${TASK_STATUS_LABELS[newStatus]}`);
        loadData();
        onTaskUpdated();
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
        loadData();
        onTaskUpdated();
      } else {
        message.error(result.error || '阶段更新失败');
      }
    } catch { /* validation */ }
  };

  // ============================================================
  // Comments
  // ============================================================
  const handleAddComment = async () => {
    if (!task || !commentText.trim()) return;
    setCommentLoading(true);
    try {
      const result = await ipc.invoke('comment:create', {
        taskId: task.id,
        content: commentText.trim(),
        author: userDisplayName || 'system',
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
  // Delete
  // ============================================================
  const handleDelete = async () => {
    if (!task) return;
    try {
      const result = await ipc.invoke('task:delete', task.id);
      if (result.success) {
        message.success('任务已删除');
        onClose();
        onTaskUpdated();
      } else {
        message.error(result.error || '删除失败');
      }
    } catch (e: any) {
      message.error(e.message || '删除异常');
    }
  };

  if (!visible) return null;

  return (
    <>
      <Modal
        title={
          <Space size={12}>
            <Button icon={<ArrowLeftOutlined />} size="small" onClick={onClose} title="返回" />
            <span style={{ fontWeight: 600 }}>任务详情</span>
            {task && <Tag color={STATUS_COLORS[task.status]}>{TASK_STATUS_LABELS[task.status]}</Tag>}
            {task && <Tag color={PRIORITY_COLORS[task.priority]}>{PRIORITY_LABELS[task.priority]}</Tag>}
            {task && <Text strong style={{ fontSize: 15 }}>{task.demandCode}</Text>}
          </Space>
        }
        open={visible}
        onCancel={onClose}
        width="80vw"
        footer={null}
        destroyOnClose
        maskStyle={{ backdropFilter: 'blur(4px)' }}
        style={{ top: 24, maxWidth: 1100 }}
      >
        {loading ? (
          <div style={{ textAlign: 'center', padding: 60 }}>
            <Spin size="large" />
            <div style={{ marginTop: 16, color: '#8c8c8c' }}>加载中...</div>
          </div>
        ) : !task ? (
          <Empty description="任务不存在或已被删除" />
        ) : (
          <>
            {/* ================================================================ */}
            {/* 操作按钮栏 */}
            {/* ================================================================ */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: 16, padding: '8px 12px', background: '#fafafa', borderRadius: 6,
            }}>
              <Space>
                {/* 状态转换 */}
                {(STATUS_TRANSITIONS[task.status] || []).length > 0 && (
                  <Select
                    value={task.status}
                    onChange={handleStatusChange}
                    size="small"
                    style={{ width: 130 }}
                    options={[
                      { value: task.status, label: TASK_STATUS_LABELS[task.status], disabled: true },
                      ...(STATUS_TRANSITIONS[task.status] || []).map((s) => ({
                        value: s, label: TASK_STATUS_LABELS[s],
                      })),
                    ]}
                    dropdownRender={(menu) => (
                      <div>
                        <div style={{ padding: '4px 12px', fontSize: 12, color: '#8c8c8c' }}>流转到:</div>
                        {menu}
                      </div>
                    )}
                  />
                )}
              </Space>
              <Space>
                {canEdit && (
                  <Button size="small" icon={<EditOutlined />}
                    onClick={() => {
                      onClose();
                      if (onOpenEdit) onOpenEdit(task);
                    }}>
                    编辑
                  </Button>
                )}
                {canDelete && (
                  <Popconfirm title="确认删除此任务？" description="操作不可恢复"
                    onConfirm={handleDelete} okText="删除" cancelText="取消" okButtonProps={{ danger: true }}>
                    <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                  </Popconfirm>
                )}
              </Space>
            </div>

            {/* ================================================================ */}
            {/* 核心内容：Tabs */}
            {/* ================================================================ */}
            <Tabs
              defaultActiveKey="info"
              size="small"
              items={[
                // ---- Tab 1: 基本信息（卡片式平铺布局） ----
                {
                  key: 'info',
                  label: `基本信息`,
                  children: (
                    <div>
                      {/* 第一行：任务标识 */}
                      <Card size="small" style={{ marginBottom: 12 }}>
                        <Row gutter={[16, 12]}>
                          <Col span={8}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>需求编码</div>
                            <Text strong style={{ fontSize: 14 }}>{task.demandCode}</Text>
                          </Col>
                          <Col span={8}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>所属系统</div>
                            <Text>{task.system || '-'}</Text>
                          </Col>
                          <Col span={8}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>功能模块</div>
                            <Text>{task.module || '-'}</Text>
                          </Col>
                        </Row>
                      </Card>

                      {/* 第二行：类型与负责人 */}
                      <Card size="small" style={{ marginBottom: 12 }}>
                        <Row gutter={[16, 12]}>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>需求类型</div>
                            <Tag>{DEMAND_TYPE_LABELS[task.demandType] || task.demandType}</Tag>
                          </Col>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>优先级</div>
                            <Tag color={PRIORITY_COLORS[task.priority]}>{PRIORITY_LABELS[task.priority]}</Tag>
                          </Col>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>需求提出人</div>
                            <Text>{task.proposer || '-'}</Text>
                          </Col>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>开发负责人</div>
                            <Tag color="blue">{task.developer || '-'}</Tag>
                          </Col>
                        </Row>
                      </Card>

                      {/* 第三行：日期与工时 */}
                      <Card size="small" style={{ marginBottom: 12 }}>
                        <Row gutter={[16, 12]}>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>计划开始日期</div>
                            <DatePicker
                              value={task.plannedStartDate ? dayjs(task.plannedStartDate) : null}
                              style={{ width: '100%' }}
                              size="small"
                              onChange={async (date) => {
                                const val = date ? date.format('YYYY-MM-DD') : '';
                                const r = await ipc.invoke('task:update', task.id, {
                                  plannedStartDate: val,
                                  operator: userDisplayName || 'system',
                                });
                                if (r.success) { message.success('日期已更新'); loadData(); onTaskUpdated(); }
                                else { message.error(r.error || '更新失败'); }
                              }}
                            />
                          </Col>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>业务对接人</div>
                            <Text>{task.businessContact || '-'}</Text>
                          </Col>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>业务顾问</div>
                            <Text>{task.businessConsultant || '-'}</Text>
                          </Col>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>标签</div>
                            <Space size={2}>
                              {(task.tags || []).length > 0
                                ? task.tags.map((tag: string) => <Tag key={tag} style={{ fontSize: 11 }}>{tag}</Tag>)
                                : <Text type="secondary">-</Text>
                              }
                            </Space>
                          </Col>
                        </Row>
                      </Card>

                      {/* 第四行：耗时 */}
                      <Card size="small" style={{ marginBottom: 12 }}>
                        <Row gutter={[16, 12]}>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>预估耗时</div>
                            <Text>{task.estimatedHours ? `${task.estimatedHours}h` : '-'}</Text>
                          </Col>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>实际耗时</div>
                            <Text strong style={{ color: '#1677ff' }}>{task.actualHours || 0}h</Text>
                          </Col>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>创建时间</div>
                            <Text type="secondary" style={{ fontSize: 12 }}>{new Date(task.createdAt).toLocaleString('zh-CN')}</Text>
                          </Col>
                          <Col span={6}>
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 2 }}>更新时间</div>
                            <Text type="secondary" style={{ fontSize: 12 }}>{new Date(task.updatedAt).toLocaleString('zh-CN')}</Text>
                          </Col>
                        </Row>
                      </Card>

                      {/* 需求描述 */}
                      <Card size="small" title="需求描述" style={{ marginBottom: 12 }}>
                        <Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>
                          {task.description || '暂无描述'}
                        </Paragraph>
                      </Card>

                      {/* 备注 */}
                      {task.notes && (
                        <Card size="small" title="备注" style={{ marginBottom: 12 }}>
                          <Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                            {task.notes}
                          </Paragraph>
                        </Card>
                      )}
                    </div>
                  ),
                },

                // ---- Tab 2: 阶段时间线 ----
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
                              dot: hasActual
                                ? <CheckCircleOutlined style={{ fontSize: 16, color: '#52c41a' }} />
                                : hasPlanned
                                  ? <ClockCircleOutlined style={{ fontSize: 16, color: '#1677ff' }} />
                                  : <ClockCircleOutlined style={{ fontSize: 16, color: '#d9d9d9' }} />,
                              children: (
                                <div style={{ paddingBottom: 8 }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Text strong style={{ fontSize: 14 }}>{phaseLabel}</Text>
                                    {canEdit && (
                                      <Button type="link" size="small" onClick={() => handleOpenPhaseEdit(phase)}>
                                        编辑
                                      </Button>
                                    )}
                                  </div>
                                  <div style={{ marginTop: 4, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    {/* 计划日期（DatePicker 下拉选择） */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                      <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>计划:</Text>
                                      {canEdit ? (
                                        <DatePicker
                                          size="small"
                                          value={phase.plannedDate ? dayjs(phase.plannedDate) : undefined}
                                          style={{ width: 130 }}
                                          onChange={async (date) => {
                                            if (!task) return;
                                            const val = date ? date.format('YYYY-MM-DD') : null;
                                            await ipc.invoke('task:updatePhase', task.id, phaseName, { plannedDate: val });
                                            loadData();
                                            onTaskUpdated();
                                          }}
                                        />
                                      ) : (
                                        <Text style={{ fontSize: 12 }}>{phase.plannedDate || '未设置'}</Text>
                                      )}
                                    </div>
                                    {/* 实际日期（DatePicker 下拉选择） */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                      <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>实际:</Text>
                                      {canEdit ? (
                                        <DatePicker
                                          size="small"
                                          value={phase.actualDate ? dayjs(phase.actualDate) : undefined}
                                          style={{ width: 130 }}
                                          onChange={async (date) => {
                                            if (!task) return;
                                            const val = date ? date.format('YYYY-MM-DD') : null;
                                            await ipc.invoke('task:updatePhase', task.id, phaseName, { actualDate: val });
                                            loadData();
                                            onTaskUpdated();
                                          }}
                                        />
                                      ) : (
                                        <Text style={{
                                          fontSize: 12,
                                          color: hasActual ? '#52c41a' : '#faad14',
                                        }}>
                                          {hasActual ? phase.actualDate : '⏳ 进行中'}
                                        </Text>
                                      )}
                                    </div>
                                  </div>
                                  {phase.conclusion && (
                                    <div style={{
                                      marginTop: 6, padding: '4px 8px', background: '#f6ffed',
                                      borderRadius: 4, borderLeft: '3px solid #52c41a',
                                    }}>
                                      <Text style={{ fontSize: 12 }}>{phase.conclusion}</Text>
                                    </div>
                                  )}
                                </div>
                              ),
                            };
                          })}
                          style={{ padding: '0 8px' }}
                        />
                      ) : (
                        <Empty description="暂无阶段数据" />
                      )}
                    </div>
                  ),
                },

                // ---- Tab 3: 评论 ----
                {
                  key: 'comments',
                  label: `评论 (${comments.length})`,
                  children: (
                    <div>
                      {/* 添加评论 */}
                      <div style={{ marginBottom: 16, padding: 12, background: '#fafafa', borderRadius: 8 }}>
                        <Input.TextArea
                          rows={2}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="输入评论内容..."
                          style={{ marginBottom: 8 }}
                        />
                        <Button
                          type="primary" size="small" icon={<SendOutlined />}
                          loading={commentLoading}
                          disabled={!commentText.trim()}
                          onClick={handleAddComment}
                        >
                          发送评论
                        </Button>
                      </div>
                      {comments.length === 0 ? (
                        <Empty description="暂无评论" />
                      ) : (
                        <List
                          dataSource={comments}
                          renderItem={(cmt: any) => (
                            <List.Item style={{ padding: '8px 12px', borderRadius: 6, marginBottom: 6, background: '#fafafa' }}>
                              <List.Item.Meta
                                avatar={
                                  <div style={{
                                    width: 28, height: 28, borderRadius: '50%', background: '#1677ff',
                                    color: '#fff', display: 'flex', alignItems: 'center',
                                    justifyContent: 'center', fontSize: 12, fontWeight: 600,
                                  }}>
                                    {(cmt.author || '?').charAt(0).toUpperCase()}
                                  </div>
                                }
                                title={
                                  <Space size={8}>
                                    <Text strong style={{ fontSize: 13 }}>{cmt.author}</Text>
                                    <Text type="secondary" style={{ fontSize: 11 }}>
                                      {cmt.createdAt ? new Date(cmt.createdAt).toLocaleString('zh-CN') : ''}
                                    </Text>
                                  </Space>
                                }
                                description={
                                  <Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap', marginTop: 2, fontSize: 13 }}>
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

                // ---- Tab 4: 操作历史 ----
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
                              <div style={{ paddingBottom: 6 }}>
                                <Space size={6}>
                                  <Tag color={h.operationType === 'CREATE' ? 'green' :
                                        h.operationType === 'STATUS_CHANGE' ? 'orange' :
                                        h.operationType === 'EDIT' ? 'blue' :
                                        h.operationType === 'DELETE' ? 'red' : 'default'}
                                    style={{ fontSize: 11 }}>
                                    {h.operationType === 'CREATE' ? '创建' :
                                     h.operationType === 'STATUS_CHANGE' ? '状态变更' :
                                     h.operationType === 'EDIT' ? '编辑' :
                                     h.operationType === 'DELETE' ? '删除' :
                                     h.operationType === 'COMMENT' ? '评论' : h.operationType}
                                  </Tag>
                                  <Text style={{ fontWeight: 500, fontSize: 12 }}>{h.operator || '系统'}</Text>
                                  <Text type="secondary" style={{ fontSize: 11 }}>
                                    {h.operatedAt ? new Date(h.operatedAt).toLocaleString('zh-CN') : ''}
                                  </Text>
                                </Space>
                                {h.notes && (
                                  <div style={{ marginTop: 2, paddingLeft: 4 }}>
                                    <Text type="secondary" style={{ fontSize: 12 }}>{h.notes}</Text>
                                  </div>
                                )}
                                {h.changes && (() => {
                                  try {
                                    const changes = typeof h.changes === 'string' ? JSON.parse(h.changes) : h.changes;
                                    return Object.entries(changes).slice(0, 3).map(([key, val]: [string, any]) => (
                                      <div key={key} style={{ fontSize: 11, color: '#595959', marginTop: 1, paddingLeft: 4 }}>
                                        {key}: {String(val?.old ?? '')} → {String(val?.new ?? '')}
                                      </div>
                                    ));
                                  } catch { return null; }
                                })()}
                              </div>
                            ),
                          }))}
                          style={{ padding: '0 8px' }}
                        />
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </>
        )}
      </Modal>

      {/* Phase Edit Modal */}
      <Modal
        title={`编辑阶段 — ${editingPhase ? (PHASE_LABELS[editingPhase.phase] || editingPhase.phase) : ''}`}
        open={phaseEditModal}
        onOk={handleSavePhase}
        onCancel={() => setPhaseEditModal(false)}
        okText="保存" cancelText="取消" destroyOnClose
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
    </>
  );
}
