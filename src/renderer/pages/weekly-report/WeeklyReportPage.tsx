/**
 * TaskFlow — Weekly Report Page
 *
 * Allows users to select a project and date range, generate a weekly report
 * using AI, preview it, and export to Excel.
 */

import { useState, useEffect } from 'react';
import {
  Card, Typography, Space, Button, Select, DatePicker, Table, Divider,
  message as antMsg, Spin, Empty, Descriptions, Tag, Alert,
} from 'antd';
import {
  FileTextOutlined, DownloadOutlined, RobotOutlined, ReloadOutlined,
  ProjectOutlined, CalendarOutlined, CheckCircleOutlined,
  WarningOutlined, InfoCircleOutlined,
} from '@ant-design/icons';
import type { WeeklyReportData } from '@shared/ipc/types';
import dayjs from 'dayjs';
import { ipc } from '../../ipc';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

export function WeeklyReportPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [reportData, setReportData] = useState<WeeklyReportData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load projects
  useEffect(() => {
    (async () => {
      try {
        const result = await ipc.invoke('project:list');
        if (result.success && result.data) setProjects(result.data);
      } catch { /* silent */ }
    })();
  }, []);

  const handleGenerate = async () => {
    if (selectedProjectIds.length === 0) { antMsg.warning('请至少选择一个项目'); return; }
    if (!dateRange || !dateRange[0] || !dateRange[1]) { antMsg.warning('请选择日期范围'); return; }

    setLoading(true);
    setError(null);
    setReportData(null);

    try {
      const result = await ipc.invoke('weeklyReport:generate', {
        projectIds: selectedProjectIds,
        startDate: dateRange[0].format('YYYY-MM-DD'),
        endDate: dateRange[1].format('YYYY-MM-DD'),
      });
      if (result.success && result.data) {
        setReportData(result.data);
        antMsg.success('周报生成成功');
      } else {
        setError(result.error || '生成失败');
      }
    } catch (e: any) {
      setError(e.message || '生成失败');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    if (!reportData) return;
    setExporting(true);
    try {
      const result = await ipc.invoke('weeklyReport:export', reportData);
      if (result.success && result.data) {
        antMsg.success(`导出成功: ${result.data}`);
      } else {
        antMsg.error(result.error || '导出失败');
      }
    } catch (e: any) {
      antMsg.error(e.message || '导出失败');
    } finally {
      setExporting(false);
    }
  };

  const progressColumns = [
    { title: '序号', dataIndex: 'seq', key: 'seq', width: 50 },
    { title: '任务项', dataIndex: 'taskItem', key: 'taskItem', width: 200 },
    { title: '本周进展', dataIndex: 'weeklyProgress', key: 'weeklyProgress', width: 200 },
    { title: '存在问题', dataIndex: 'existingProblems', key: 'existingProblems', width: 200 },
    { title: '下周计划', dataIndex: 'nextWeekPlan', key: 'nextWeekPlan', width: 200 },
    { title: '负责人', dataIndex: 'responsiblePerson', key: 'responsiblePerson', width: 100 },
  ];

  const pendingColumns = [
    { title: '序号', dataIndex: 'seq', key: 'seq', width: 50 },
    { title: '待处理事项', dataIndex: 'pendingItem', key: 'pendingItem' },
    { title: '当前状态', dataIndex: 'currentStatus', key: 'currentStatus', width: 120 },
    { title: '紧急程度', dataIndex: 'urgencyLevel', key: 'urgencyLevel', width: 100 },
    { title: '预计完成时间', dataIndex: 'expectedCompletionDate', key: 'expectedCompletionDate', width: 120 },
    { title: '备注', dataIndex: 'remarks', key: 'remarks', width: 150 },
  ];

  const supportColumns = [
    { title: '序号', dataIndex: 'seq', key: 'seq', width: 50 },
    { title: '支持事项', dataIndex: 'supportItem', key: 'supportItem' },
    { title: '需要支持内容', dataIndex: 'supportContent', key: 'supportContent' },
    { title: '对接人/部门', dataIndex: 'contactPerson', key: 'contactPerson', width: 120 },
    { title: '期望完成时间', dataIndex: 'expectedCompletionDate', key: 'expectedCompletionDate', width: 120 },
    { title: '备注', dataIndex: 'remarks', key: 'remarks', width: 150 },
  ];

  const notificationColumns = [
    { title: '序号', dataIndex: 'seq', key: 'seq', width: 50 },
    { title: '通报事项', dataIndex: 'notificationItem', key: 'notificationItem' },
    { title: '通报内容', dataIndex: 'notificationContent', key: 'notificationContent' },
    { title: '涉及范围', dataIndex: 'scope', key: 'scope', width: 120 },
    { title: '处理状态', dataIndex: 'status', key: 'status', width: 100 },
    { title: '备注', dataIndex: 'remarks', key: 'remarks', width: 150 },
  ];

  return (
    <div className="page-enter">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>
          <FileTextOutlined style={{ color: '#1677ff', marginRight: 8 }} />项目周报
        </Title>
      </div>

      {/* Config Panel */}
      <Card style={{ marginBottom: 16, borderRadius: 10 }}>
        <Space wrap size={16}>
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>选择项目</Text>
            <Select
              mode="multiple"
              placeholder="选择项目（可多选）"
              style={{ width: 320, maxWidth: 400 }}
              value={selectedProjectIds}
              onChange={setSelectedProjectIds}
              allowClear
              showSearch
              optionFilterProp="children"
            >
              {projects.map((p: any) => (
                <Select.Option key={p.id} value={p.id}>
                  <Space>
                    <ProjectOutlined style={{ color: '#1677ff' }} />
                    {p.name}
                    <Text type="secondary" style={{ fontSize: 11 }}>({p.system})</Text>
                  </Space>
                </Select.Option>
              ))}
            </Select>
          </div>
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>选择周期</Text>
            <RangePicker
              value={dateRange as any}
              onChange={(dates) => setDateRange(dates as any)}
              format="YYYY-MM-DD"
              placeholder={['开始日期', '结束日期']}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <Space>
              <Button type="primary" icon={<RobotOutlined />} onClick={handleGenerate} loading={loading}>
                {loading ? '生成中...' : '生成周报'}
              </Button>
              {reportData && (
                <Button icon={<DownloadOutlined />} onClick={handleExport} loading={exporting}>
                  导出 Excel
                </Button>
              )}
            </Space>
          </div>
        </Space>
      </Card>

      {/* AI config hint */}
      {!loading && !reportData && !error && (
        <Alert
          type="info"
          showIcon
          icon={<InfoCircleOutlined />}
          message="使用说明"
          description="选择项目和时间范围后，系统会自动统计该时间段内的任务数据，并调用 AI 模型生成周报内容。如需下载 Excel，请先生成周报。请确保已在系统设置中配置 AI 模型。"
          style={{ marginBottom: 16, borderRadius: 8 }}
        />
      )}

      {/* Error */}
      {error && (
        <Alert
          type="error"
          showIcon
          message="生成失败"
          description={error}
          closable
          style={{ marginBottom: 16, borderRadius: 8 }}
          onClose={() => setError(null)}
        />
      )}

      {/* Loading */}
      {loading && (
        <Card style={{ borderRadius: 10 }}>
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <Spin size="large" />
            <div style={{ marginTop: 16, color: '#8c8c8c' }}>AI 正在分析任务数据生成周报...</div>
          </div>
        </Card>
      )}

      {/* Report Preview */}
      {reportData && (
        <div>
          {/* Report Header */}
          <Card style={{ marginBottom: 16, borderRadius: 10, background: 'linear-gradient(135deg, #f0f5ff, #e6f4ff)' }}>
            <Descriptions column={3} size="small">
              <Descriptions.Item label="项目名称">
                <Text strong><ProjectOutlined style={{ marginRight: 4 }} />{reportData.projectName}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="报告日期">{reportData.reportDate}</Descriptions.Item>
              <Descriptions.Item label="报告人">{reportData.reporter}</Descriptions.Item>
              <Descriptions.Item label="报告周期" span={3}>
                <CalendarOutlined style={{ marginRight: 4 }} />{reportData.reportPeriod}
              </Descriptions.Item>
            </Descriptions>
          </Card>

          {/* Section 1: Progress */}
          <Card
            title={<Space><CheckCircleOutlined style={{ color: '#52c41a' }} />一、项目进度</Space>}
            style={{ marginBottom: 16, borderRadius: 10 }}
            size="small"
          >
            {reportData.progressItems.length === 0 ? (
              <Empty description="暂无进度数据" />
            ) : (
              <Table
                columns={progressColumns}
                dataSource={reportData.progressItems}
                rowKey="seq"
                size="small"
                pagination={false}
                scroll={{ x: 900 }}
              />
            )}
          </Card>

          {/* Section 2: Pending */}
          <Card
            title={<Space><WarningOutlined style={{ color: '#faad14' }} />二、待处理事项</Space>}
            style={{ marginBottom: 16, borderRadius: 10 }}
            size="small"
          >
            {reportData.pendingItems.length === 0 ? (
              <Empty description="暂无待处理事项" />
            ) : (
              <Table
                columns={pendingColumns}
                dataSource={reportData.pendingItems}
                rowKey="seq"
                size="small"
                pagination={false}
              />
            )}
          </Card>

          {/* Section 3: Support */}
          <Card
            title={<Space><InfoCircleOutlined style={{ color: '#1677ff' }} />三、需要支持的事项</Space>}
            style={{ marginBottom: 16, borderRadius: 10 }}
            size="small"
          >
            {reportData.supportItems.length === 0 ? (
              <Empty description="暂无需要支持的事项" />
            ) : (
              <Table
                columns={supportColumns}
                dataSource={reportData.supportItems}
                rowKey="seq"
                size="small"
                pagination={false}
              />
            )}
          </Card>

          {/* Section 4: Notifications */}
          <Card
            title={<Space><InfoCircleOutlined style={{ color: '#722ed1' }} />四、通报情况</Space>}
            style={{ marginBottom: 16, borderRadius: 10 }}
            size="small"
          >
            {reportData.notificationItems.length === 0 ? (
              <Empty description="暂无通报事项" />
            ) : (
              <Table
                columns={notificationColumns}
                dataSource={reportData.notificationItems}
                rowKey="seq"
                size="small"
                pagination={false}
              />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
