import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Row, Col, Statistic, Typography, Table, Tag, Space, Spin, Empty, Button, Tooltip, Skeleton } from 'antd';
import {
  ProjectOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  WarningOutlined,
  AlertOutlined,
  CalendarOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  FireOutlined,
  ThunderboltOutlined,
  ReloadOutlined,
  RightCircleOutlined,
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import { ipc } from '../../ipc';
import type { DashboardStats } from '@shared/ipc/types';
import { TASK_STATUS_LABELS, PRIORITY_LABELS, STATUS_COLORS } from '@shared/types/common';

const { Title, Text } = Typography;

// Stat card config — 亚克力风格统计卡片
const statCards = [
  {
    key: 'total',
    title: '总任务数',
    icon: <ProjectOutlined />,
    color: '#1677ff',
    accentBg: 'rgba(22,119,255,0.08)',
    iconBg: 'linear-gradient(135deg, #1677ff, #4096ff)',
    shadowColor: 'rgba(22,119,255,0.12)',
  },
  {
    key: 'inProgress',
    title: '进行中',
    icon: <ClockCircleOutlined />,
    color: '#faad14',
    accentBg: 'rgba(250,173,20,0.08)',
    iconBg: 'linear-gradient(135deg, #faad14, #ffc53d)',
    shadowColor: 'rgba(250,173,20,0.12)',
  },
  {
    key: 'completed',
    title: '已完成',
    icon: <CheckCircleOutlined />,
    color: '#52c41a',
    accentBg: 'rgba(82,196,26,0.08)',
    iconBg: 'linear-gradient(135deg, #52c41a, #73d13d)',
    shadowColor: 'rgba(82,196,26,0.12)',
  },
  {
    key: 'overdue',
    title: '已延期',
    icon: <WarningOutlined />,
    color: '#ff4d4f',
    accentBg: 'rgba(255,77,79,0.08)',
    iconBg: 'linear-gradient(135deg, #ff4d4f, #ff7875)',
    shadowColor: 'rgba(255,77,79,0.12)',
  },
  {
    key: 'weekDue',
    title: '本周应完成',
    icon: <CalendarOutlined />,
    color: '#722ed1',
    accentBg: 'rgba(114,46,209,0.08)',
    iconBg: 'linear-gradient(135deg, #722ed1, #9254de)',
    shadowColor: 'rgba(114,46,209,0.12)',
  },
  {
    key: 'monthDue',
    title: '本月应完成',
    icon: <FireOutlined />,
    color: '#13c2c2',
    accentBg: 'rgba(19,194,194,0.08)',
    iconBg: 'linear-gradient(135deg, #13c2c2, #36cfc9)',
    shadowColor: 'rgba(19,194,194,0.12)',
  },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const chartColors = isDark ? { bg: '#1f1f1f', text: '#d9d9d9', line: '#303030', tipBg: '#2a2a2a' }
    : { bg: '#fff', text: '#666', line: '#e8e8e8', tipBg: '#fff' };

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await ipc.invoke('stats:dashboard');
      if (result.success && result.data) {
        setStats(result.data);
      } else {
        setLoadError(result.error || '加载工作台数据失败');
      }
    } catch (e: any) {
      setLoadError(e.message || '加载工作台数据异常');
    } finally {
      setLoading(false);
    }
  }, []);

  // ⚠️ ALL useMemo must be called BEFORE any conditional early return
  // to prevent React error #310 (hooks count mismatch between renders)

  // Status pie chart option
  const statusChartOption = useMemo(() => ({
    tooltip: {
      trigger: 'item' as const,
      formatter: '{b}: {c} ({d}%)',
      backgroundColor: chartColors.tipBg,
      borderColor: chartColors.line,
      textStyle: { color: isDark ? '#d9d9d9' : '#333' },
    },
    legend: {
      orient: 'vertical' as const,
      right: 10,
      top: 'center',
      textStyle: { fontSize: 12, color: chartColors.text },
      itemGap: 8,
    },
    series: [
      {
        name: '任务状态',
        type: 'pie',
        radius: ['42%', '72%'],
        center: ['35%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 8, borderColor: '#fff', borderWidth: 3 },
        label: { show: false },
        emphasis: {
          label: { show: true, fontSize: 13, fontWeight: 'bold' },
          itemStyle: { shadowBlur: 10, shadowOffsetX: 0, shadowColor: 'rgba(0, 0, 0, 0.2)' },
        },
        data: Object.entries(stats?.byStatus || {}).map(([status, count]) => ({
          value: count,
          name: TASK_STATUS_LABELS[status as keyof typeof TASK_STATUS_LABELS] || status,
          itemStyle: { color: STATUS_COLORS[status] || '#d9d9d9' },
        })),
      },
    ],
  }), [stats, chartColors, isDark]);

  // Priority bar chart
  const priorityChartOption = useMemo(() => ({
    tooltip: {
      trigger: 'axis' as const,
      backgroundColor: chartColors.tipBg,
      borderColor: chartColors.line,
      textStyle: { color: isDark ? '#d9d9d9' : '#333' },
    },
    grid: { top: 20, right: 20, bottom: 30, left: 40 },
    xAxis: {
      type: 'category' as const,
      data: Object.keys(stats?.byPriority || {}).map(
        (p) => PRIORITY_LABELS[p as keyof typeof PRIORITY_LABELS] || p,
      ),
      axisLine: { lineStyle: { color: chartColors.line } },
      axisTick: { show: false },
      axisLabel: { color: chartColors.text },
    },
    yAxis: {
      type: 'value' as const,
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: isDark ? '#303030' : '#f5f5f5' } },
      axisLabel: { color: isDark ? '#888' : '#999' },
    },
    series: [
      {
        type: 'bar',
        data: Object.entries(stats?.byPriority || {}).map(([p, count]) => ({
          value: count,
          itemStyle: {
            color: p === 'P0' ? '#ff4d4f' : p === 'P1' ? '#fa8c16' : p === 'P2' ? '#1677ff' : '#d9d9d9',
            borderRadius: [4, 4, 0, 0],
          },
        })),
        barWidth: '36%',
      },
    ],
  }), [stats, chartColors, isDark]);

  if (loading) {
    return (
      <div style={{ padding: '16px 0' }}>
        <Skeleton active paragraph={{ rows: 1 }} title={{ width: 200 }} style={{ marginBottom: 24 }} />
        <Row gutter={[16, 16]}>
          {[1, 2, 3, 4].map((i) => (
            <Col span={6} key={i}>
              <Card style={{ borderRadius: 12, border: 'none', background: '#fafafa' }}>
                <Skeleton active paragraph={{ rows: 1 }} title={{ width: '60%' }} />
              </Card>
            </Col>
          ))}
        </Row>
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          {[1, 2].map((i) => (
            <Col span={12} key={i}>
              <Card style={{ borderRadius: 10 }} title={<Skeleton active paragraph={false} title={{ width: 120 }} />}>
                <Skeleton active paragraph={{ rows: 6 }} />
              </Card>
            </Col>
          ))}
        </Row>
        <div style={{ marginTop: 16 }}>
          <Card style={{ borderRadius: 10 }} title={<Skeleton active paragraph={false} title={{ width: 120 }} />}>
            <Skeleton active paragraph={{ rows: 4 }} />
          </Card>
        </div>
      </div>
    );
  }

  if (loadError || !stats) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <div>
              <Text type="danger" style={{ fontSize: 16 }}>{loadError || '数据加载异常'}</Text>
              <br />
              <Text type="secondary" style={{ fontSize: 13 }}>请检查数据库连接后重试</Text>
            </div>
          }
        >
          <Button type="primary" icon={<ReloadOutlined />} onClick={loadStats}>
            重新加载
          </Button>
        </Empty>
      </div>
    );
  }

  const getStatValue = (key: string): number => {
    switch (key) {
      case 'total': return stats.totalTasks || 0;
      case 'inProgress': return stats.inProgress || 0;
      case 'completed': return stats.completed || 0;
      case 'overdue': return stats.overdue || 0;
      case 'weekDue': return stats.weekDue || 0;
      case 'monthDue': return stats.monthDue || 0;
      default: return 0;
    }
  };

  const getStatExtra = (key: string): React.ReactNode => {
    if (key === 'completed' && stats.completedRate) {
      return (
        <div style={{ fontSize: 12, marginTop: 4 }}>
          <span style={{ color: '#52c41a' }}>
            <ArrowUpOutlined /> {stats.completedRate}%
          </span>
          <Text type="secondary" style={{ marginLeft: 4 }}>完成率</Text>
        </div>
      );
    }
    if (key === 'overdue' && stats.overdue > 0) {
      return (
        <div style={{ fontSize: 12, marginTop: 4, color: '#ff4d4f' }}>
          <FireOutlined /> 需要关注
        </div>
      );
    }
    return null;
  };

  // Recent activities columns
  const activityColumns = [
    {
      title: '操作',
      dataIndex: 'operationType',
      key: 'operationType',
      width: 100,
      render: (type: string) => {
        const config: Record<string, { color: string; label: string }> = {
          CREATE: { color: 'green', label: '创建' },
          EDIT: { color: 'blue', label: '编辑' },
          STATUS_CHANGE: { color: 'orange', label: '状态变更' },
          DELETE: { color: 'red', label: '删除' },
          COMMENT: { color: 'cyan', label: '评论' },
        };
        const item = config[type] || { color: 'default', label: type };
        return <Tag color={item.color}>{item.label}</Tag>;
      },
    },
    {
      title: '操作人',
      dataIndex: 'operator',
      key: 'operator',
      width: 120,
    },
    {
      title: '备注',
      dataIndex: 'notes',
      key: 'notes',
      ellipsis: true,
    },
    {
      title: '时间',
      dataIndex: 'operatedAt',
      key: 'operatedAt',
      width: 160,
      render: (val: string) => (val ? new Date(val).toLocaleString('zh-CN') : '-'),
    },
  ];

  return (
    <div className="page-enter-up tf-page">
      {/* Page header */}
      <div className="tf-page-header">
        <div>
          <Title level={4} className="tf-page-header-title">
            <ThunderboltOutlined style={{ color: '#1677ff', marginRight: 8 }} />
            工作台
          </Title>
          <Text type="secondary" className="tf-page-header-sub">项目任务总览与快速入口</Text>
        </div>
        <Button icon={<ReloadOutlined />} onClick={loadStats} loading={loading} size="small">刷新数据</Button>
      </div>

      {/* Stat cards */}
      <Row gutter={[12, 12]}>
        {statCards.map((card) => (
          <Col span={4} key={card.key}>
            <Card
              hoverable
              style={{
                cursor: 'pointer',
                borderLeft: `3px solid ${card.color}`,
                boxShadow: `var(--shadow-md), 0 0 20px ${card.shadowColor}`,
              }}
              styles={{ body: { padding: '20px 24px' } }}
              onClick={() => {
                const statusMap: Record<string, string> = {
                  total: '',
                  inProgress: 'status=DEVELOPING,TESTING,SOLUTION_WRITING,SOLUTION_REVIEWING,REQ_EVALUATING,READY_TO_DEPLOY,DEPLOYED',
                  completed: 'status=DEPLOYED,CLOSED',
                  overdue: 'alert=overdue',
                  weekDue: '',
                  monthDue: '',
                };
                navigate('/tasks' + (statusMap[card.key] ? '?' + statusMap[card.key] : ''));
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <Text style={{ fontSize: 13, color: '#666' }}>{card.title}</Text>
                  <div className="tf-stat-number" style={{ fontSize: 32, fontWeight: 700, color: card.color, lineHeight: 1.2, marginTop: 4 }}>
                    {getStatValue(card.key)}
                  </div>
                  {getStatExtra(card.key)}
                </div>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 'var(--radius-md, 8px)',
                    background: card.iconBg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 20,
                    color: '#fff',
                    boxShadow: `0 4px 12px ${card.shadowColor}`,
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  {/* Icon glass highlight */}
                  <div style={{
                    position: 'absolute', top: 0, left: 0, right: 0, height: '50%',
                    background: 'linear-gradient(180deg, rgba(255,255,255,0.2) 0%, transparent 100%)',
                    pointerEvents: 'none',
                  }} />
                  {card.icon}
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* Alert & Today due */}
      {(stats.alertSummary?.total > 0 || stats.todayDue > 0) && (
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          {stats.alertSummary?.total > 0 && (
            <Col span={stats.todayDue > 0 ? 14 : 24}>
              <Card
                size="small"
                style={{
                  borderLeft: '3px solid #ff4d4f',
                  boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.04))',
                }}
                styles={{ body: { padding: '12px 16px' } }}
              >
                <Space align="center">
                  <AlertOutlined style={{ color: '#ff4d4f', fontSize: 16 }} />
                  <Text strong style={{ color: '#ff4d4f' }}>预警提示</Text>
                  {stats.alertSummary.severeOverdue > 0 && (
                    <Tag color="red" style={{ margin: 0 }}>
                      严重延期 {stats.alertSummary.severeOverdue}
                    </Tag>
                  )}
                  {stats.alertSummary.overdue > 0 && (
                    <Tag color="volcano" style={{ margin: 0 }}>
                      已延期 {stats.alertSummary.overdue}
                    </Tag>
                  )}
                  {stats.alertSummary.warning > 0 && (
                    <Tag color="orange" style={{ margin: 0 }}>
                      即将到期 {stats.alertSummary.warning}
                    </Tag>
                  )}
                </Space>
              </Card>
            </Col>
          )}
          {stats.todayDue > 0 && (
            <Col span={stats.alertSummary?.total > 0 ? 10 : 24}>
              <Card
                size="small"
                style={{
                  borderLeft: '3px solid #faad14',
                  boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.04))',
                }}
                styles={{ body: { padding: '12px 16px' } }}
              >
                <Space align="center">
                  <CalendarOutlined style={{ color: '#faad14', fontSize: 16 }} />
                  <Text>
                    今日 <Text strong style={{ color: '#d48806' }}>{stats.todayDue}</Text> 个阶段计划到期
                  </Text>
                </Space>
              </Card>
            </Col>
          )}
        </Row>
      )}

      {/* Charts */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={12}>
          <Card
            title="任务状态分布"
            size="small"
            style={{ borderRadius: 10 }}
            headStyle={{ borderBottom: '1px solid #f0f0f0', fontWeight: 600 }}
          >
            {Object.keys(stats.byStatus || {}).length > 0 ? (
              <ReactECharts option={statusChartOption} style={{ height: 280 }} />
            ) : (
              <Empty description="暂无任务数据" style={{ padding: '60px 0' }} />
            )}
          </Card>
        </Col>
        <Col span={12}>
          <Card
            title="任务优先级分布"
            size="small"
            style={{ borderRadius: 10 }}
            headStyle={{ borderBottom: '1px solid #f0f0f0', fontWeight: 600 }}
          >
            {Object.keys(stats.byPriority || {}).length > 0 ? (
              <ReactECharts option={priorityChartOption} style={{ height: 280 }} />
            ) : (
              <Empty description="暂无任务数据" style={{ padding: '60px 0' }} />
            )}
          </Card>
        </Col>
      </Row>

      {/* Recent activities */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={24}>
          <Card
            title="近期操作记录"
            size="small"
            style={{ borderRadius: 10 }}
            headStyle={{ borderBottom: '1px solid #f0f0f0', fontWeight: 600 }}
          >
            <Table
              dataSource={stats.recentActivities || []}
              columns={activityColumns}
              rowKey="id"
              size="small"
              scroll={{ x: 560, y: 300 }}
              pagination={{ pageSize: 8, showSizeChanger: true, pageSizeOptions: ['8', '15', '30', '50'], showTotal: (total, range) => `${range[0]}-${range[1]} / 共 ${total} 条` }}
              locale={{ emptyText: <Empty description="暂无操作记录" /> }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
