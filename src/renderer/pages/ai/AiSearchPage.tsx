/**
 * TaskFlow — AI 智能搜索 & 快速创建任务
 *
 * 双功能区：
 *  1. AI 全局搜索 — 搜索任务中心和个人任务并回答
 *  2. AI 快速创建任务 — 根据自然语言描述自动创建任务
 */

import { useState } from 'react';
import {
  Card, Typography, Input, Button, Space, Alert, Spin, Tag, Divider,
  message as antMsg, Select, Modal, Descriptions, Tabs,
} from 'antd';
import {
  SearchOutlined, RobotOutlined, ClearOutlined, PlusOutlined,
  BulbOutlined, WarningOutlined, CheckCircleOutlined, ThunderboltOutlined,
  UserOutlined, ProjectOutlined, FileTextOutlined, CloseOutlined,
  FormOutlined,
} from '@ant-design/icons';
import { ipc } from '../../ipc';

const { Title, Text } = Typography;
const { TextArea } = Input;

const SUGGESTIONS = [
  '有哪些延期或高风险的任务？',
  '我当前有哪些未完成的个人任务？',
  '统计一下项目进度',
  '任务中心中有哪些开发中的任务？',
];

export function AiSearchPage() {
  // ---- Search state ----
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ---- Quick Create state ----
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createText, setCreateText] = useState('');
  const [createMode, setCreateMode] = useState<string>('personal');
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(undefined);
  const [projects, setProjects] = useState<Array<{ id: string; name: string; system: string }>>([]);
  const [creating, setCreating] = useState(false);
  const [createResult, setCreateResult] = useState<{ success: boolean; message: string; task?: any } | null>(null);

  // ---- Search handlers ----
  const handleSearch = async () => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) { antMsg.warning('请输入您的问题'); return; }

    setLoading(true);
    setError(null);
    setAnswer(null);

    try {
      const result = await ipc.invoke('ai:searchAll', trimmedQuery);
      if (result.success && result.data) {
        setAnswer(result.data);
      } else {
        setError(result.error || '搜索失败');
      }
    } catch (e: any) {
      setError(e.message || '搜索失败');
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setQuery('');
    setAnswer(null);
    setError(null);
  };

  const handleSuggestionClick = (suggestion: string) => {
    setQuery(suggestion);
    // Auto-trigger search after a brief delay to let state settle
    setTimeout(() => {
      setQuery(suggestion); // Ensure state is set
      // Manually trigger search
      setLoading(true);
      setError(null);
      setAnswer(null);
      ipc.invoke('ai:searchAll', suggestion).then((result: any) => {
        if (result.success && result.data) {
          setAnswer(result.data);
        } else {
          setError(result.error || '搜索失败');
        }
      }).catch((e: any) => {
        setError(e.message || '搜索失败');
      }).finally(() => {
        setLoading(false);
      });
    }, 50);
  };

  // ---- Quick Create handlers ----
  const handleQuickCreate = async () => {
    const trimmedText = createText.trim();
    if (!trimmedText) { antMsg.warning('请输入任务描述'); return; }

    setCreating(true);
    setCreateResult(null);

    try {
      // Get current user
      let operator = 'admin';
      try {
        const storedUser = localStorage.getItem('taskflow_user');
        if (storedUser) {
          const user = JSON.parse(storedUser);
          operator = user.username || user.displayName || 'admin';
        }
      } catch { /* ignore */ }

      const result = await ipc.invoke('ai:quickCreate', {
        text: trimmedText,
        type: createMode,
        projectId: createMode === 'project' ? selectedProjectId : undefined,
        operator,
      });

      if (result.success && result.data) {
        setCreateResult(result.data);
        if (result.data.success) {
          antMsg.success(result.data.message?.substring(0, 80) || '✅ 任务创建成功！');
          setCreateText('');
        } else {
          setCreateResult(result.data);
        }
      } else {
        antMsg.error(result.error || '创建失败');
      }
    } catch (e: any) {
      antMsg.error(e.message || '创建失败');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenCreateModal = async () => {
    try {
      const result = await ipc.invoke('project:list');
      if (result.success && Array.isArray(result.data)) {
        setProjects(result.data);
      }
    } catch { /* ignore */ }
    setCreateResult(null);
    setCreateText('');
    setCreateMode('personal');
    setSelectedProjectId(undefined);
    setShowCreateModal(true);
  };

  return (
    <div className="page-enter">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>
          <RobotOutlined style={{ color: '#1677ff', marginRight: 8 }} />AI 智能助手
        </Title>
        <Button
          type="primary"
          icon={<ThunderboltOutlined />}
          onClick={handleOpenCreateModal}
          style={{ borderRadius: 8 }}
        >
          AI 快速创建任务
        </Button>
      </div>

      {/* ============================================================
          Section 1: AI Global Search
          ============================================================ */}
      <Card
        style={{ marginBottom: 16, borderRadius: 10 }}
        size="small"
        title={
          <Space>
            <SearchOutlined style={{ color: '#1677ff' }} />
            <Text strong>全局搜索</Text>
          </Space>
        }
      >
        <Space.Compact style={{ width: '100%' }}>
          <TextArea
            placeholder="例如：有哪些到期未完成的任务？"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onPressEnter={(e) => { if (!e.shiftKey) { e.preventDefault(); handleSearch(); } }}
            rows={2}
            style={{ borderRadius: 8 }}
          />
        </Space.Compact>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
          <Space wrap size={4}>
            <Text type="secondary" style={{ fontSize: 12 }}>💡 试试问：</Text>
            {SUGGESTIONS.map((s) => (
              <Tag
                key={s}
                color="blue"
                style={{ cursor: 'pointer', fontSize: 12, marginBottom: 4 }}
                onClick={() => handleSuggestionClick(s)}
              >
                {s}
              </Tag>
            ))}
          </Space>
          <Space size={8}>
            {answer && (
              <Button size="small" icon={<ClearOutlined />} onClick={handleClear}>
                清空
              </Button>
            )}
            <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch} loading={loading}>
              {loading ? '搜索分析中...' : '搜索'}
            </Button>
          </Space>
        </div>
      </Card>

      {/* Loading */}
      {loading && (
        <Card style={{ borderRadius: 10 }}>
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <Spin size="large" />
            <div style={{ marginTop: 16, color: '#8c8c8c' }}>
              <RobotOutlined style={{ marginRight: 6 }} />
              AI 正在搜索任务数据并分析...
            </div>
            <div style={{ marginTop: 8, fontSize: 12, color: '#bfbfbf' }}>将在任务中心和个人任务中搜索相关数据</div>
          </div>
        </Card>
      )}

      {/* Error */}
      {error && (
        <Alert
          type="error"
          showIcon
          icon={<WarningOutlined />}
          message="搜索失败"
          description={error}
          closable
          style={{ marginBottom: 16, borderRadius: 8 }}
          onClose={() => setError(null)}
        />
      )}

      {/* Answer */}
      {answer && !loading && (
        <Card
          style={{ borderRadius: 10 }}
          title={
            <Space>
              <CheckCircleOutlined style={{ color: '#52c41a' }} />
              <Text strong>搜索结果</Text>
            </Space>
          }
        >
          <div style={{
            padding: 16,
            background: 'var(--bg-code, #f6f8fa)',
            borderRadius: 8,
            border: '1px solid var(--border-color, rgba(0,0,0,0.06))',
            minHeight: 200,
            whiteSpace: 'pre-wrap',
            lineHeight: 1.8,
            fontSize: 14,
            color: 'var(--text-primary, #1f1f1f)',
          }}>
            {answer}
          </div>
        </Card>
      )}

      {/* Empty State */}
      {!answer && !loading && !error && (
        <Card style={{ borderRadius: 10 }}>
          <div style={{ textAlign: 'center', padding: '32px 0', color: '#bfbfbf' }}>
            <BulbOutlined style={{ fontSize: 48, color: '#d9d9d9', marginBottom: 12, display: 'block' }} />
            <Text type="secondary">输入问题后点击"搜索"，AI 将自动搜索所有任务数据并为您解答</Text>
          </div>
        </Card>
      )}

      {/* ============================================================
          Section 2: Quick Create Task Modal
          ============================================================ */}
      <Modal
        title={
          <Space>
            <ThunderboltOutlined style={{ color: '#faad14' }} />
            <Text strong>🤖 AI 快速创建任务</Text>
          </Space>
        }
        open={showCreateModal}
        onCancel={() => {
          setShowCreateModal(false);
          setCreateText('');
          setCreateResult(null);
        }}
        footer={null}
        width={640}
        destroyOnClose
        maskStyle={{ backdropFilter: 'blur(4px)' }}
      >
        {/* Task type selector */}
        <div style={{ marginBottom: 16 }}>
          <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 13 }}>
            📋 描述您要创建的任务，AI 会自动提取信息并创建
          </Text>
          <Space style={{ marginBottom: 12 }}>
            <Tag
              color={createMode === 'personal' ? 'blue' : 'default'}
              style={{ cursor: 'pointer', padding: '2px 12px', borderRadius: 6 }}
              onClick={() => { setCreateMode('personal'); setSelectedProjectId(undefined); }}
            >
              <UserOutlined /> 个人任务
            </Tag>
            <Tag
              color={createMode === 'project' ? 'blue' : 'default'}
              style={{ cursor: 'pointer', padding: '2px 12px', borderRadius: 6 }}
              onClick={() => setCreateMode('project')}
            >
              <ProjectOutlined /> 项目任务
            </Tag>
          </Space>

          {createMode === 'project' && (
            <div style={{ marginBottom: 12 }}>
              <Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
                选择所属项目：
              </Text>
              <Select
                style={{ width: '100%' }}
                placeholder="选择目标项目"
                value={selectedProjectId}
                onChange={(val) => setSelectedProjectId(val)}
                options={projects.map((p) => ({
                  value: p.id,
                  label: `${p.name}${p.system ? ` (${p.system})` : ''}`,
                }))}
                showSearch
                filterOption={(input, option) =>
                  (option?.label as string || '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </div>
          )}

          <TextArea
            placeholder={
              createMode === 'personal'
                ? '例如：帮我创建一个个人任务：购买办公用品，优先级高，截止明天，放在"工作"清单'
                : '例如：创建一个需求评估任务，描述为"优化折旧计算逻辑"，高优先级，计划下周一开始'
            }
            value={createText}
            onChange={(e) => setCreateText(e.target.value)}
            rows={3}
            style={{ borderRadius: 8 }}
          />
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space>
            {createMode === 'personal' && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                💡 输入描述后 AI 会自动提取标题、优先级、截止日期等信息
              </Text>
            )}
            {createMode === 'project' && !selectedProjectId && (
              <Text type="warning" style={{ fontSize: 12, color: '#faad14' }}>
                ⚠️ 请先选择项目（或AI可自动识别）
              </Text>
            )}
          </Space>
          <Space>
            <Button
              onClick={() => {
                setShowCreateModal(false);
                setCreateText('');
                setCreateResult(null);
              }}
            >
              取消
            </Button>
            <Button
              type="primary"
              icon={<ThunderboltOutlined />}
              onClick={handleQuickCreate}
              loading={creating}
              disabled={createMode === 'project' && !selectedProjectId}
              style={{ borderRadius: 8 }}
            >
              {creating ? 'AI 分析创建中...' : '🤖 AI 创建'}
            </Button>
          </Space>
        </div>

        {/* Create result */}
        {createResult && (
          <div style={{ marginTop: 16 }}>
            <Divider style={{ margin: '8px 0' }} />
            {createResult.success ? (
              <Alert
                type="success"
                showIcon
                icon={<CheckCircleOutlined />}
                message="✅ 任务创建成功！"
                description={
                  <div>
                    <pre style={{
                      whiteSpace: 'pre-wrap',
                      margin: 0,
                      fontFamily: 'inherit',
                      fontSize: 13,
                      lineHeight: 1.6,
                    }}>
                      {createResult.message}
                    </pre>
                    {createResult.task && (
                      <div style={{ marginTop: 8 }}>
                        <Tag color={createResult.taskType === 'personal' ? 'blue' : 'purple'}>
                          {createResult.taskType === 'personal' ? '个人任务' : '项目任务'}
                        </Tag>
                        <Tag color="green">
                          优先级: {createResult.task.priority || (createResult.task as any).priority || '-'}
                        </Tag>
                        {createResult.task.dueDate && (
                          <Tag>截止: {(createResult.task.dueDate || '').slice(0, 10)}</Tag>
                        )}
                        {createResult.task.demandCode && (
                          <Tag>{createResult.task.demandCode}</Tag>
                        )}
                      </div>
                    )}
                  </div>
                }
                style={{ borderRadius: 8 }}
              />
            ) : (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined />}
                message="任务创建提示"
                description={
                  <pre style={{
                    whiteSpace: 'pre-wrap',
                    margin: 0,
                    fontFamily: 'inherit',
                    fontSize: 13,
                    lineHeight: 1.6,
                  }}>
                    {createResult.message}
                  </pre>
                }
                style={{ borderRadius: 8 }}
              />
            )}
          </div>
        )}
      </Modal>

      {/* Hidden trigger for opening the create modal via the button */}
      {/* We use a hidden state trigger — the button calls handleOpenCreateModal */}
    </div>
  );
}
