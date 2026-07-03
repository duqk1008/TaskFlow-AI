import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, Typography, Row, Col, Spin, Empty, Tabs, DatePicker, Space, Button, message, Select } from 'antd';
import { BarChartOutlined, ReloadOutlined, CalendarOutlined, ProjectOutlined, UnorderedListOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import ReactECharts from 'echarts-for-react';
import { ipc } from '../../ipc';
import type { ChartData } from '@shared/ipc/types';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

export function AnalyticsPage() {
  const [data, setData] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null]>([null, null]);

  // Project / Task filter state
  const [projects, setProjects] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(undefined);
  const [selectedTaskId, setSelectedTaskId] = useState<string | undefined>(undefined);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingTasks, setLoadingTasks] = useState(false);

  // Dark mode chart colors
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const cc = isDark ? { bg: '#2a2a2a', text: '#d9d9d9', line: '#303030', tipBg: '#2a2a2a' }
    : { bg: '#fff', text: '#666', line: '#e8e8e8', tipBg: '#fff' };

  // Load projects on mount
  useEffect(() => {
    loadProjects();
    loadChartData();
  }, []);

  // Load tasks when projectId changes
  useEffect(() => {
    if (selectedProjectId) {
      loadTasksForProject(selectedProjectId);
    } else {
      // If no project selected, clear task filter and load all tasks for task selector
      loadAllTasks();
    }
  }, [selectedProjectId]);

  const loadProjects = async () => {
    setLoadingProjects(true);
    const result = await ipc.invoke('project:list');
    if (result.success && result.data) {
      setProjects(result.data);
    }
    setLoadingProjects(false);
  };

  const loadTasksForProject = async (projectId: string) => {
    setLoadingTasks(true);
    const result = await ipc.invoke('task:list', { projectId, pageSize: 200 });
    if (result.success && result.data) {
      setTasks(result.data.items || []);
    }
    // Clear task selection when project changes (unless it was already set for this project)
    setSelectedTaskId(undefined);
    setLoadingTasks(false);
  };

  const loadAllTasks = async () => {
    setLoadingTasks(true);
    const result = await ipc.invoke('task:list', { pageSize: 100 });
    if (result.success && result.data) {
      setTasks(result.data.items || []);
    }
    setSelectedTaskId(undefined);
    setLoadingTasks(false);
  };

  const loadChartData = useCallback(async (
    startDate?: string,
    endDate?: string,
    projectId?: string,
    taskId?: string,
  ) => {
    setLoading(true);
    const result = await ipc.invoke('stats:chart', { projectId, taskId });
    if (result.success && result.data) {
      let chartData = result.data;
      // Client-side filter by date range if set
      if (startDate && endDate && chartData.ganttData) {
        chartData = {
          ...chartData,
          ganttData: chartData.ganttData.filter((t: any) => {
            const taskStart = t.phases?.[0]?.startDate;
            return taskStart && taskStart >= startDate && taskStart <= endDate;
          }),
        };
      }
      setData(chartData);
    }
    setLoading(false);
  }, []);

  const handleDateFilter = (dates: any) => {
    if (dates && dates[0] && dates[1]) {
      setDateRange(dates);
    } else {
      setDateRange([null, null]);
    }
  };

  // Apply all filters together
  const applyFilters = useCallback(() => {
    const startDate = dateRange[0]?.format('YYYY-MM-DD');
    const endDate = dateRange[1]?.format('YYYY-MM-DD');
    loadChartData(startDate, endDate, selectedProjectId, selectedTaskId);
  }, [dateRange, selectedProjectId, selectedTaskId, loadChartData]);

  // Re-load when filters change
  useEffect(() => {
    if (!loadingProjects && !loadingTasks) {
      applyFilters();
    }
  }, [selectedProjectId, selectedTaskId]);

  const handleProjectChange = (value: string | undefined) => {
    setSelectedProjectId(value || undefined);
    // Clear task selection when project changes
    setSelectedTaskId(undefined);
  };

  const handleTaskChange = (value: string | undefined) => {
    setSelectedTaskId(value || undefined);
  };

  const handleReset = () => {
    setDateRange([null, null]);
    setSelectedProjectId(undefined);
    setSelectedTaskId(undefined);
    loadChartData();
  };

  // Compute filter label
  const filterLabel = useMemo(() => {
    if (selectedTaskId) {
      const task = tasks.find(t => t.id === selectedTaskId);
      if (task) return `筛选: 单个任务「${task.demandCode || task.title}」`;
    }
    if (selectedProjectId) {
      const project = projects.find(p => p.id === selectedProjectId);
      if (project) return `筛选: 项目「${project.name}」`;
    }
    if (dateRange[0] && dateRange[1]) {
      return `筛选: ${dateRange[0].format('YYYY-MM-DD')} ~ ${dateRange[1].format('YYYY-MM-DD')}`;
    }
    return '全部数据';
  }, [selectedProjectId, selectedTaskId, dateRange, projects, tasks]);

  // ⚠️ ALL useMemo must be called BEFORE any conditional early return
  // to prevent React error #310 (hooks count mismatch between renders)
  const statusPieOption = useMemo(() => ({
    tooltip: {
      trigger: 'item' as const,
      formatter: '{b}: {c} ({d}%)',
      backgroundColor: cc.tipBg,
      borderColor: cc.line,
      textStyle: { color: isDark ? '#d9d9d9' : '#333' },
    },
    legend: {
      orient: 'vertical' as const,
      right: 10,
      top: 'center',
      textStyle: { fontSize: 12, color: cc.text },
      itemGap: 8,
    },
    series: [
      {
        name: '任务状态',
        type: 'pie',
        radius: ['42%', '72%'],
        center: ['35%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 8, borderColor: isDark ? '#1f1f1f' : '#fff', borderWidth: 3 },
        label: { show: true, formatter: '{b}\n{c}', fontSize: 12 },
        emphasis: {
          label: { show: true, fontSize: 14, fontWeight: 'bold' },
          itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0, 0, 0, 0.15)' },
        },
        data: data?.statusDistribution?.map((item: any) => ({
          value: item.count,
          name: item.label,
          itemStyle: { color: item.color },
        })) || [],
      },
    ],
  }), [data, cc, isDark]);

  const priorityBarOption = useMemo(() => ({
    tooltip: { trigger: 'axis' as const, backgroundColor: cc.tipBg, borderColor: cc.line },
    grid: { top: 30, right: 30, bottom: 40, left: 50 },
    xAxis: { type: 'category' as const, data: (data?.priorityDistribution || []).map((item: any) => item.label), axisLine: { lineStyle: { color: cc.line } }, axisTick: { show: false }, axisLabel: { color: cc.text } },
    yAxis: { type: 'value' as const, axisLine: { show: false }, axisTick: { show: false }, splitLine: { lineStyle: { color: isDark ? '#303030' : '#f5f5f5' } }, axisLabel: { color: isDark ? '#888' : '#999' } },
    series: [{ type: 'bar', data: (data?.priorityDistribution || []).map((item: any) => ({ value: item.count, itemStyle: { color: item.color, borderRadius: [4, 4, 0, 0] } })), barWidth: '45%', label: { show: true, position: 'top' as const, color: cc.text, fontSize: 12 } }],
  }), [data, cc, isDark]);

  const ganttOption = useMemo(() => data ? buildGanttOption(data) : ({}), [data]);
  const effortOption = useMemo(() => data ? ({
    tooltip: {
      trigger: 'axis' as const,
      backgroundColor: cc.tipBg,
      borderColor: cc.line,
      formatter: (params: any) => {
        const item = params[0];
        const effort = (data.effortAnalysis || [])[item.dataIndex];
        return `<strong>${item.name}</strong><br/>平均耗时: ${item.value} 小时<br/>任务数: ${effort?.taskCount || 0}`;
      },
    },
    grid: { top: 30, right: 30, bottom: 40, left: 50 },
    xAxis: { type: 'category' as const, data: (data.effortAnalysis || []).map((item: any) => item.label), axisLine: { lineStyle: { color: '#e8e8e8' } }, axisTick: { show: false }, axisLabel: { color: '#666', rotate: 15 } },
    yAxis: {
      type: 'value' as const,
      name: '平均耗时 (h)',
      nameTextStyle: { color: '#999' },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: '#f5f5f5' } },
      axisLabel: { color: '#999' },
    },
    series: [{
      type: 'bar',
      data: (data.effortAnalysis || []).map((item: any) => item.avgHours),
      barWidth: '40%',
      label: { show: true, position: 'top' as const, formatter: '{c}h', color: '#666', fontSize: 11 },
      itemStyle: {
        borderRadius: [4, 4, 0, 0],
        color: (params: any) => {
          const colors = ['#91caff', '#4096ff', '#1677ff', '#faad14', '#fa8c16', '#52c41a'];
          return colors[params.dataIndex % colors.length];
        },
      },
    }],
  }) : ({}), [data, cc, isDark]);
  const burndownOption = useMemo(() => data ? buildBurndownOption(data) : ({}), [data]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 120 }}>
        <Spin size="large" tip="加载图表数据..." />
      </div>
    );
  }

  if (!data) {
    return <Empty description="暂无数据" style={{ marginTop: 100 }} />;
  }


  const tabItems = [
    {
      key: 'distribution',
      label: (
        <span><BarChartOutlined style={{ marginRight: 4 }} />分布概览</span>
      ),
      children: (
        <Row gutter={[16, 16]}>
          <Col span={12}>
            <Card
              title="任务状态分布"
              size="small"
              style={{ borderRadius: 10 }}
              headStyle={{ fontWeight: 600, borderBottom: '1px solid #f0f0f0' }}
            >
              <ReactECharts option={statusPieOption} style={{ height: 360 }} />
            </Card>
          </Col>
          <Col span={12}>
            <Card
              title="任务优先级分布"
              size="small"
              style={{ borderRadius: 10 }}
              headStyle={{ fontWeight: 600, borderBottom: '1px solid #f0f0f0' }}
            >
              <ReactECharts option={priorityBarOption} style={{ height: 360 }} />
            </Card>
          </Col>
        </Row>
      ),
    },
    {
      key: 'gantt',
      label: '甘特图',
      children: (
        <Card
          title="项目甘特图（按阶段着色）"
          size="small"
          style={{ borderRadius: 10 }}
          headStyle={{ fontWeight: 600, borderBottom: '1px solid #f0f0f0' }}
        >
          {(data.ganttData || []).length > 0 ? (
            <ReactECharts
              option={ganttOption}
              style={{ height: Math.max(400, (data.ganttData?.length || 0) * 36 + 120) }}
            />
          ) : (
            <Empty description="暂无任务数据" style={{ padding: '80px 0' }} />
          )}
        </Card>
      ),
    },
    {
      key: 'effort',
      label: '耗时分析',
      children: (
        <Row gutter={[16, 16]}>
          <Col span={14}>
            <Card
              title="各阶段平均耗时"
              size="small"
              style={{ borderRadius: 10 }}
              headStyle={{ fontWeight: 600, borderBottom: '1px solid #f0f0f0' }}
            >
              {(data.effortAnalysis || []).length > 0 ? (
                <ReactECharts option={effortOption} style={{ height: 380 }} />
              ) : (
                <Empty description="暂无耗时数据" style={{ padding: '80px 0' }} />
              )}
            </Card>
          </Col>
          <Col span={10}>
            <Card
              title="任务燃尽图（近30天）"
              size="small"
              style={{ borderRadius: 10 }}
              headStyle={{ fontWeight: 600, borderBottom: '1px solid #f0f0f0' }}
            >
              {(data.burndownData || []).length > 0 ? (
                <ReactECharts option={burndownOption} style={{ height: 380 }} />
              ) : (
                <Empty description="暂无趋势数据" style={{ padding: '80px 0' }} />
              )}
            </Card>
          </Col>
        </Row>
      ),
    },
  ];

  return (
    <div className="page-enter">
      <div style={{ marginBottom: 24 }}>
        <Title level={4} style={{ marginBottom: 4 }}>
          <BarChartOutlined style={{ color: '#1677ff', marginRight: 8 }} />
          数据分析
        </Title>
        <Text type="secondary">通过图表直观展示任务完成情况与耗时分析</Text>
      </div>
      {/* Filter bar */}
      <Card size="small" style={{ marginBottom: 16 }} styles={{ body: { padding: '12px 16px' } }}>
        <Space wrap size="middle">
          <CalendarOutlined style={{ color: '#1677ff' }} />
          <RangePicker
            value={dateRange}
            onChange={handleDateFilter}
            placeholder={['开始日期', '结束日期']}
            size="small"
            style={{ width: 220 }}
          />

          <ProjectOutlined style={{ color: '#52c41a' }} />
          <Select
            allowClear
            showSearch
            placeholder="选择项目"
            value={selectedProjectId}
            onChange={handleProjectChange}
            style={{ width: 220 }}
            size="small"
            loading={loadingProjects}
            optionFilterProp="label"
            options={[
              { value: undefined, label: '全部项目' },
              ...projects.map((p: any) => ({
                value: p.id,
                label: `${p.name}${p.system ? ` (${p.system})` : ''}`,
              })),
            ]}
            notFoundContent={loadingProjects ? <Spin size="small" /> : '暂无项目'}
          />

          <UnorderedListOutlined style={{ color: '#fa8c16' }} />
          <Select
            allowClear
            showSearch
            placeholder={selectedProjectId ? '选择该项目的任务' : '选择任务'}
            value={selectedTaskId}
            onChange={handleTaskChange}
            style={{ width: 240 }}
            size="small"
            loading={loadingTasks}
            optionFilterProp="label"
            options={[
              { value: undefined, label: '全部任务' },
              ...tasks.map((t: any) => ({
                value: t.id,
                label: `${t.demandCode || t.demand_code || '无编码'} - ${(t.description || t.title || '').slice(0, 30)}`,
              })),
            ]}
            notFoundContent={loadingTasks ? <Spin size="small" /> : '暂无任务'}
          />

          <Button size="small" type="primary" icon={<BarChartOutlined />} onClick={applyFilters}>
            应用筛选
          </Button>
          <Button size="small" icon={<ReloadOutlined />} onClick={handleReset}>
            重置
          </Button>
          <Text type="secondary" style={{ fontSize: 12 }}>{filterLabel}</Text>
        </Space>
      </Card>
      <Tabs items={tabItems} />
    </div>
  );
}

// ============================================================
// Gantt chart builder — with timeline axis, today marker, zoom
// ============================================================

function buildGanttOption(data: ChartData) {
  const ganttData = data.ganttData || [];
  if (ganttData.length === 0) return {};

  const categories = ganttData.map((t) => t.demandCode);

  const phaseNames = ['reqEval', 'solutionWrite', 'solutionReview', 'development', 'testing', 'deployment'];
  const phaseLabels: Record<string, string> = {
    reqEval: '需求评估', solutionWrite: '方案编写', solutionReview: '方案评审',
    development: '开发', testing: '测试', deployment: '上线',
  };
  const phaseColors: Record<string, string> = {
    reqEval: '#91caff', solutionWrite: '#4096ff', solutionReview: '#1677ff',
    development: '#faad14', testing: '#fa8c16', deployment: '#52c41a',
  };
  const phaseBorderColors: Record<string, string> = {
    reqEval: '#69b1ff', solutionWrite: '#1677ff', solutionReview: '#0958d9',
    development: '#d48806', testing: '#d4380d', deployment: '#389e0d',
  };

  // Compute overall date range for xAxis
  let minDate = '2099-12-31';
  let maxDate = '2000-01-01';
  for (const task of ganttData) {
    for (const p of task.phases) {
      const sd = p.startDate || p.endDate;
      const ed = p.endDate || p.startDate;
      if (sd && sd < minDate) minDate = sd;
      if (ed && ed > maxDate) maxDate = ed;
    }
  }
  if (minDate > maxDate) {
    const now = new Date().toISOString().slice(0, 10);
    minDate = now; maxDate = now;
  }
  // Expand range by 10% before and after
  const minMs = new Date(minDate).getTime();
  const maxMs = new Date(maxDate).getTime();
  const rangeMs = maxMs - minMs || 86400000 * 30;
  const padMs = rangeMs * 0.1;
  const xMin = new Date(minMs - padMs).toISOString().slice(0, 10);
  const xMax = new Date(maxMs + padMs).toISOString().slice(0, 10);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMs = new Date(todayStr).getTime();

  // Build phase series
  const series = phaseNames.map((phaseName) => ({
    name: phaseLabels[phaseName] || phaseName,
    type: 'custom' as const,
    renderItem: (params: any, api: any) => {
      const categoryIndex = api.value(0);
      const start = api.coord([api.value(1), categoryIndex]);
      const end = api.coord([api.value(2), categoryIndex]);
      const height = api.size([0, 1])[1] * 0.6;
      const width = Math.max(end[0] - start[0], 5);
      const phaseColor = phaseColors[phaseName] || '#d9d9d9';
      const borderColor = phaseBorderColors[phaseName] || phaseColor;

      return {
        type: 'rect',
        shape: {
          x: start[0], y: start[1] - height / 2,
          width, height, r: [4, 4, 4, 4],
        },
        style: {
          fill: phaseColor, stroke: borderColor, lineWidth: 1,
          opacity: 0.9, shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.08)',
        },
        // Transition for hover
        emphasis: {
          style: {
            opacity: 1, shadowBlur: 12, shadowColor: 'rgba(0,0,0,0.2)',
            stroke: borderColor, lineWidth: 2,
          },
        },
      };
    },
    encode: [0, 1, 2],
    data: ganttData
      .map((task, taskIndex) => {
        const phase = task.phases.find((p) => p.phase === phaseName);
        if (!phase || !phase.startDate) return null;
        return [taskIndex, phase.startDate, phase.endDate || phase.startDate];
      })
      .filter(Boolean),
  }));

  // Build month separator markLine data
  const monthSeparators: { xAxis: string; label: any }[] = [];
  const startMonth = new Date(xMin);
  const endMonth = new Date(xMax);
  startMonth.setDate(1);
  endMonth.setDate(1);
  const cursor = new Date(startMonth);
  while (cursor <= endMonth) {
    cursor.setMonth(cursor.getMonth() + 1); // next month
    if (cursor > startMonth && cursor < endMonth) {
      const monthStr = cursor.toISOString().slice(0, 10);
      if (monthStr >= xMin && monthStr <= xMax) {
        monthSeparators.push({
          xAxis: monthStr,
          label: {
            show: true,
            formatter: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`,
            color: '#bbb', fontSize: 9, position: 'start' as const, rotate: -90,
          },
        });
      }
    }
  }

  // Today marker series
  const markLineSeries = {
    name: '今日',
    type: 'line' as const,
    data: [],
    markLine: {
      silent: true,
      symbol: 'none',
      lineStyle: { color: '#ff4d4f', type: 'dashed' as const, width: 2 },
      label: {
        show: true, formatter: '📅 今日', color: '#ff4d4f',
        fontSize: 11, fontWeight: 'bold' as any, position: 'start' as const,
      },
      data: [
        {
          xAxis: todayStr,
          lineStyle: { color: '#ff4d4f', width: 2, type: 'dashed' as const },
        },
      ],
    },
  };

  return {
    tooltip: {
      trigger: 'item' as const,
      backgroundColor: cc.tipBg,
      borderColor: cc.line,
      borderWidth: 1,
      textStyle: { color: '#333' },
      padding: [12, 16],
      formatter: (params: any) => {
        if (!params.data || !params.data[0]) {
          if (params.seriesName === '今日') return '<strong style="color:#ff4d4f">📅 今日</strong>';
          return '';
        }
        const taskIndex = params.data[0];
        const task = ganttData[taskIndex];
        if (!task) return '';
        const startStr = params.data[1];
        const endStr = params.data[2];
        let days = 0;
        if (startStr && endStr) {
          days = Math.round((new Date(endStr).getTime() - new Date(startStr).getTime()) / 86400000);
        }
        const durationStr = days > 0 ? ` (${days}天)` : '';
        const color = phaseColors[params.seriesName as keyof typeof phaseColors] || '#666';
        return `<div style="font-size:13px">
          <strong>${task.demandCode}</strong><br/>
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${color};margin-right:6px;"></span>
          <strong>${params.seriesName}</strong>: ${startStr} ~ ${endStr}${durationStr}<br/>
          <span style="color:#8c8c8c">负责人: ${task.developer}</span>
        </div>`;
      },
    },
    legend: {
      data: [...phaseNames.map((p) => phaseLabels[p]), '今日'],
      top: 4, left: 60,
      textStyle: { color: '#666', fontSize: 12 },
      itemGap: 16, icon: 'roundRect' as const,
    },
    grid: { left: 200, right: 40, top: 46, bottom: 60 },
    xAxis: {
      type: 'time' as const,
      min: xMin,
      max: xMax,
      axisLine: { lineStyle: { color: '#d9d9d9' } },
      axisTick: { show: true, lineStyle: { color: '#ccc' }, alignWithLabel: true },
      splitLine: {
        show: true,
        lineStyle: { color: '#f5f5f5', type: 'dashed' as const },
      },
      axisLabel: {
        color: '#8c8c8c',
        fontSize: 11,
        fontWeight: 'bold' as any,
        formatter: {
          year: '{yearStyle|{yyyy}}',
          month: '{MM}月',
        } as any,
        rich: {
          yearStyle: { color: '#333', fontSize: 12, fontWeight: 'bold' },
        },
      },
    },
    yAxis: {
      type: 'category' as const,
      data: categories,
      axisLabel: {
        width: 180,
        overflow: 'truncate' as const,
        fontSize: 12,
        color: '#666',
        padding: [0, 8, 0, 0],
      },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: {
        show: true,
        lineStyle: { color: '#f0f0f0', type: 'solid' as const },
      },
    },
    dataZoom: [
      {
        type: 'slider' as const,
        show: true,
        xAxisIndex: 0,
        top: '94%',
        height: 18,
        borderColor: '#d9d9d9',
        backgroundColor: '#fafafa',
        fillerColor: 'rgba(22,119,255,0.15)',
        handleStyle: { color: '#1677ff', borderColor: '#1677ff' },
        textStyle: { color: '#666', fontSize: 10 },
        labelFormatter: (value: number) => {
          const d = new Date(value);
          return `${d.getMonth() + 1}/${d.getDate()}`;
        },
      },
      {
        type: 'inside' as const,
        xAxisIndex: 0,
        start: 0,
        end: 100,
      },
    ],
    series: [...series, markLineSeries],
  };
}

// ============================================================
// Burndown chart builder — ideal line + today marker
// ============================================================

function buildBurndownOption(data: ChartData) {
  const bd = data.burndownData || [];
  if (bd.length === 0) return {};

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayIndex = bd.findIndex((d) => d.date === todayStr);

  // Compute ideal burndown: straight line from first remaining → 0
  const firstRemaining = bd[0].remaining;
  const lastRemaining = bd[bd.length - 1].remaining;
  const idealLine = bd.map((_, i) => {
    const ratio = i / (bd.length - 1);
    return Math.round(firstRemaining * (1 - ratio) * 10) / 10;
  });

  // Determine yAxis max (round up to nearest 5)
  const maxRemaining = Math.max(...bd.map((d) => d.remaining), firstRemaining);
  const yMax = Math.ceil(maxRemaining / 5) * 5 || 10;

  return {
    tooltip: {
      trigger: 'axis' as const,
      backgroundColor: '#fff',
      borderColor: '#f0f0f0',
      formatter: (params: any) => {
        let html = `<strong>${params[0].axisValue}</strong><br/>`;
        for (const p of params) {
          if (p.seriesName === '今日') continue;
          const color = p.color || p.seriesColor || '#333';
          html += `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${color};margin-right:6px;"></span>`;
          html += `${p.seriesName}: <strong>${p.value}</strong><br/>`;
        }
        return html;
      },
    },
    legend: {
      data: ['实际完成', '理想进度', '今日'],
      top: 0,
      textStyle: { color: '#666', fontSize: 12 },
      itemGap: 16,
    },
    grid: { top: 40, right: 30, bottom: 50, left: 55 },
    xAxis: {
      type: 'category' as const,
      data: bd.map((item) => item.date.slice(5)),
      axisLabel: { rotate: 45, color: '#999', fontSize: 11 },
      axisLine: { lineStyle: { color: '#e8e8e8' } },
      axisTick: { show: false },
      splitLine: { show: true, lineStyle: { color: '#f5f5f5', type: 'dashed' as const } },
    },
    yAxis: {
      type: 'value' as const,
      name: '剩余任务数',
      min: 0,
      max: yMax,
      nameTextStyle: { color: '#999' },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: '#f5f5f5' } },
      axisLabel: { color: '#999' },
    },
    series: [
      // Actual line (primary)
      {
        name: '实际完成',
        type: 'line',
        data: bd.map((item) => item.remaining),
        smooth: true,
        lineStyle: { color: '#1677ff', width: 2.5 },
        itemStyle: { color: '#1677ff' },
        symbol: 'circle',
        symbolSize: 6,
        areaStyle: {
          color: {
            type: 'linear' as const,
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(22, 119, 255, 0.18)' },
              { offset: 1, color: 'rgba(22, 119, 255, 0.02)' },
            ],
          },
        },
      },
      // Ideal line (reference)
      {
        name: '理想进度',
        type: 'line',
        data: idealLine,
        smooth: false,
        lineStyle: { color: '#52c41a', width: 2, type: 'dashed' as const },
        itemStyle: { color: '#52c41a' },
        symbol: 'none',
        symbolSize: 0,
        areaStyle: {
          color: {
            type: 'linear' as const,
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(82, 196, 26, 0.08)' },
              { offset: 1, color: 'rgba(82, 196, 26, 0.01)' },
            ],
          },
        },
      },
      // Today marker (vertical line)
      ...(todayIndex >= 0
        ? [{
            name: '今日',
            type: 'line' as const,
            data: [],
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: '#ff4d4f', type: 'dashed' as const, width: 1.5 },
              label: { show: true, formatter: '今日', color: '#ff4d4f', fontSize: 11, position: 'start' as const },
              data: [{ xAxis: bd[todayIndex].date.slice(5) }],
            },
          }]
        : []),
    ],
  };
}
