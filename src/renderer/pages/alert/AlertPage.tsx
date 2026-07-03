import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Typography, Table, Tag, Space, Row, Col, Statistic, Spin, Badge, Tooltip, Segmented } from 'antd';
import {
  WarningOutlined,
  AlertOutlined,
  CloseCircleOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { ipc } from '../../ipc';
import type { AlertInfo, AlertSummary } from '@shared/ipc/types';
import { ALERT_LEVEL_LABELS, ALERT_LEVEL_COLORS, PRIORITY_LABELS, TASK_STATUS_LABELS } from '@shared/types/common';

const { Title, Text } = Typography;

const ALERT_LEVEL_ORDER: Record<string, number> = {
  SEVERE_OVERDUE: 0,
  OVERDUE: 1,
  WARNING: 2,
  NORMAL: 3,
};

export function AlertPage() {
  const navigate = useNavigate();
  const [alerts, setAlerts] = useState<AlertInfo[]>([]);
  const [summary, setSummary] = useState<AlertSummary>({ total: 0, warning: 0, overdue: 0, severeOverdue: 0 });
  const [loading, setLoading] = useState(true);
  const [filterLevel, setFilterLevel] = useState<string>('ALL');

  useEffect(() => {
    loadAlerts();
  }, []);

  const loadAlerts = async () => {
    setLoading(true);
    const [alertsResult, summaryResult] = await Promise.all([
      ipc.invoke('alerts:list'),
      ipc.invoke('alerts:summary'),
    ]);
    if (alertsResult.success && alertsResult.data) {
      setAlerts(alertsResult.data);
    }
    if (summaryResult.success && summaryResult.data) {
      setSummary(summaryResult.data);
    }
    setLoading(false);
  };

  const filteredAlerts = filterLevel === 'ALL'
    ? alerts
    : alerts.filter((a) => a.overallAlert === filterLevel);

  const columns = [
    {
      title: '预警级别',
      dataIndex: 'overallAlert',
      key: 'alertLevel',
      width: 120,
      sorter: (a: AlertInfo, b: AlertInfo) =>
        (ALERT_LEVEL_ORDER[a.overallAlert] || 99) - (ALERT_LEVEL_ORDER[b.overallAlert] || 99),
      render: (level: string) => {
        const iconMap: Record<string, React.ReactNode> = {
          SEVERE_OVERDUE: <CloseCircleOutlined style={{ color: '#cf1322' }} />,
          OVERDUE: <WarningOutlined style={{ color: '#ff4d4f' }} />,
          WARNING: <AlertOutlined style={{ color: '#faad14' }} />,
        };
        return (
          <Tag color={ALERT_LEVEL_COLORS[level as keyof typeof ALERT_LEVEL_COLORS] || '#d9d9d9'} icon={iconMap[level]}>
            {ALERT_LEVEL_LABELS[level as keyof typeof ALERT_LEVEL_LABELS] || level}
          </Tag>
        );
      },
    },
    {
      title: '需求编码',
      dataIndex: 'demandCode',
      key: 'demandCode',
      width: 200,
      ellipsis: true,
      render: (text: string, record: AlertInfo) => (
        <a onClick={() => navigate('/tasks/' + record.taskId)} style={{ fontWeight: 500, fontFamily: 'monospace' }}>
          {text}
        </a>
      ),
    },
    {
      title: '需求描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (p: string) => {
        const colorMap: Record<string, string> = { P0: 'red', P1: 'orange', P2: 'blue', P3: 'default' };
        return <Tag color={colorMap[p] || 'default'}>{PRIORITY_LABELS[p as keyof typeof PRIORITY_LABELS] || p}</Tag>;
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (s: string) => TASK_STATUS_LABELS[s as keyof typeof TASK_STATUS_LABELS] || s,
    },
    {
      title: '负责人',
      dataIndex: 'developer',
      key: 'developer',
      width: 100,
    },
    {
      title: '延期天数',
      dataIndex: 'daysOverdue',
      key: 'daysOverdue',
      width: 100,
      sorter: (a: AlertInfo, b: AlertInfo) => a.daysOverdue - b.daysOverdue,
      render: (days: number) =>
        days > 0 ? <Text type="danger" strong>{days} 天</Text> : '-',
    },
    {
      title: '阶段预警',
      key: 'phaseAlerts',
      width: 280,
      render: (_: unknown, record: AlertInfo) => (
        <Space size={[0, 4]} wrap>
          {record.phaseAlerts
            .filter((p) => p.alertLevel !== 'NORMAL')
            .map((p) => (
              <Tooltip key={p.phase} title={`${p.phaseLabel} ${p.plannedDate ? `(${p.plannedDate})` : ''}`}>
                <Tag
                  color={ALERT_LEVEL_COLORS[p.alertLevel as keyof typeof ALERT_LEVEL_COLORS] || '#d9d9d9'}
                  style={{ fontSize: 11 }}
                >
                  {p.phaseLabel}
                  {p.daysOverdue > 0 ? ` +${p.daysOverdue}d` : ''}
                </Tag>
              </Tooltip>
            ))}
        </Space>
      ),
    },
  ];

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 100 }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div className="page-enter">
      <Title level={4}>预警中心</Title>

      {/* Summary cards */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={6}>
          <Card hoverable onClick={() => setFilterLevel('ALL')}
            style={{ background: 'linear-gradient(135deg, #e6f4ff, #bae0ff)', border: 'none', borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
            styles={{ body: { padding: '16px 20px' } }}>
            <Statistic title="总预警" value={summary.total} prefix={<AlertOutlined style={{ color: '#1677ff' }} />} valueStyle={{ color: '#1677ff' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card hoverable onClick={() => setFilterLevel('SEVERE_OVERDUE')}
            style={{ background: 'linear-gradient(135deg, #fff2f0, #ffccc7)', border: 'none', borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
            styles={{ body: { padding: '16px 20px' } }}>
            <Statistic title="严重延期 (&gt;7天)" value={summary.severeOverdue} prefix={<CloseCircleOutlined style={{ color: '#cf1322' }} />} valueStyle={{ color: '#cf1322' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card hoverable onClick={() => setFilterLevel('OVERDUE')}
            style={{ background: 'linear-gradient(135deg, #fff2f0, #ffd8d2)', border: 'none', borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
            styles={{ body: { padding: '16px 20px' } }}>
            <Statistic title="已延期" value={summary.overdue} prefix={<WarningOutlined style={{ color: '#ff4d4f' }} />} valueStyle={{ color: '#ff4d4f' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card hoverable onClick={() => setFilterLevel('WARNING')}
            style={{ background: 'linear-gradient(135deg, #fffbe6, #fff1b8)', border: 'none', borderRadius: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
            styles={{ body: { padding: '16px 20px' } }}>
            <Statistic title="即将到期 (3天内)" value={summary.warning} prefix={<AlertOutlined style={{ color: '#faad14' }} />} valueStyle={{ color: '#faad14' }} />
          </Card>
        </Col>
      </Row>

      {/* Filter */}
      <div style={{ marginTop: 16, marginBottom: 16 }}>
        <Segmented
          value={filterLevel}
          onChange={(val) => setFilterLevel(val as string)}
          options={[
            { label: '全部', value: 'ALL' },
            { label: '严重延期', value: 'SEVERE_OVERDUE' },
            { label: '已延期', value: 'OVERDUE' },
            { label: '即将到期', value: 'WARNING' },
          ]}
        />
      </div>

      {/* Alert table */}
      <Table
        dataSource={filteredAlerts}
        columns={columns}
        rowKey="taskId"
        size="small"
        pagination={{
          pageSize: 20, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'],
          showTotal: (total, range) => `${range[0]}-${range[1]} / 共 ${total} 条`,
        }}
        locale={{ emptyText: <CheckCircleOutlined style={{ fontSize: 40, color: '#52c41a' }} /> }}
      />
    </div>
  );
}
