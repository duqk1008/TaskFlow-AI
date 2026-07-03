import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Typography, Descriptions, Tag, Space, Button, Row, Col, Statistic,
  Modal, Form, Input, Select, DatePicker, message, Spin, Empty, Table, Tooltip,
} from 'antd';
import {
  EditOutlined, ProjectOutlined, CheckCircleOutlined, ClockCircleOutlined,
  WarningOutlined, ArrowLeftOutlined, FolderOutlined, UnorderedListOutlined,
  IdcardOutlined, ImportOutlined, CopyOutlined,
} from '@ant-design/icons';
import type { Project, Portfolio } from '@shared/types/portfolio';
import type { PortfolioStatus, TaskStatus, TaskPriority } from '@shared/types/common';
import { PORTFOLIO_STATUS_LABELS, TASK_STATUS_LABELS, PRIORITY_LABELS } from '@shared/types/common';
import { ipc } from '../../ipc';
import { useAuthStore } from '../../stores/auth.store';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

const STATUS_COLORS: Record<PortfolioStatus, string> = {
  PLANNING: 'default', IN_PROGRESS: 'processing', COMPLETED: 'success', ARCHIVED: 'default',
};

const TASK_COLORS: Record<string, string> = {
  NOT_STARTED: '#d9d9d9', REQ_EVALUATING: '#91caff', SOLUTION_WRITING: '#4096ff',
  SOLUTION_REVIEWING: '#1677ff', DEVELOPING: '#faad14', TESTING: '#fa8c16',
  READY_TO_DEPLOY: '#73d13d', DEPLOYED: '#52c41a', CLOSED: '#8c8c8c', CANCELLED: '#ff7875',
  PENDING: '#b37feb', PROCESSING: '#1677ff', COMPLETED: '#52c41a',
};

const PRIORITY_TAG_COLORS: Record<string, string> = {
  P0: 'red', P1: 'orange', P2: 'blue', P3: 'default',
};

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canManage = user?.role === 'system_admin' || user?.role === 'project_manager';

  const [project, setProject] = useState<Project | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [form] = Form.useForm();

  // Task list state
  const [tasks, setTasks] = useState<any[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [taskPagination, setTaskPagination] = useState({ current: 1, pageSize: 10, total: 0 });

  const fetchProject = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const result = await ipc.invoke('project:get', id);
      if (result.success && result.data) {
        const proj = result.data as Project;
        setProject(proj);
        try {
          const portResult = await ipc.invoke('portfolio:get', proj.portfolioId);
          if (portResult.success && portResult.data) setPortfolio(portResult.data as Portfolio);
        } catch { /* okay */ }
      } else {
        message.error('项目不存在');
        navigate('/portfolios');
      }
    } catch { message.error('加载项目失败'); }
    finally { setLoading(false); }
  }, [id, navigate]);

  const fetchTasks = useCallback(async (page = 1, pageSize = 10) => {
    if (!id) return;
    setTasksLoading(true);
    try {
      const result = await ipc.invoke('task:list', {
        projectId: id,
        page,
        pageSize,
      });
      if (result.success && result.data) {
        setTasks(result.data.tasks || result.data.data || []);
        setTaskPagination({
          current: result.data.page || page,
          pageSize: result.data.pageSize || pageSize,
          total: result.data.total || result.data.tasks?.length || 0,
        });
      }
    } catch { /* ignore */ }
    finally { setTasksLoading(false); }
  }, [id]);

  useEffect(() => { fetchProject(); }, [fetchProject]);
  useEffect(() => { if (id) fetchTasks(); }, [id, fetchTasks]);

  const handleEdit = () => {
    if (!project) return;
    form.setFieldsValue({
      name: project.name, system: project.system, description: project.description,
      manager: project.manager, status: project.status,
      plannedStartDate: project.plannedStartDate ? dayjs(project.plannedStartDate) : undefined,
      plannedEndDate: project.plannedEndDate ? dayjs(project.plannedEndDate) : undefined,
    });
    setEditModalVisible(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      const data = { ...values, plannedStartDate: values.plannedStartDate?.format('YYYY-MM-DD'), plannedEndDate: values.plannedEndDate?.format('YYYY-MM-DD') };
      const result = await ipc.invoke('project:update', id!, data);
      if (result.success) { message.success('项目已更新'); setEditModalVisible(false); fetchProject(); }
      else { message.error(result.error || '更新失败'); }
    } catch { /* validation */ }
  };

  const taskColumns = [
    {
      title: '需求编码', dataIndex: 'demandCode', key: 'demandCode', width: 160,
      render: (text: string) => (
        <a onClick={() => navigate(`/tasks/${text}`)} style={{ fontFamily: 'monospace', fontSize: 12 }}>{text}</a>
      ),
    },
    { title: '需求描述', dataIndex: 'description', key: 'description', ellipsis: { showTitle: true }, width: 180 },
    { title: '优先级', dataIndex: 'priority', key: 'priority', width: 80,
      render: (p: TaskPriority) => <Tag color={PRIORITY_TAG_COLORS[p]}>{PRIORITY_LABELS[p]}</Tag>,
    },
    { title: '状态', dataIndex: 'status', key: 'status', width: 100,
      render: (s: TaskStatus) => <Tag color={TASK_COLORS[s]}>{TASK_STATUS_LABELS[s]}</Tag>,
    },
    { title: '负责人', dataIndex: 'developer', key: 'developer', width: 80 },
    { title: '计划开始', dataIndex: 'plannedStartDate', key: 'psd', width: 100, render: (v?: string) => v || '-' },
    { title: '目标上线', dataIndex: 'plannedEndDate', key: 'ped', width: 100, render: (v?: string) => v || '-' },
    { title: '实际耗时(h)', dataIndex: 'actualHours', key: 'ah', width: 90, render: (v?: number) => v ?? '-' },
  ];

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: 100 }}><Spin size="large" /></div>;
  if (!project) return <Empty description="项目不存在" />;

  // Calculate task stats
  const taskStats = {
    total: taskPagination.total,
    notStarted: tasks.filter((t: any) => t.status === 'NOT_STARTED').length,
    inProgress: tasks.filter((t: any) => ['DEVELOPING', 'TESTING', 'REQ_EVALUATING', 'SOLUTION_WRITING', 'SOLUTION_REVIEWING'].includes(t.status)).length,
    completed: tasks.filter((t: any) => ['DEPLOYED', 'CLOSED'].includes(t.status)).length,
  };

  return (
    <div>
      {/* Back + Title */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => portfolio ? navigate(`/portfolios/${portfolio.id}`) : navigate('/portfolios')}>返回</Button>
          <Title level={4} style={{ margin: 0 }}>
            <ProjectOutlined style={{ marginRight: 8, color: '#1677ff' }} />{project.name}
          </Title>
          <Tag color={STATUS_COLORS[project.status]}>{PORTFOLIO_STATUS_LABELS[project.status]}</Tag>
        </Space>
        {canManage && <Button icon={<EditOutlined />} onClick={handleEdit}>编辑</Button>}
      </div>

      {/* Project Info + Parent Portfolio */}
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={12}>
          <Card title="项目信息" size="small">
            <Descriptions column={1} size="small">
              <Descriptions.Item label={<span><IdcardOutlined style={{ marginRight: 4 }} />项目 ID</span>}>
                <Space>
                  <Text copyable={{ text: id, icon: [<CopyOutlined key="copy" />, <CopyOutlined key="copied" style={{ color: '#52c41a' }} />] }} code style={{ fontSize: 12 }}>{id}</Text>
                  <Tooltip title="复制 ID 用于导入任务">
                    <Button size="small" type="text" icon={<ImportOutlined />} onClick={() => {
                      navigator.clipboard.writeText(id || '');
                      message.success('项目 ID 已复制，前往任务中心进行导入');
                    }} />
                  </Tooltip>
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="所属系统">{project.system}</Descriptions.Item>
              <Descriptions.Item label="负责人">{project.manager}</Descriptions.Item>
              <Descriptions.Item label="计划开始">{project.plannedStartDate || '-'}</Descriptions.Item>
              <Descriptions.Item label="计划结束">{project.plannedEndDate || '-'}</Descriptions.Item>
              <Descriptions.Item label="描述">{project.description || '-'}</Descriptions.Item>
              <Descriptions.Item label="创建时间">{new Date(project.createdAt).toLocaleString('zh-CN')}</Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>
        <Col span={12}>
          <Card title="所属项目集" size="small">
            {portfolio ? (
              <Descriptions column={1} size="small">
                <Descriptions.Item label="项目集名称">
                  <a onClick={() => navigate(`/portfolios/${portfolio.id}`)}>
                    <FolderOutlined style={{ marginRight: 6, color: '#1677ff' }} />{portfolio.name}
                  </a>
                </Descriptions.Item>
                <Descriptions.Item label="描述">{portfolio.description || '-'}</Descriptions.Item>
                <Descriptions.Item label="负责人">{portfolio.manager}</Descriptions.Item>
                <Descriptions.Item label="状态">
                  <Tag color={STATUS_COLORS[portfolio.status]}>{PORTFOLIO_STATUS_LABELS[portfolio.status]}</Tag>
                </Descriptions.Item>
              </Descriptions>
            ) : <Text type="secondary">未知项目集</Text>}
          </Card>
        </Col>
      </Row>

      {/* Task Stats */}
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}><Card size="small"><Statistic title="任务总数" value={taskStats.total} prefix={<UnorderedListOutlined />} /></Card></Col>
        <Col span={6}><Card size="small"><Statistic title="未开始" value={taskStats.notStarted} valueStyle={{ color: '#8c8c8c' }} prefix={<ClockCircleOutlined />} /></Card></Col>
        <Col span={6}><Card size="small"><Statistic title="进行中" value={taskStats.inProgress} valueStyle={{ color: '#1677ff' }} prefix={<ClockCircleOutlined />} /></Card></Col>
        <Col span={6}><Card size="small"><Statistic title="已完成" value={taskStats.completed} valueStyle={{ color: '#52c41a' }} prefix={<CheckCircleOutlined />} /></Card></Col>
      </Row>

      {/* Task List Table */}
      <Card
        title={<Space><UnorderedListOutlined /> 任务列表 ({taskPagination.total})</Space>}
        size="small"
        extra={
          <Space>
            <Button size="small" icon={<ImportOutlined />} onClick={() => navigate(`/tasks?importProjectId=${id}`)}>
              导入任务
            </Button>
            <Button size="small" onClick={() => navigate('/tasks')}>
              查看全部
            </Button>
          </Space>
        }
      >
        <Table
          columns={taskColumns}
          dataSource={tasks}
          rowKey="id"
          loading={tasksLoading}
          size="small"
          scroll={{ x: 820, y: 400 }}
          pagination={{
            current: taskPagination.current,
            pageSize: taskPagination.pageSize,
            total: taskPagination.total,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条`,
            onChange: (page, pageSize) => fetchTasks(page, pageSize),
          }}
          locale={{ emptyText: <Empty description="暂无任务，请前往任务中心添加" /> }}
        />
      </Card>

      {/* Edit Modal */}
      <Modal title="编辑项目" open={editModalVisible} onOk={handleSave} onCancel={() => setEditModalVisible(false)} okText="保存" cancelText="取消" destroyOnClose>
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="项目名称" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="system" label="所属系统" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="description" label="描述"><Input.TextArea rows={3} /></Form.Item>
          <Form.Item name="manager" label="负责人"><Input /></Form.Item>
          <Form.Item name="status" label="状态"><Select>{Object.entries(PORTFOLIO_STATUS_LABELS).map(([v, l]) => <Select.Option key={v} value={v}>{l}</Select.Option>)}</Select></Form.Item>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="plannedStartDate" label="计划开始日期"><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="plannedEndDate" label="计划结束日期"><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
}
