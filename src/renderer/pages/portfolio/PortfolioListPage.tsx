import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Typography, Button, Space, Table, Tag, Modal, Form, Input, Select,
  message, Popconfirm, Empty, Row, Col, Statistic, Spin, Descriptions, Input as AntInput,
  DatePicker,
} from 'antd';
import dayjs from 'dayjs';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, FolderOutlined,
  ProjectOutlined, TeamOutlined, ArrowLeftOutlined,
  ClockCircleOutlined, CheckCircleOutlined, SearchOutlined,
  DownloadOutlined,
} from '@ant-design/icons';
import type { Portfolio, Project } from '@shared/types/portfolio';
import type { PortfolioStatus } from '@shared/types/common';
import { PORTFOLIO_STATUS_LABELS } from '@shared/types/common';
import { ipc } from '../../ipc';
import { useAuthStore } from '../../stores/auth.store';

const { Title, Text } = Typography;

const STATUS_COLORS: Record<PortfolioStatus, string> = {
  PLANNING: 'default', IN_PROGRESS: 'processing', COMPLETED: 'success', ARCHIVED: 'default',
};

export function PortfolioListPage() {
  const { id: portfolioId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canManage = user?.role === 'system_admin' || user?.role === 'project_manager';

  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingPortfolio, setEditingPortfolio] = useState<Portfolio | null>(null);
  const [form] = Form.useForm();

  // Search & pagination
  const [searchText, setSearchText] = useState('');
  const [listPagination, setListPagination] = useState({ current: 1, pageSize: 10 });
  const [detailPagination, setDetailPagination] = useState({ current: 1, pageSize: 10 });

  // Portfolio detail state
  const [selectedPortfolio, setSelectedPortfolio] = useState<Portfolio | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Create project modal
  const [createProjectModalVisible, setCreateProjectModalVisible] = useState(false);
  const [projectForm] = Form.useForm();

  // Export
  const [exporting, setExporting] = useState(false);
  const handleExportProjects = () => {
    if (projects.length === 0) { message.warning('当前无项目可导出'); return; }
    setExporting(true);
    try {
      const headers = ['项目名称', '所属系统', '负责人', '状态', '计划开始日期', '计划结束日期', '描述'];
      const rows = projects.map((p) => [
        p.name,
        (p as any).system || '',
        p.manager || '',
        PORTFOLIO_STATUS_LABELS[p.status] || p.status,
        (p as any).plannedStartDate || '',
        (p as any).plannedEndDate || '',
        ((p as any).description || '').replace(/"/g, '""'),
      ]);
      const csvContent = '﻿' + [headers.join(','), ...rows.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedPortfolio?.name || '项目集'}_项目清单_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      message.success('导出成功（CSV格式，可用Excel打开）');
    } catch (e: any) {
      message.error('导出失败: ' + (e.message || e));
    } finally {
      setExporting(false);
    }
  };

  const fetchPortfolios = useCallback(async () => {
    setLoading(true);
    try {
      const result = await ipc.invoke('portfolio:list');
      if (result.success && result.data) setPortfolios(result.data);
    } catch { message.error('加载项目集列表失败'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchPortfolios(); }, [fetchPortfolios]);

  // Load portfolio detail if :id is in route
  useEffect(() => {
    if (portfolioId) {
      setDetailLoading(true);
      Promise.all([
        ipc.invoke('portfolio:get', portfolioId),
        ipc.invoke('project:list', { portfolioId }),
      ]).then(([portResult, projResult]) => {
        if (portResult.success && portResult.data) {
          setSelectedPortfolio(portResult.data);
        } else {
          message.error('项目集不存在');
          navigate('/portfolios');
        }
        if (projResult.success && projResult.data) {
          setProjects(projResult.data);
        }
        setDetailLoading(false);
      }).catch(() => {
        setDetailLoading(false);
        navigate('/portfolios');
      });
    } else {
      setSelectedPortfolio(null);
      setProjects([]);
    }
  }, [portfolioId, navigate]);

  const handleCreate = () => { setEditingPortfolio(null); form.resetFields(); setModalVisible(true); };
  const handleEdit = (portfolio: Portfolio) => {
    setEditingPortfolio(portfolio);
    form.setFieldsValue({ name: portfolio.name, description: portfolio.description, manager: portfolio.manager, status: portfolio.status });
    setModalVisible(true);
  };
  const handleDelete = async (id: string) => {
    const result = await ipc.invoke('portfolio:delete', id);
    if (result.success) { message.success('项目集已删除'); fetchPortfolios(); }
    else { message.error(result.error || '删除失败'); }
  };
  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (editingPortfolio) {
        const result = await ipc.invoke('portfolio:update', editingPortfolio.id, values);
        if (result.success) { message.success('项目集已更新'); setModalVisible(false); fetchPortfolios(); }
        else { message.error(result.error || '更新失败'); }
      } else {
        const result = await ipc.invoke('portfolio:create', { ...values, manager: user?.displayName || user?.username || 'admin' });
        if (result.success) { message.success('项目集创建成功'); setModalVisible(false); fetchPortfolios(); }
        else { message.error(result.error || '创建失败'); }
      }
    } catch { /* validation */ }
  };

  const filteredPortfolios = useMemo(() => {
    if (!searchText) return portfolios;
    const q = searchText.toLowerCase();
    return portfolios.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      p.description?.toLowerCase().includes(q) ||
      p.manager?.toLowerCase().includes(q)
    );
  }, [portfolios, searchText]);

  const paginatedPortfolios = useMemo(() => {
    const start = (listPagination.current - 1) * listPagination.pageSize;
    return filteredPortfolios.slice(start, start + listPagination.pageSize);
  }, [filteredPortfolios, listPagination]);

  const stats = {
    total: portfolios.length,
    inProgress: portfolios.filter((p) => p.status === 'IN_PROGRESS').length,
    completed: portfolios.filter((p) => p.status === 'COMPLETED').length,
    planning: portfolios.filter((p) => p.status === 'PLANNING').length,
  };

  // Detail view pagination
  const paginatedProjects = useMemo(() => {
    const start = (detailPagination.current - 1) * detailPagination.pageSize;
    return projects.slice(start, start + detailPagination.pageSize);
  }, [projects, detailPagination]);

  const portfolioColumns = [
    {
      title: '项目集名称', dataIndex: 'name', key: 'name',
      render: (text: string, record: Portfolio) => (
        <a onClick={() => navigate(`/portfolios/${record.id}`)}><FolderOutlined style={{ marginRight: 8, color: '#1677ff' }} />{text}</a>
      ),
    },
    { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true, render: (text?: string) => text || '-' },
    { title: '负责人', dataIndex: 'manager', key: 'manager' },
    { title: '状态', dataIndex: 'status', key: 'status', render: (status: PortfolioStatus) => <Tag color={STATUS_COLORS[status]}>{PORTFOLIO_STATUS_LABELS[status]}</Tag> },
    { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', render: (val: string) => new Date(val).toLocaleDateString('zh-CN') },
    ...(canManage ? [{
      title: '操作', key: 'actions',
      render: (_: unknown, record: Portfolio) => (
        <Space size={4}>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)}>编辑</Button>
          <Popconfirm title="确定要删除此项目集吗？" onConfirm={() => handleDelete(record.id)} okText="确定" cancelText="取消">
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>删除</Button>
          </Popconfirm>
        </Space>
      ),
    }] : []),
  ];

  const projectColumns = [
    {
      title: '项目名称', dataIndex: 'name', key: 'name',
      render: (text: string, record: Project) => (
        <a onClick={() => navigate(`/projects/${record.id}`)}><ProjectOutlined style={{ marginRight: 8, color: '#1677ff' }} />{text}</a>
      ),
    },
    { title: '系统', dataIndex: 'system', key: 'system', width: 120 },
    { title: '负责人', dataIndex: 'manager', key: 'manager', width: 100 },
    { title: '状态', dataIndex: 'status', key: 'status', width: 100, render: (status: PortfolioStatus) => <Tag color={STATUS_COLORS[status]}>{PORTFOLIO_STATUS_LABELS[status]}</Tag> },
    { title: '计划开始', dataIndex: 'planned_start_date', key: 'psd', width: 110, render: (v?: string) => v || '-' },
    { title: '计划结束', dataIndex: 'planned_end_date', key: 'ped', width: 110, render: (v?: string) => v || '-' },
  ];

  // === Portfolio Detail View ===
  if (portfolioId && selectedPortfolio) {
    const projStats = {
      total: projects.length,
      inProgress: projects.filter((p) => p.status === 'IN_PROGRESS').length,
      completed: projects.filter((p) => p.status === 'COMPLETED').length,
      planning: projects.filter((p) => p.status === 'PLANNING').length,
    };

    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/portfolios')}>返回列表</Button>
            <Title level={4} style={{ margin: 0 }}>
              <FolderOutlined style={{ marginRight: 8, color: '#1677ff' }} />{selectedPortfolio.name}
            </Title>
            <Tag color={STATUS_COLORS[selectedPortfolio.status]}>{PORTFOLIO_STATUS_LABELS[selectedPortfolio.status]}</Tag>
          </Space>
          {canManage && (
            <Button icon={<EditOutlined />} onClick={() => { setEditingPortfolio(selectedPortfolio); form.setFieldsValue({ name: selectedPortfolio.name, description: selectedPortfolio.description, manager: selectedPortfolio.manager, status: selectedPortfolio.status }); setModalVisible(true); }}>编辑</Button>
          )}
        </div>

        {/* Portfolio info */}
        <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="负责人">{selectedPortfolio.manager}</Descriptions.Item>
          <Descriptions.Item label="描述">{selectedPortfolio.description || '-'}</Descriptions.Item>
        </Descriptions>

        {/* Project stats */}
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={6}><Card size="small" style={{ background: 'linear-gradient(135deg, #e6f4ff, #bae0ff)', border: 'none', borderRadius: 10 }} styles={{ body: { padding: '16px 20px' } }}><Statistic title="项目总数" value={projStats.total} prefix={<FolderOutlined style={{ color: '#1677ff' }} />} /></Card></Col>
          <Col span={6}><Card size="small" style={{ background: 'linear-gradient(135deg, #fffbe6, #fff1b8)', border: 'none', borderRadius: 10 }} styles={{ body: { padding: '16px 20px' } }}><Statistic title="进行中" value={projStats.inProgress} prefix={<ClockCircleOutlined style={{ color: '#faad14' }} />} valueStyle={{ color: '#faad14' }} /></Card></Col>
          <Col span={6}><Card size="small" style={{ background: 'linear-gradient(135deg, #f0f5ff, #d6e4ff)', border: 'none', borderRadius: 10 }} styles={{ body: { padding: '16px 20px' } }}><Statistic title="规划中" value={projStats.planning} prefix={<ProjectOutlined style={{ color: '#1677ff' }} />} valueStyle={{ color: '#1677ff' }} /></Card></Col>
          <Col span={6}><Card size="small" style={{ background: 'linear-gradient(135deg, #f6ffed, #d9f7be)', border: 'none', borderRadius: 10 }} styles={{ body: { padding: '16px 20px' } }}><Statistic title="已完成" value={projStats.completed} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} valueStyle={{ color: '#52c41a' }} /></Card></Col>
        </Row>

        {/* Projects table */}
        <Card title={`项目列表 (${projects.length})`} extra={
          <Space>
            <Button icon={<DownloadOutlined />} size="small" onClick={handleExportProjects} loading={exporting}>导出</Button>
            {canManage && <Button type="primary" icon={<PlusOutlined />} size="small" onClick={() => { projectForm.resetFields(); setCreateProjectModalVisible(true); }}>新建项目</Button>}
          </Space>
        }>
          {detailLoading ? <Spin style={{ display: 'block', margin: '40px auto' }} /> : (
            projects.length === 0 ? <Empty description="暂无项目" /> : (
              <Table columns={projectColumns} dataSource={paginatedProjects} rowKey="id" size="small" scroll={{ y: 360 }}
                pagination={{
                  current: detailPagination.current, pageSize: detailPagination.pageSize,
                  total: projects.length, showSizeChanger: true,
                  showTotal: (total) => `共 ${total} 个`,
                  onChange: (page, pageSize) => setDetailPagination({ current: page, pageSize }),
                }}
              />
            )
          )}
        </Card>

        {/* Edit Portfolio Modal */}
        <Modal title="编辑项目集" open={modalVisible} onOk={handleSubmit} onCancel={() => setModalVisible(false)} okText="保存" cancelText="取消" destroyOnClose>
          <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
            <Form.Item name="name" label="项目集名称" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="description" label="描述"><Input.TextArea rows={3} /></Form.Item>
            <Form.Item name="manager" label="负责人"><Input /></Form.Item>
            <Form.Item name="status" label="状态"><Select>{Object.entries(PORTFOLIO_STATUS_LABELS).map(([v, l]) => <Select.Option key={v} value={v}>{l}</Select.Option>)}</Select></Form.Item>
          </Form>
        </Modal>

        {/* Create Project Modal */}
        <Modal title="新建项目" open={createProjectModalVisible} onOk={async () => {
          try {
            const values = await projectForm.validateFields();
            const result = await ipc.invoke('project:create', {
              portfolioId: selectedPortfolio.id,
              name: values.name,
              system: values.system,
              description: values.description || null,
              manager: user?.displayName || user?.username || 'admin',
              status: values.status || 'PLANNING',
              plannedStartDate: values.plannedStartDate ? dayjs(values.plannedStartDate).format('YYYY-MM-DD') : null,
              plannedEndDate: values.plannedEndDate ? dayjs(values.plannedEndDate).format('YYYY-MM-DD') : null,
            });
            if (result.success) {
              message.success('项目创建成功');
              setCreateProjectModalVisible(false);
              // Refresh project list
              const projResult = await ipc.invoke('project:list', { portfolioId: selectedPortfolio.id });
              if (projResult.success && projResult.data) setProjects(projResult.data);
            } else {
              message.error(result.error || '创建项目失败');
            }
          } catch { /* validation */ }
        }} onCancel={() => setCreateProjectModalVisible(false)} okText="创建" cancelText="取消" destroyOnClose width={600}>
          <Form form={projectForm} layout="vertical" style={{ marginTop: 16 }}>
            <Form.Item name="name" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
              <Input placeholder="如：固定资产折旧升级" />
            </Form.Item>
            <Form.Item name="system" label="所属系统" rules={[{ required: true, message: '请输入所属系统' }]}>
              <Input placeholder="如：资产管理平台" />
            </Form.Item>
            <Form.Item name="description" label="项目描述">
              <Input.TextArea rows={3} placeholder="项目概述..." />
            </Form.Item>
            <Form.Item name="status" label="状态" initialValue="PLANNING">
              <Select>
                {Object.entries(PORTFOLIO_STATUS_LABELS).map(([v, l]) => (
                  <Select.Option key={v} value={v}>{l}</Select.Option>
                ))}
              </Select>
            </Form.Item>
            <Space style={{ width: '100%' }} size={16}>
              <Form.Item name="plannedStartDate" label="计划开始日期">
                <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" placeholder="选择日期" />
              </Form.Item>
              <Form.Item name="plannedEndDate" label="计划结束日期">
                <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" placeholder="选择日期" />
              </Form.Item>
            </Space>
          </Form>
        </Modal>
      </div>
    );
  }

  // === List View ===
  return (
    <div className="page-enter">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>项目集管理</Title>
        {canManage && <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>新建项目集</Button>}
      </div>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}><Card size="small" style={{ background: 'linear-gradient(135deg, #e6f4ff, #bae0ff)', border: 'none', borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }} styles={{ body: { padding: '16px 20px' } }}><Statistic title="项目集总数" value={stats.total} prefix={<FolderOutlined style={{ color: '#1677ff' }} />} /></Card></Col>
        <Col span={6}><Card size="small" style={{ background: 'linear-gradient(135deg, #fffbe6, #fff1b8)', border: 'none', borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }} styles={{ body: { padding: '16px 20px' } }}><Statistic title="进行中" value={stats.inProgress} prefix={<ProjectOutlined style={{ color: '#faad14' }} />} valueStyle={{ color: '#faad14' }} /></Card></Col>
        <Col span={6}><Card size="small" style={{ background: 'linear-gradient(135deg, #f0f5ff, #d6e4ff)', border: 'none', borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }} styles={{ body: { padding: '16px 20px' } }}><Statistic title="规划中" value={stats.planning} prefix={<TeamOutlined style={{ color: '#1677ff' }} />} valueStyle={{ color: '#1677ff' }} /></Card></Col>
        <Col span={6}><Card size="small" style={{ background: 'linear-gradient(135deg, #f6ffed, #d9f7be)', border: 'none', borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }} styles={{ body: { padding: '16px 20px' } }}><Statistic title="已完成" value={stats.completed} prefix={<FolderOutlined style={{ color: '#52c41a' }} />} valueStyle={{ color: '#52c41a' }} /></Card></Col>
      </Row>
      {/* Search bar */}
      <Card style={{ marginBottom: 16 }} size="small" styles={{ body: { padding: '12px 16px' } }}>
        <Space wrap style={{ width: '100%' }}>
          <AntInput
            prefix={<SearchOutlined />}
            placeholder="搜索项目集名称/描述/负责人..."
            value={searchText}
            onChange={(e) => { setSearchText(e.target.value); setListPagination({ ...listPagination, current: 1 }); }}
            style={{ width: 300 }}
            allowClear
          />
          <Tag style={{ marginLeft: 'auto' }}>共 {filteredPortfolios.length} 个</Tag>
        </Space>
      </Card>

      <Card>
        {portfolios.length === 0 && !loading ? (
          <Empty description="暂无项目集">{canManage && <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>创建第一个项目集</Button>}</Empty>
        ) : (
          <Table columns={portfolioColumns} dataSource={paginatedPortfolios} rowKey="id" loading={loading} size="small"
            pagination={{
              current: listPagination.current, pageSize: listPagination.pageSize,
              total: filteredPortfolios.length, showSizeChanger: true,
              showTotal: (total) => `共 ${total} 个`,
              onChange: (page, pageSize) => setListPagination({ current: page, pageSize }),
            }}
          />
        )}
      </Card>
      <Modal title={editingPortfolio ? '编辑项目集' : '新建项目集'} open={modalVisible} onOk={handleSubmit} onCancel={() => setModalVisible(false)} okText={editingPortfolio ? '保存' : '创建'} cancelText="取消" destroyOnClose>
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="项目集名称" rules={[{ required: true }]}><Input placeholder="如：资产管理平台2026" /></Form.Item>
          <Form.Item name="description" label="描述"><Input.TextArea rows={3} placeholder="项目集概述..." /></Form.Item>
          <Form.Item name="manager" label="负责人"><Input /></Form.Item>
          <Form.Item name="status" label="状态" initialValue="PLANNING"><Select>{Object.entries(PORTFOLIO_STATUS_LABELS).map(([v, l]) => <Select.Option key={v} value={v}>{l}</Select.Option>)}</Select></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
