import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Card, Typography, Table, Button, Space, Tag, Modal, Form, Input, Select,
  DatePicker, InputNumber, message, Checkbox, Dropdown,
  Row, Col, Empty, Tooltip,
} from 'antd';
import dayjs from 'dayjs';
import {
  PlusOutlined, EditOutlined, DeleteOutlined,
  ReloadOutlined, ImportOutlined, UploadOutlined, DownloadOutlined,
  SettingOutlined, CheckSquareOutlined, ArrowUpOutlined, ArrowDownOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import {
  DEMAND_TYPE_LABELS, PRIORITY_LABELS, PRIORITY_COLORS, STATUS_COLORS,
  TASK_STATUS_LABELS, STATUS_TRANSITIONS,
} from '@shared/types/common';
import type { DemandType, Priority, TaskStatus } from '@shared/types/common';
import { ipc } from '../../ipc';
import { useAuthStore } from '../../stores/auth.store';
import { TaskDetailDrawer } from '../../components/task/TaskDetailDrawer';

const { Title, Text } = Typography;

interface TaskItem {
  id: string; projectId: string; system: string; module: string;
  demandType: DemandType; demandCode: string; priority: Priority;
  proposer: string; description: string; plannedStartDate: string;
  plannedEndDate?: string;
  businessContact?: string; businessConsultant?: string; developer: string;
  status: TaskStatus; actualHours: number; estimatedHours?: number;
  notes?: string; tags: string[]; phases: any[]; attachments: any[];
  createdAt: string; updatedAt: string;
}

export function TaskListPage() {
  const { id: routeTaskId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [filters, setFilters] = useState<any>({});
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importPid, setImportPid] = useState('');
  const [importFilePath, setImportFilePath] = useState('');
  const [importResult, setImportResult] = useState<{ imported: number; skipped: number; errors: string[] } | null>(null);
  const [importing, setImporting] = useState(false);
  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [filterForm] = Form.useForm();
  const user = useAuthStore((s) => s.user);

  // Auto-generate demand code based on project system + module
  const userEditedCodeRef = useRef(false);
  const handleAutoGenerateCode = useCallback(async (system?: string, module?: string) => {
    if (userEditedCodeRef.current) return; // user manually edited, don't override
    const sys = system || createForm.getFieldValue('system') || '';
    const mod = module || createForm.getFieldValue('module') || '';
    if (!sys && !mod) return; // need at least one to generate
    try {
      console.log(`[TaskList] Auto-generate: system="${sys}", module="${mod}"`);
      const result = await ipc.invoke('task:generateCode', sys, mod);
      console.log('[TaskList] Generate result:', JSON.stringify(result));
      if (result.success && result.data) {
        createForm.setFieldsValue({ demandCode: result.data });
      } else {
        console.warn('[TaskList] Generate code failed:', result.error);
      }
    } catch (e) {
      console.error('[TaskList] Auto-generate code error:', e);
    }
  }, [createForm]);

  // Projects list for dropdown
  const [projects, setProjects] = useState<Array<{ id: string; name: string; system: string }>>([]);
  useEffect(() => {
    (async () => {
      try {
        const result = await ipc.invoke('project:list');
        if (result.success && result.data) setProjects(result.data as any);
      } catch (e) { console.warn('[TaskList] Load projects failed:', e); }
    })();
  }, []);

  // Filter options (developers, systems) for dropdowns
  const [filterOptions, setFilterOptions] = useState<{ developers: string[]; systems: string[]; modules: string[] }>({ developers: [], systems: [], modules: [] });
  useEffect(() => {
    (async () => {
      try {
        const result = await ipc.invoke('task:getFilterOptions');
        if (result.success && result.data) setFilterOptions(result.data);
      } catch (e) { console.warn('[TaskList] Load filter options failed:', e); }
    })();
  }, []);

  // Detail drawer state
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  // Batch selection & column settings & export
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>({
    demandCode: true, description: true, projectName: true, system: true, module: true,
    demandType: true, priority: true, status: true, developer: true,
    plannedStartDate: true, plannedEndDate: true, actualHours: false,
  });
  const [columnOrder, setColumnOrder] = useState<string[]>([
    'demandCode', 'description', 'projectName', 'system', 'module', 'demandType',
    'priority', 'status', 'developer', 'plannedStartDate', 'plannedEndDate', 'actualHours',
  ]);
  const [exporting, setExporting] = useState(false);

  const canCreate = user?.role === 'system_admin' || user?.role === 'project_manager';
  const canDelete = user?.role === 'system_admin' || user?.role === 'project_manager';
  const canEdit = user?.role === 'system_admin' || user?.role === 'project_manager';

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const result = await ipc.invoke('task:list', { ...filters, page, pageSize });
      if (result.success && result.data) {
        setTasks(result.data.items as unknown as TaskItem[]);
        setTotal(result.data.total);
      }
    } catch { message.error('加载任务列表失败'); }
    finally { setLoading(false); }
  }, [filters, page, pageSize]);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  // Auto-open detail modal from route or query param
  const queryTaskId = searchParams.get('taskId');
  useEffect(() => {
    const tid = routeTaskId || queryTaskId;
    if (tid) {
      setDetailTaskId(tid);
      setDetailModalVisible(true);
    }
  }, [routeTaskId, queryTaskId]);

  // Apply search & status from URL, sync filter form UI
  useEffect(() => {
    const sq = searchParams.get('search');
    const st = searchParams.get('status');
    const alert = searchParams.get('alert');
    const importPidParam = searchParams.get('importProjectId');
    const newFilters: any = {};
    const formVals: any = {};
    if (sq) newFilters.keyword = sq;
    if (st) {
      newFilters.status = st.split(',');
      formVals.status = st.split(',');
    }
    if (alert === 'overdue') {
      newFilters.overdue = true;
      formVals.overdue = 'overdue';
    }
    if (Object.keys(newFilters).length > 0) setFilters(newFilters);
    // Sync filter form UI with URL params so dropdown reflects the selected filters
    if (Object.keys(formVals).length > 0) {
      filterForm.setFieldsValue(formVals);
    }
    // Auto-fill import project ID from URL
    if (importPidParam) {
      setImportPid(importPidParam);
      setImportResult(null);
      setImportModalVisible(true);
    }
  }, [searchParams]);

  const handleCreate = async () => {
    try {
      const values = await createForm.validateFields();
      const payload = {
        ...values,
        plannedStartDate: values.plannedStartDate?.format ? values.plannedStartDate.format('YYYY-MM-DD') : values.plannedStartDate,
        plannedEndDate: values.plannedEndDate?.format ? values.plannedEndDate.format('YYYY-MM-DD') : values.plannedEndDate,
        tags: values.tags ? String(values.tags).split(',').map((t: string) => t.trim()).filter(Boolean) : [],
        operator: user?.displayName || 'system',
      };
      const result = await ipc.invoke('task:create', payload);
      if (result.success) {
        message.success('任务创建成功');
        setCreateModalVisible(false);
        createForm.resetFields();
        fetchTasks();
      } else { message.error(result.error || '创建失败'); }
    } catch { /* validation */ }
  };

  const handleEdit = (task: TaskItem) => {
    setEditingTask(task);
    editForm.setFieldsValue({
      ...task,
      plannedStartDate: task.plannedStartDate ? dayjs(task.plannedStartDate) : undefined,
      plannedEndDate: task.plannedEndDate ? dayjs(task.plannedEndDate) : undefined,
      tags: task.tags?.join(', '),
    });
    setEditModalVisible(true);
  };

  const handleUpdate = async () => {
    if (!editingTask) return;
    try {
      const values = await editForm.validateFields();
      const payload = {
        ...values,
        plannedStartDate: values.plannedStartDate?.format ? values.plannedStartDate.format('YYYY-MM-DD') : values.plannedStartDate,
        plannedEndDate: values.plannedEndDate?.format ? values.plannedEndDate.format('YYYY-MM-DD') : values.plannedEndDate,
        tags: values.tags ? String(values.tags).split(',').map((t: string) => t.trim()).filter(Boolean) : [],
        operator: user?.displayName || 'system',
      };
      const result = await ipc.invoke('task:update', editingTask.id, payload);
      if (result.success) {
        message.success('任务已更新');
        setEditModalVisible(false);
        setEditingTask(null);
        fetchTasks();
      } else { message.error(result.error || '更新失败'); }
    } catch { /* validation */ }
  };

  const handleDelete = async (id: string) => {
    const operator = user?.displayName || user?.username || 'system';
    const result = await ipc.invoke('task:delete', id, operator);
    if (result.success) { message.success('任务已删除'); fetchTasks(); }
    else { message.error(result.error || '删除失败'); }
  };

  const handleViewDetail = (task: TaskItem) => {
    setDetailTaskId(task.id);
    setDetailModalVisible(true);
  };

  const handleStatusChange = async (taskId: string, newStatus: TaskStatus) => {
    const result = await ipc.invoke('task:update', taskId, {
      status: newStatus,
      operator: user?.displayName || user?.username || 'system',
    });
    if (result.success) {
      message.success(`状态已更新为 ${TASK_STATUS_LABELS[newStatus]}`);
      fetchTasks();
    } else { message.error(result.error || '状态更新失败'); }
  };

  // Batch delete
  const handleBatchDelete = async () => {
    if (selectedRowKeys.length === 0) { message.warning('请先选择要删除的任务'); return; }
    Modal.confirm({
      title: '批量删除',
      content: `确定要删除选中的 ${selectedRowKeys.length} 个任务吗？此操作不可恢复。`,
      okText: '确定删除', okType: 'danger', cancelText: '取消',
      onOk: async () => {
        let success = 0, fail = 0;
        const operator = user?.displayName || user?.username || 'system';
        for (const id of selectedRowKeys) {
          const result = await ipc.invoke('task:delete', id as string, operator);
          if (result.success) success++; else fail++;
        }
        message.success(`批量删除完成：成功 ${success}，失败 ${fail}`);
        setSelectedRowKeys([]);
        fetchTasks();
      },
    });
  };

  // Export to CSV (no external dependency needed)
  const handleExport = () => {
    if (tasks.length === 0) { message.warning('当前无数据可导出'); return; }
    setExporting(true);
    try {
      const headers = ['需求编码', '所属项目', '所属系统', '功能模块', '需求类型', '优先级', '状态', '开发负责人', '需求提出人', '计划开始', '计划完成', '实际耗时(h)', '预估耗时(h)', '描述'];
      const rows = tasks.map((t) => [
        t.demandCode, (t as any).projectName || '', t.system, t.module,
        DEMAND_TYPE_LABELS[t.demandType] || t.demandType,
        PRIORITY_LABELS[t.priority],
        TASK_STATUS_LABELS[t.status],
        t.developer, t.proposer, t.plannedStartDate,
        t.plannedEndDate || '',
        t.actualHours, t.estimatedHours || '', (t.description || '').replace(/"/g, '""'),
      ]);
      const csvContent = '﻿' + [headers.join(','), ...rows.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `任务列表_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      message.success('导出成功（CSV格式，可用Excel打开）');
    } catch (e: any) { message.error('导出失败: ' + (e.message || e)); }
    finally { setExporting(false); }
  };

  // Import
  const handleImport = async () => {
    if (!importPid.trim()) { message.warning('请输入目标项目 ID'); return; }
    if (!importFilePath.trim()) { message.warning('请选择 Excel 文件'); return; }
    setImporting(true);
    try {
      const result = await ipc.invoke('task:import', importFilePath, importPid.trim());
      if (result.success && result.data) {
        setImportResult(result.data as any);
        message.success('导入完成');
        fetchTasks();
      } else {
        message.error(result.error || '导入失败');
      }
    } catch (e: any) { message.error(e.message || '导入异常'); }
    finally { setImporting(false); }
  };

  const allColumns: ColumnsType<TaskItem> = [
    { title: '需求编码', dataIndex: 'demandCode', key: 'demandCode', width: 180, ellipsis: true,
      render: (text: string, record: TaskItem) => (
        <a onClick={() => handleViewDetail(record)} style={{ fontWeight: 500, fontFamily: 'monospace' }}>
          {text}
        </a>
      ),
    },
    { title: '需求描述', dataIndex: 'description', key: 'description', width: 280, ellipsis: true,
      render: (text: string) => text ? (
        <Text ellipsis={{ tooltip: text }}>{text}</Text>
      ) : '-',
    },
    { title: '所属项目', dataIndex: 'projectName', key: 'projectName', width: 150, ellipsis: true,
      render: (text: string) => text || '-' },
    { title: '所属系统', dataIndex: 'system', key: 'system', width: 140, ellipsis: true },
    { title: '功能模块', dataIndex: 'module', key: 'module', width: 140, ellipsis: true },
    { title: '需求类型', dataIndex: 'demandType', key: 'demandType', width: 110,
      render: (val: DemandType) => <Tag style={{ fontSize: 12, padding: '0 6px' }}>{DEMAND_TYPE_LABELS[val] || val}</Tag>,
    },
    { title: '优先级', dataIndex: 'priority', key: 'priority', width: 90,
      render: (val: Priority) => <Tag color={PRIORITY_COLORS[val]} style={{ fontSize: 12, padding: '0 6px' }}>{PRIORITY_LABELS[val]}</Tag>,
    },
    { title: '状态', dataIndex: 'status', key: 'status', width: 140,
      render: (val: TaskStatus, record: TaskItem) => {
        const transitions = STATUS_TRANSITIONS[val] || [];
        if (transitions.length === 0) {
          return <Tag color={STATUS_COLORS[val]} style={{ fontSize: 12, padding: '0 6px' }}>{TASK_STATUS_LABELS[val]}</Tag>;
        }
        return (
          <Select value={val} size="small" style={{ width: 120 }}
            onChange={(ns) => handleStatusChange(record.id, ns as TaskStatus)}
            options={[{ value: val, label: TASK_STATUS_LABELS[val] }, ...transitions.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] }))]}
          />
        );
      },
    },
    { title: '开发负责人', dataIndex: 'developer', key: 'developer', width: 120, ellipsis: true },
    { title: '计划开始', dataIndex: 'plannedStartDate', key: 'plannedStartDate', width: 120, ellipsis: true },
    { title: '计划完成', dataIndex: 'plannedEndDate', key: 'plannedEndDate', width: 120, ellipsis: true, render: (d: string) => d || '-' },
    { title: '实际耗时', dataIndex: 'actualHours', key: 'actualHours', width: 90, render: (h: number) => <Tag style={{ fontSize: 12 }}>{h}h</Tag> },
    {
      title: '操作', key: 'actions', width: 120, fixed: 'right' as const,
      render: (_: unknown, record: TaskItem) => (
        <Space size={4}>
          <Tooltip title="编辑"><Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)} style={{ padding: '4px 8px' }}>编辑</Button></Tooltip>
        </Space>
      ),
    },
  ];

  const columnMap = useMemo(() => {
    const map = new Map<string, any>();
    allColumns.forEach((col: any) => { if (col.key) map.set(col.key, col); });
    return map;
  }, [allColumns]);

  const columns = useMemo(() => {
    const ordered = columnOrder
      .filter(key => visibleColumns[key] !== false && columnMap.has(key))
      .map(key => columnMap.get(key));
    const actionsCol = allColumns.find((col: any) => col.key === 'actions');
    if (actionsCol) ordered.push(actionsCol);
    return ordered;
  }, [visibleColumns, columnOrder, columnMap, allColumns]);

  const renderTaskForm = (form: any) => (
    <Form form={form} layout="vertical"
      onValuesChange={(changed: any) => {
        // When project changes, auto-fill system from project
        if (changed.projectId) {
          const proj = projects.find(p => p.id === changed.projectId);
          if (proj) {
            // Auto-fill system field from project
            form.setFieldsValue({ system: proj.system || '' });
            userEditedCodeRef.current = false;
            // Auto-generate with project system + current module
            setTimeout(() => {
              handleAutoGenerateCode(proj.system || '', form.getFieldValue('module') || '');
            }, 100);
          }
          return; // skip other logic for project change
        }
        // Auto-generate when system or module changes (user typing)
        if (changed.system !== undefined || changed.module !== undefined) {
          userEditedCodeRef.current = false;
          // Always pass both current form values
          const curSystem = changed.system !== undefined ? changed.system : (form.getFieldValue('system') || '');
          const curModule = changed.module !== undefined ? changed.module : (form.getFieldValue('module') || '');
          if (curSystem || curModule) {
            setTimeout(() => {
              handleAutoGenerateCode(curSystem, curModule);
            }, 50);
          }
        }
        // Mark manual edit for demandCode
        if (changed.demandCode !== undefined) {
          userEditedCodeRef.current = true;
        }
      }}
    >
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="demandCode" label="需求编码（自动/手动）" rules={[{ required: true }]}
            extra="选择项目并输入模块后自动生成，也可手动修改"
          >
            <Input placeholder="REQ-系统-模块-001"
              addonAfter={
                <Tooltip title="根据项目和模块重新生成编码">
                  <ReloadOutlined
                    style={{ cursor: 'pointer', color: '#1677ff' }}
                    onClick={() => {
                      userEditedCodeRef.current = false;
                      handleAutoGenerateCode();
                    }}
                  />
                </Tooltip>
              }
              onChange={() => { userEditedCodeRef.current = true; }}
            />
          </Form.Item>
        </Col>
        <Col span={12}><Form.Item name="projectId" label="所属项目" rules={[{ required: true }]}>
          <Select placeholder="选择所属项目" showSearch optionFilterProp="label"
            options={projects.map(p => ({ label: `${p.name} (${p.system})`, value: p.id }))}
          />
        </Form.Item></Col>
      </Row>
      <Row gutter={16}>
        <Col span={12}><Form.Item name="system" label="所属系统" rules={[{ required: true }]}><Input placeholder="如：资产管理平台" /></Form.Item></Col>
        <Col span={12}><Form.Item name="module" label="功能模块" rules={[{ required: true }]}><Input placeholder="如：折旧模块" /></Form.Item></Col>
      </Row>
      <Row gutter={16}>
        <Col span={8}><Form.Item name="demandType" label="需求类型" rules={[{ required: true }]}><Select placeholder="选择类型">{Object.entries(DEMAND_TYPE_LABELS).map(([v, l]) => <Select.Option key={v} value={v}>{l}</Select.Option>)}</Select></Form.Item></Col>
        <Col span={8}><Form.Item name="priority" label="优先级" rules={[{ required: true }]}><Select placeholder="选择优先级">{Object.entries(PRIORITY_LABELS).map(([v, l]) => <Select.Option key={v} value={v}>{l}</Select.Option>)}</Select></Form.Item></Col>
        <Col span={8}><Form.Item name="plannedStartDate" label="计划开始日期" rules={[{ required: true }]}>
          <DatePicker style={{ width: '100%' }} placeholder="选择日期" format="YYYY-MM-DD" />
        </Form.Item></Col>
      </Row>
      <Row gutter={16}>
        <Col span={8}><Form.Item name="plannedEndDate" label="计划完成日期">
          <DatePicker style={{ width: '100%' }} placeholder="选择日期" format="YYYY-MM-DD" />
        </Form.Item></Col>
        <Col span={8}><Form.Item name="proposer" label="需求提出人" rules={[{ required: true }]}><Input /></Form.Item></Col>
        <Col span={8}><Form.Item name="developer" label="开发负责人" rules={[{ required: true }]}><Input /></Form.Item></Col>
        <Col span={8}><Form.Item name="estimatedHours" label="预估耗时(h)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
      </Row>
      <Form.Item name="description" label="需求描述" rules={[{ required: true }]}><Input.TextArea rows={3} /></Form.Item>
      <Row gutter={16}>
        <Col span={12}><Form.Item name="businessContact" label="业务对接人"><Input /></Form.Item></Col>
        <Col span={12}><Form.Item name="businessConsultant" label="业务顾问"><Input /></Form.Item></Col>
      </Row>
      <Row gutter={16}>
        <Col span={12}><Form.Item name="rdmLink" label="RDM 链接"><Input placeholder="https://rdm.example.com/task/xxx" /></Form.Item></Col>
        <Col span={12}><Form.Item name="tags" label="标签（逗号分隔）"><Input placeholder="标签1, 标签2" /></Form.Item></Col>
      </Row>
      <Form.Item name="notes" label="备注"><Input.TextArea rows={2} /></Form.Item>
    </Form>
  );

  return (
    <div className="page-enter">
      {/* Title + Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>任务中心</Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchTasks}>刷新</Button>
          {canCreate && (
            <Button icon={<ImportOutlined />} onClick={() => { setImportModalVisible(true); setImportResult(null); }}>
              导入
            </Button>
          )}
          <Button icon={<DownloadOutlined />} onClick={handleExport} loading={exporting}>导出Excel</Button>
          <Dropdown menu={{
            items: columnOrder.map((key, idx) => {
              const colDef = columnMap.get(key);
              if (!colDef) return null;
              return {
                key,
                label: <div style={{ display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
                  <ArrowUpOutlined style={{ fontSize: 11, cursor: 'pointer', color: idx === 0 ? '#d9d9d9' : '#1677ff' }}
                    onClick={(e) => { e.stopPropagation(); if (idx > 0) { const arr = [...columnOrder]; [arr[idx-1], arr[idx]] = [arr[idx], arr[idx-1]]; setColumnOrder(arr); } }} />
                  <ArrowDownOutlined style={{ fontSize: 11, cursor: 'pointer', color: idx === columnOrder.length - 1 ? '#d9d9d9' : '#1677ff' }}
                    onClick={(e) => { e.stopPropagation(); if (idx < columnOrder.length - 1) { const arr = [...columnOrder]; [arr[idx], arr[idx+1]] = [arr[idx+1], arr[idx]]; setColumnOrder(arr); } }} />
                  <Checkbox checked={visibleColumns[key] !== false}
                    onChange={(e) => setVisibleColumns({ ...visibleColumns, [key]: e.target.checked })} style={{ margin: 0 }}>
                    <span style={{ fontSize: 13 }}>{colDef.title}</span>
                  </Checkbox>
                </div>,
              };
            }).filter(Boolean),
          }} trigger={['click']} placement="bottomRight">
            <Button icon={<SettingOutlined />}>列设置</Button>
          </Dropdown>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { createForm.resetFields(); userEditedCodeRef.current = false; setCreateModalVisible(true); }}>
              新建任务
            </Button>
          )}
          {canDelete && selectedRowKeys.length > 0 && (
            <Button danger icon={<DeleteOutlined />} onClick={handleBatchDelete}>
              批量删除 ({selectedRowKeys.length})
            </Button>
          )}
        </Space>
      </div>

      {/* Filter bar — 亚克力风格 */}
      <Card size="small" style={{ marginBottom: 16, padding: '4px 8px', borderLeft: '3px solid #1677ff' }}>
        <Form form={filterForm} layout="inline" style={{ rowGap: 8, columnGap: 12 }}>
          <Form.Item name="status" label="状态" style={{ marginBottom: 0 }}>
            <Select mode="multiple" placeholder="筛选状态" style={{ minWidth: 200 }} allowClear maxTagCount={2}>
              {Object.entries(TASK_STATUS_LABELS).map(([v, l]) => (
                <Select.Option key={v} value={v}>
                  <Tag color={STATUS_COLORS[v as TaskStatus]} style={{ fontSize: 12, marginRight: 4 }}>{l}</Tag>
                  {l}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="priority" label="优先级" style={{ marginBottom: 0 }}>
            <Select mode="multiple" placeholder="筛选优先级" style={{ minWidth: 160 }} allowClear maxTagCount={2}>
              {Object.entries(PRIORITY_LABELS).map(([v, l]) => (
                <Select.Option key={v} value={v}>
                  <Tag color={PRIORITY_COLORS[v as Priority]} style={{ fontSize: 12, marginRight: 4 }}>{l}</Tag>
                  {l}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="developer" label="负责人" style={{ marginBottom: 0 }}>
            <Select placeholder="筛选负责人" allowClear style={{ width: 140 }} showSearch
              options={filterOptions.developers.map(d => ({ value: d, label: d }))} />
          </Form.Item>
          <Form.Item name="system" label="系统" style={{ marginBottom: 0 }}>
            <Select placeholder="筛选系统" allowClear style={{ width: 150 }} showSearch
              options={filterOptions.systems.map(s => ({ value: s, label: s }))} />
          </Form.Item>
          <Form.Item name="module" label="模块" style={{ marginBottom: 0 }}>
            <Select placeholder="筛选模块" allowClear style={{ width: 150 }} showSearch
              options={filterOptions.modules.map(m => ({ value: m, label: m }))} />
          </Form.Item>
          <Form.Item name="overdue" label="延期" style={{ marginBottom: 0 }}>
            <Select placeholder="延期状态" allowClear style={{ width: 120 }}>
              <Select.Option value="overdue">已延期</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="dateRange" label="计划开始区间" style={{ marginBottom: 0 }}>
            <DatePicker.RangePicker
              style={{ width: 240 }}
              format="YYYY-MM-DD"
              placeholder={['开始日期', '结束日期']}
            />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0 }}>
            <Space size={8}>
              <Button type="primary" onClick={() => {
                const vals = filterForm.getFieldsValue();
                const cleaned: any = {};
                if (vals.status?.length) cleaned.status = vals.status;
                if (vals.priority?.length) cleaned.priority = vals.priority;
                if (vals.developer) cleaned.developer = vals.developer;
                if (vals.system) cleaned.system = vals.system;
                if (vals.module) cleaned.module = vals.module;
                if (vals.overdue === 'overdue') cleaned.overdue = true;
                if (vals.dateRange && vals.dateRange.length === 2) {
                  if (vals.dateRange[0]) cleaned.dateFrom = vals.dateRange[0].format('YYYY-MM-DD');
                  if (vals.dateRange[1]) cleaned.dateTo = vals.dateRange[1].format('YYYY-MM-DD');
                }
                setFilters(cleaned); setPage(1);
              }}>筛选</Button>
              <Button onClick={() => { filterForm.resetFields(); setFilters({}); setPage(1); }}>重置</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      {/* Task table */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table
          columns={columns} dataSource={tasks} rowKey="id" loading={loading}
          scroll={{ x: 2000 }}
          rowSelection={{
            selectedRowKeys, onChange: setSelectedRowKeys,
            type: 'checkbox' as any,
          }}
          pagination={{
            current: page, pageSize, total, showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50', '100'],
            showTotal: (total, range) => `${range[0]}-${range[1]} / 共 ${total} 条`,
            onChange: (p, ps) => { setPage(p); setPageSize(ps); },
            style: { marginRight: 8 },
          }}
        />
      </Card>

      {/* Task Detail Drawer */}
      <TaskDetailDrawer
        taskId={detailTaskId}
        visible={detailModalVisible}
        onClose={() => { setDetailModalVisible(false); setDetailTaskId(null); if (routeTaskId) navigate('/tasks', { replace: true }); }}
        onTaskUpdated={fetchTasks}
        canEdit={canEdit}
        canDelete={canDelete}
        userDisplayName={user?.displayName || user?.username || 'system'}
      />

      {/* Create Modal */}
      <Modal title="新建任务" open={createModalVisible} onOk={handleCreate}
        onCancel={() => setCreateModalVisible(false)} okText="创建" cancelText="取消" width={800} destroyOnClose>
        {renderTaskForm(createForm)}
      </Modal>

      {/* Edit Modal */}
      <Modal title="编辑任务" open={editModalVisible} onOk={handleUpdate}
        onCancel={() => { setEditModalVisible(false); setEditingTask(null); }} okText="保存" cancelText="取消" width={800} destroyOnClose>
        {renderTaskForm(editForm)}
      </Modal>

      {/* Import Modal */}
      <Modal title="批量导入任务" open={importModalVisible}
        onCancel={() => setImportModalVisible(false)}
        footer={importResult ? [
          <Button key="close" onClick={() => setImportModalVisible(false)}>关闭</Button>,
        ] : [
          <Button key="cancel" onClick={() => setImportModalVisible(false)}>取消</Button>,
          <Button key="import" type="primary" loading={importing} onClick={handleImport} icon={<UploadOutlined />}>开始导入</Button>,
        ]}
        width={520}
      >
        {importResult ? (
          <div>
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={8}><Card size="small"><Text type="secondary">成功导入</Text><br /><Text strong style={{ color: '#52c41a' }}>{importResult.imported}</Text></Card></Col>
              <Col span={8}><Card size="small"><Text type="secondary">跳过</Text><br /><Text strong style={{ color: '#faad14' }}>{importResult.skipped}</Text></Card></Col>
              <Col span={8}><Card size="small"><Text type="secondary">错误</Text><br /><Text strong style={{ color: '#ff4d4f' }}>{importResult.errors.length}</Text></Card></Col>
            </Row>
            {importResult.errors.length > 0 && (
              <Card title="错误详情" size="small" style={{ maxHeight: 200, overflow: 'auto' }}>
                {importResult.errors.map((e, i) => <div key={i} style={{ fontSize: 12, color: '#ff4d4f', marginBottom: 4 }}>{e}</div>)}
              </Card>
            )}
          </div>
        ) : (
          <Form layout="vertical">
            <Form.Item label="目标项目 ID" required help="任务将导入到指定项目中">
              <Input placeholder="请输入项目ID（可从项目详情页获取）" value={importPid} onChange={(e) => setImportPid(e.target.value)} />
            </Form.Item>
            <Form.Item label="Excel 文件" required help="支持 .xlsx / .xls 格式，第一行为表头">
              <Space style={{ width: '100%' }}>
                <Button icon={<UploadOutlined />} onClick={async () => {
                  try {
                    const path = await window.electronAPI.invoke('app:selectFile');
                    if (path) setImportFilePath(path);
                  } catch { message.error('选择文件失败'); }
                }}>选择文件</Button>
                <span style={{ fontSize: 13, color: importFilePath ? '#1890ff' : '#8c8c8c', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                  {importFilePath || '未选择文件'}
                </span>
              </Space>
            </Form.Item>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#8c8c8c', background: '#fafafa', padding: 12, borderRadius: 6, marginBottom: 8 }}>
              <span>
                <strong>Excel 模板列说明：</strong><br />
                所属系统 | 功能模块 | 需求类型 | 需求编码 | 需求优先级 | 需求提出人 | 需求描述 | 计划开始时间 |<br />
                需求评估日期 | 方案编写日期 | 方案评审日期 | 开发日期 | 测试日期 | 上线日期 |<br />
                业务对接人 | 业务顾问 | 开发负责人 | 任务状态 | 实际耗时(h)
              </span>
            </div>
            <Button type="link" icon={<DownloadOutlined />} onClick={async () => {
              try {
                const savedPath = await window.electronAPI.invoke('app:downloadTemplate');
                if (savedPath) message.success(`模板已保存到: ${savedPath}`);
                else message.info('已取消');
              } catch { message.error('下载模板失败'); }
            }} style={{ padding: 0, fontSize: 13 }}>
              下载 Excel 导入模板
            </Button>
          </Form>
        )}
      </Modal>
    </div>
  );
}
