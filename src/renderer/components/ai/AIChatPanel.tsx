/**
 * TaskFlow — AI Chat Page (Full-screen)
 *
 * Full-page AI assistant with tabs: Chat, Global Search, Quick Create Task, Deep Search.
 * Replaces the previous Drawer-based panel. Sidebar + top bar are preserved
 * via MainLayout's <Outlet />.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import {
  Tabs, Input, Button, Space, Typography, Spin, Tag, message as antMsg,
  Select, Alert, Divider, Empty, Card, Modal, Tooltip, Row, Col,
} from 'antd';
import {
  RobotOutlined, SendOutlined, SearchOutlined, ThunderboltOutlined,
  UserOutlined, ProjectOutlined, BookOutlined, ClearOutlined,
  BulbOutlined, CheckCircleOutlined, WarningOutlined,
  MessageOutlined, PaperClipOutlined, AppstoreOutlined, UploadOutlined,
  DownloadOutlined, PlusOutlined, DeleteOutlined, InfoCircleOutlined,
  PauseCircleOutlined, PlayCircleOutlined, ReloadOutlined,
} from '@ant-design/icons';
import { ipc } from '../../ipc';

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

// ============================================================
// Chat Message Type
// ============================================================
interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

// ============================================================
// Tab Config
// ============================================================
type TabKey = 'chat' | 'search' | 'create' | 'deepSearch' | 'skills';

const TAB_ITEMS = [
  { key: 'chat' as TabKey, label: 'AI 对话', icon: <MessageOutlined /> },
  { key: 'search' as TabKey, label: '全局搜索', icon: <SearchOutlined /> },
  { key: 'create' as TabKey, label: '创建任务', icon: <ThunderboltOutlined /> },
  { key: 'deepSearch' as TabKey, label: '深度搜索', icon: <BookOutlined /> },
  { key: 'skills' as TabKey, label: '技能', icon: <AppstoreOutlined /> },
];

// ============================================================
// Quick Create Task Types
// ============================================================
interface ProjectOption {
  id: string;
  name: string;
  system: string;
}

// ============================================================
// Full-page AI Assistant
// ============================================================
export function AIChatPanel() {
  const [activeTab, setActiveTab] = useState<TabKey>('chat');

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Header card */}
      <Card
        size="small"
        style={{
          marginBottom: 16,
          background: 'var(--bg-card, #fff)',
          border: '1px solid var(--border-color, rgba(0,0,0,0.06))',
          borderRadius: 12,
          boxShadow: 'var(--shadow-md, 0 4px 16px rgba(0,0,0,0.06))',
        }}
        styles={{ body: { padding: '16px 24px', display: 'flex', alignItems: 'center', gap: 12 } }}
      >
        <div style={{
          width: 40, height: 40, borderRadius: 12,
          background: 'linear-gradient(135deg, #1677ff, #4096ff)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 12px rgba(22,119,255,0.3)',
        }}>
          <RobotOutlined style={{ fontSize: 22, color: '#fff' }} />
        </div>
        <div>
          <Text strong style={{ fontSize: 18, display: 'block' }}>AI 智能助手</Text>
          <Text type="secondary" style={{ fontSize: 13 }}>对话 · 搜索 · 创建 · 深度检索</Text>
        </div>
      </Card>

      {/* Tabs content */}
      <Card
        size="small"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-card, #fff)',
          border: '1px solid var(--border-color, rgba(0,0,0,0.06))',
          borderRadius: 12,
          boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.04))',
          overflow: 'hidden',
        }}
        styles={{ body: { flex: 1, display: 'flex', flexDirection: 'column', padding: '0 24px 24px', overflow: 'hidden' } }}
      >
        <Tabs
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key as TabKey)}
          style={{ marginBottom: 0 }}
          items={TAB_ITEMS.map((tab) => ({
            key: tab.key,
            label: (
              <span style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {tab.icon}
                {tab.label}
              </span>
            ),
          }))}
        />

        <Divider style={{ margin: '0 0 16px' }} />

        <div style={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
          {activeTab === 'chat' && <ChatTab />}
          {activeTab === 'search' && <SearchTab />}
          {activeTab === 'create' && <CreateTaskTab />}
          {activeTab === 'deepSearch' && <DeepSearchTab />}
          {activeTab === 'skills' && <SkillsTab />}
        </div>
      </Card>
    </div>
  );
}

// ============================================================
// Tab 1: AI 对话 (Chat)
// ============================================================
function ChatTab() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: '你好！我是 TaskFlow-AI 智能助手，有什么可以帮你的？' },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  /** Check if input is a skill command (/skillname args) */
  const trySkillCommand = useCallback(async (text: string): Promise<boolean> => {
    const match = text.match(/^\/([a-zA-Z0-9_\-一-龥]+)\s*(.*)$/s);
    if (!match) return false;

    const skillName = match[1];
    const args = match[2] || '';

    const configResult = await ipc.invoke('ai:getPreferredConfig');
    const configId = configResult.success ? configResult.data?.id : undefined;

    if (!configId) {
      setMessages((prev) => [...prev, { role: 'assistant', content: '⚠️ 请先在系统设置中配置 AI 模型，然后重试。' }]);
      return true;
    }

    try {
      const result = await ipc.invoke('skill:execute', skillName, args, configId);
      if (result.success && result.data) {
        setMessages((prev) => [...prev, { role: 'assistant' as const, content: result.data }]);
      } else {
        setMessages((prev) => [...prev, {
          role: 'assistant' as const,
          content: result.error ? `⚠️ ${result.error}` : `⚠️ 未找到技能 "${skillName}"，请在「技能」标签页查看可用技能。`,
        }]);
      }
    } catch (e: any) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `⚠️ 技能调用出错: ${e.message || '未知错误'}` }]);
    }
    return true;
  }, []);

  const handleSend = useCallback(async () => {
    if (loading) return;
    const text = input.trim();
    if (!text) return;

    setInput('');
    const userMessage: ChatMessage = { role: 'user' as const, content: text };
    setMessages((prev) => [...prev, userMessage]);
    setLoading(true);

    try {
      // Check if it's a skill command
      if (await trySkillCommand(text)) {
        setLoading(false);
        return;
      }

      const configResult = await ipc.invoke('ai:getPreferredConfig');
      const configId = configResult.success ? configResult.data?.id : undefined;

      if (!configId) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: '⚠️ 请先在系统设置中配置 AI 模型，然后重试。' },
        ]);
        setLoading(false);
        return;
      }

      const history = [...messages, userMessage].map((m) => ({
        role: m.role as 'system' | 'user' | 'assistant',
        content: m.content,
      }));

      const result = await ipc.invoke('ai:chat', history, configId);

      if (result.success && result.data) {
        setMessages((prev) => [...prev, { role: 'assistant' as const, content: result.data }]);
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', content: `⚠️ 响应失败: ${result.error || '未知错误'}` }]);
      }
    } catch (e: any) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `⚠️ 调用出错: ${e.message || '未知错误'}` }]);
    } finally {
      setLoading(false);
    }
  }, [input, messages, loading, trySkillCommand]);

  const handleClearChat = () => {
    setMessages([{ role: 'assistant', content: '你好！我是 TaskFlow-AI 智能助手，有什么可以帮你的？' }]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div ref={scrollRef} style={{ flex: 1, overflow: 'auto', marginBottom: 12, paddingRight: 4 }}>
        {messages.map((msg, i) => (
          <div key={i} style={{ display: 'flex', marginBottom: 12, justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
            <div style={{
              maxWidth: '80%', padding: '12px 16px', fontSize: 14, lineHeight: 1.7,
              whiteSpace: 'pre-wrap', wordBreak: 'break-word',
              borderRadius: msg.role === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
              background: msg.role === 'user' ? 'linear-gradient(135deg, #1677ff, #4096ff)' : 'var(--bg-hover, #f5f5f5)',
              color: msg.role === 'user' ? '#fff' : 'var(--text-primary, #1f1f1f)',
              boxShadow: msg.role === 'user' ? '0 2px 8px rgba(22,119,255,0.25)' : 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.04))',
            }}>
              {msg.content}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ display: 'flex', marginBottom: 12 }}>
            <div style={{ padding: '12px 16px', borderRadius: '14px 14px 14px 4px', background: 'var(--bg-hover, #f5f5f5)', fontSize: 14, color: 'var(--text-secondary, #8c8c8c)' }}>
              <Spin size="small" style={{ marginRight: 8 }} />AI 思考中...
            </div>
          </div>
        )}
      </div>

      <div style={{ flexShrink: 0 }}>
        <Space.Compact style={{ width: '100%' }}>
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder="输入消息，Enter 发送，Shift+Enter 换行"
            rows={2}
            style={{ borderRadius: '8px 0 0 8px', fontSize: 14 }}
            disabled={loading}
          />
          <Button type="primary" icon={<SendOutlined />} onClick={handleSend} loading={loading} disabled={!input.trim()}
            style={{ borderRadius: '0 8px 8px 0', height: 'auto', minHeight: 50, padding: '0 20px', fontSize: 14 }}>
            发送
          </Button>
        </Space.Compact>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>支持上下文多轮对话</Text>
          {messages.length > 1 && (
            <Button type="link" size="small" style={{ fontSize: 12, padding: 0 }} onClick={handleClearChat}>清空对话</Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Tab 2: 全局搜索 (Search)
// ============================================================
function SearchTab() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = useCallback(async () => {
    if (loading) return;
    const q = query.trim();
    if (!q) { antMsg.warning('请输入搜索内容'); return; }
    setLoading(true); setError(null); setAnswer(null);
    try {
      const result = await ipc.invoke('ai:searchAll', q);
      if (result.success && result.data) { setAnswer(result.data); } else { setError(result.error || '搜索失败'); }
    } catch (e: any) { setError(e.message || '搜索失败'); } finally { setLoading(false); }
  }, [query, loading]);

  const handleClear = () => { setQuery(''); setAnswer(null); setError(null); };

  return (
    <div>
      <Space.Compact style={{ width: '100%', marginBottom: 12 }}>
        <TextArea placeholder="搜索任务中心和个人任务..." value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSearch(); } }}
          rows={2} style={{ borderRadius: '8px 0 0 8px', fontSize: 14 }} disabled={loading} />
        <Button type="primary" icon={loading ? <Spin size="small" /> : <SearchOutlined />} onClick={handleSearch} loading={loading}
          style={{ borderRadius: '0 8px 8px 0', height: 'auto', minHeight: 50, padding: '0 20px' }}>搜索</Button>
      </Space.Compact>

      {!answer && !loading && !error && (
        <div style={{ marginBottom: 12 }}>
          <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>试试问：</Text>
          <Space wrap size={6}>
            {['有哪些延期或高风险的任务？', '我的未完成个人任务', '统计项目进度', '开发中的任务'].map((s) => (
              <Tag key={s} style={{ cursor: 'pointer', fontSize: 12, margin: 0 }} onClick={() => setQuery(s)} color="blue">{s}</Tag>
            ))}
          </Space>
        </div>
      )}

      {loading && <div style={{ textAlign: 'center', padding: '32px 0' }}><Spin /><div style={{ marginTop: 8, color: '#8c8c8c', fontSize: 14 }}>AI 正在搜索任务数据...</div></div>}
      {error && <Alert type="error" showIcon message="搜索失败" description={error} closable style={{ borderRadius: 8 }} onClose={() => setError(null)} />}

      {answer && !loading && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Space><CheckCircleOutlined style={{ color: '#52c41a' }} /><Text strong style={{ fontSize: 14 }}>搜索结果</Text></Space>
            <Button size="small" icon={<ClearOutlined />} onClick={handleClear}>清空</Button>
          </div>
          <div style={{ background: 'var(--bg-hover, #f6f8fa)', borderRadius: 8, padding: 16, maxHeight: 480, overflow: 'auto', fontSize: 14, lineHeight: 1.8, whiteSpace: 'pre-wrap', color: 'var(--text-primary, #1f1f1f)' }}>
            {answer}
          </div>
        </div>
      )}

      {!answer && !loading && !error && (
        <div style={{ textAlign: 'center', padding: '32px 0', color: '#bfbfbf' }}>
          <BulbOutlined style={{ fontSize: 36, display: 'block', marginBottom: 8 }} />
          <Text type="secondary" style={{ fontSize: 14 }}>在任务中心和个人任务中搜索</Text>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Tab 5: 技能管理 (Skills)
// ============================================================
interface SkillItem {
  id: string;
  name: string;
  displayName: string;
  description: string;
  version: string;
  author: string;
  prompt: string;
  parameters: any[];
  triggers: string[];
  enabled: boolean;
  builtIn: boolean;
  icon: string;
  createdAt: string;
  updatedAt: string;
}

function SkillsTab() {
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [loading, setLoading] = useState(false);

  const loadSkills = useCallback(async () => {
    setLoading(true);
    try {
      const result = await ipc.invoke('skill:list');
      if (result.success && Array.isArray(result.data)) {
        setSkills(result.data as SkillItem[]);
      }
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadSkills(); }, [loadSkills]);

  const handleToggle = async (id: string) => {
    const result = await ipc.invoke('skill:toggle', id);
    if (result.success) {
      antMsg.success('技能状态已更新');
      loadSkills();
    } else {
      antMsg.error(result.error || '操作失败');
    }
  };

  const handleDelete = async (id: string) => {
    const result = await ipc.invoke('skill:delete', id);
    if (result.success) {
      antMsg.success('技能已删除');
      loadSkills();
    } else {
      antMsg.error(result.error || '删除失败');
    }
  };

  const handleUpload = async () => {
    try {
      const filePath = await ipc.invokeRaw('app:selectFile');
      if (!filePath) return;
      const result = await ipc.invoke('skill:upload', filePath);
      if (result.success) {
        antMsg.success(`技能 "${result.data.displayName}" 导入成功`);
        loadSkills();
      } else {
        antMsg.error(result.error || '导入失败');
      }
    } catch (e: any) {
      antMsg.error(`导入出错: ${e.message || ''}`);
    }
  };

  const handleExport = async (skill: SkillItem) => {
    const result = await ipc.invoke('skill:export', skill.id);
    if (result.success) {
      antMsg.success(`已导出到: ${result.data}`);
    } else {
      antMsg.error(result.error || '导出失败');
    }
  };

  const handleCreate = async () => {
    const name = window.prompt('请输入技能名称（英文数字下划线）:');
    if (!name || !/^[a-zA-Z0-9_-]+$/.test(name)) {
      antMsg.warning('技能名称只能包含英文、数字、下划线和连字符');
      return;
    }
    const displayName = window.prompt('请输入技能显示名称:') || name;
    const description = window.prompt('请输入技能描述:') || '';
    const prompt = window.prompt('请输入技能提示词 (Prompt):');
    if (!prompt) { antMsg.warning('提示词不能为空'); return; }

    const result = await ipc.invoke('skill:create', {
      name, displayName, description, prompt,
    });
    if (result.success) {
      antMsg.success(`技能 "${displayName}" 创建成功`);
      loadSkills();
    } else {
      antMsg.error(result.error || '创建失败');
    }
  };

  const handleQuickInvoke = async (skill: SkillItem) => {
    const paramNames = skill.parameters.map(p => p.name).join(', ');
    const input = window.prompt(`输入技能参数 (${paramNames || '内容'}):`, '');
    if (!input) return;

    try {
      const configResult = await ipc.invoke('ai:getPreferredConfig');
      const configId = configResult.success ? configResult.data?.id : undefined;
      if (!configId) {
        antMsg.warning('请先配置 AI 模型');
        return;
      }
      antMsg.loading({ content: `正在执行技能 "${skill.displayName}"...`, key: 'skillExec', duration: 0 });
      const result = await ipc.invoke('skill:execute', skill.name, input, configId);
      antMsg.destroy('skillExec');
      if (result.success && result.data) {
        Modal.info({
          title: `"${skill.displayName}" 执行结果`,
          width: 600,
          content: (
            <div style={{ whiteSpace: 'pre-wrap', maxHeight: 400, overflow: 'auto', fontSize: 14, lineHeight: 1.8 }}>
              {result.data}
            </div>
          ),
        });
      } else {
        antMsg.error(result.error || '执行失败');
      }
    } catch (e: any) {
      antMsg.destroy('skillExec');
      antMsg.error(`执行出错: ${e.message || ''}`);
    }
  };

  const enabledSkills = skills.filter(s => s.enabled);
  const disabledSkills = skills.filter(s => !s.enabled);

  const renderSkillCard = (skill: SkillItem) => {
    const isBuiltIn = skill.builtIn;
    return (
      <Col key={skill.id} xs={24} sm={12} lg={8} xl={6}>
        <Card
          size="small"
          hoverable
          style={{
            border: `1px solid ${skill.enabled ? 'var(--border-color, #e8e8e8)' : '#f0f0f0'}`,
            opacity: skill.enabled ? 1 : 0.6,
          }}
          actions={[
            <Tooltip title={skill.enabled ? '禁用' : '启用'} key="toggle">
              <span onClick={() => handleToggle(skill.id)}>
                {skill.enabled ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
              </span>
            </Tooltip>,
            <Tooltip title="快速调用" key="run">
              <span onClick={() => handleQuickInvoke(skill)}>
                <RobotOutlined />
              </span>
            </Tooltip>,
            <Tooltip title="导出 JSON" key="export">
              <span onClick={() => handleExport(skill)}>
                <DownloadOutlined />
              </span>
            </Tooltip>,
            !isBuiltIn ? (
              <Tooltip title="删除" key="delete">
                <span onClick={() => handleDelete(skill.id)}>
                  <DeleteOutlined style={{ color: '#ff4d4f' }} />
                </span>
              </Tooltip>
            ) : (
              <Tooltip title="内置技能不能删除" key="delete">
                <span style={{ color: '#d9d9d9', cursor: 'not-allowed' }}>
                  <DeleteOutlined />
                </span>
              </Tooltip>
            ),
          ]}
        >
          <Card.Meta
            avatar={
              <div style={{
                width: 32, height: 32, borderRadius: 8,
                background: isBuiltIn ? 'linear-gradient(135deg, #1677ff, #4096ff)' : 'linear-gradient(135deg, #722ed1, #d3adf7)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 16,
              }}>
                <AppstoreOutlined />
              </div>
            }
            title={
              <Space size={4}>
                <Text style={{ fontSize: 13, fontWeight: 500 }}>{skill.displayName}</Text>
                {isBuiltIn && <Tag color="blue" style={{ fontSize: 10, lineHeight: '16px', padding: '0 6px' }}>内置</Tag>}
              </Space>
            }
            description={
              <div>
                <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4 }}>
                  /{skill.name}
                </Text>
                <Text type="secondary" style={{ fontSize: 12, display: 'block', lineHeight: 1.5, height: 36, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {skill.description || '暂无描述'}
                </Text>
                {skill.triggers && skill.triggers.length > 0 && (
                  <div style={{ marginTop: 4 }}>
                    <Space size={2} wrap>
                      {skill.triggers.slice(0, 3).map(t => (
                        <Tag key={t} color="purple" style={{ fontSize: 10, lineHeight: '16px', padding: '0 6px', margin: 0 }}>{t}</Tag>
                      ))}
                    </Space>
                  </div>
                )}
              </div>
            }
          />
        </Card>
      </Col>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Space>
          <Text strong style={{ fontSize: 15 }}>
            <AppstoreOutlined style={{ marginRight: 6 }} />
            技能管理 ({skills.length})
          </Text>
          <Tooltip title="在 AI 对话中输入 /技能名 即可调用">
            <InfoCircleOutlined style={{ color: '#bfbfbf', cursor: 'help' }} />
          </Tooltip>
        </Space>
        <Space size={8}>
          <Button size="small" icon={<PlusOutlined />} onClick={handleCreate}>新建</Button>
          <Button size="small" icon={<UploadOutlined />} onClick={handleUpload}>上传</Button>
          <Button size="small" icon={<ClearOutlined />} onClick={loadSkills}>刷新</Button>
        </Space>
      </div>

      {loading && <div style={{ textAlign: 'center', padding: 20 }}><Spin /></div>}

      {!loading && skills.length === 0 && (
        <Empty description="暂无技能，点击「新建」或「上传」按钮添加" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}

      {enabledSkills.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>已启用 ({enabledSkills.length})</Text>
          <Row gutter={[12, 12]}>
            {enabledSkills.map(skill => renderSkillCard(skill))}
          </Row>
        </div>
      )}

      {disabledSkills.length > 0 && (
        <div>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>已禁用 ({disabledSkills.length})</Text>
          <Row gutter={[12, 12]}>
            {disabledSkills.map(skill => renderSkillCard(skill))}
          </Row>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Tab 3: 快速创建任务 (Quick Create)
// ============================================================
function CreateTaskTab() {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'personal' | 'project'>('personal');
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string; task?: any; taskType?: string } | null>(null);
  const [attachmentPath, setAttachmentPath] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'project' && projects.length === 0) {
      (async () => {
        try {
          const res = await ipc.invoke('project:list');
          if (res.success && Array.isArray(res.data)) { setProjects(res.data); }
        } catch { /* ignore */ }
      })();
    }
  }, [mode, projects.length]);

  const handleSelectFile = async () => {
    try {
      const filePath = await ipc.invokeRaw('app:selectAttachmentFile');
      if (filePath) {
        setAttachmentPath(filePath);
        const parts = filePath.replace(/\\/g, '/').split('/');
        setAttachmentName(parts[parts.length - 1]);
        antMsg.success(`已选择附件: ${parts[parts.length - 1]}`);
      }
    } catch (e: any) { antMsg.error('选择文件失败: ' + (e.message || '')); }
  };

  const handleCreate = async () => {
    const trimmed = text.trim();
    if (!trimmed && !attachmentPath) { antMsg.warning('请输入任务描述或上传附件'); return; }
    setLoading(true); setResult(null);
    try {
      let operator = 'admin';
      try {
        const storedUser = localStorage.getItem('taskflow_user');
        if (storedUser) { const u = JSON.parse(storedUser); operator = u.username || u.displayName || 'admin'; }
      } catch { /* ignore */ }

      const res = await ipc.invoke('ai:quickCreate', {
        text: trimmed, type: mode,
        projectId: mode === 'project' ? selectedProjectId : undefined,
        operator, attachmentPath: attachmentPath || undefined, attachmentName: attachmentName || undefined,
      });

      if (res.success && res.data) {
        setResult(res.data);
        if (res.data.success) { antMsg.success('✅ 任务创建成功！'); setText(''); setAttachmentPath(null); setAttachmentName(null); }
      } else { antMsg.error(res.error || '创建失败'); }
    } catch (e: any) { antMsg.error(e.message || '创建失败'); } finally { setLoading(false); }
  };

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Text type="secondary" style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>选择任务类型：</Text>
        <Space size={8}>
          <Tag color={mode === 'personal' ? 'blue' : 'default'} style={{ cursor: 'pointer', padding: '4px 16px', borderRadius: 6, fontSize: 13 }}
            onClick={() => { setMode('personal'); setSelectedProjectId(undefined); }}><UserOutlined /> 个人任务</Tag>
          <Tag color={mode === 'project' ? 'blue' : 'default'} style={{ cursor: 'pointer', padding: '4px 16px', borderRadius: 6, fontSize: 13 }}
            onClick={() => setMode('project')}><ProjectOutlined /> 项目任务</Tag>
        </Space>
      </div>

      {mode === 'project' && (
        <div style={{ marginBottom: 12 }}>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>选择所属项目：</Text>
          <Select style={{ width: '100%' }} placeholder="选择目标项目" value={selectedProjectId} onChange={(val) => setSelectedProjectId(val)}
            options={projects.map((p) => ({ value: p.id, label: `${p.name}${p.system ? ` (${p.system})` : ''}` }))}
            showSearch filterOption={(input, option) => (option?.label as string || '').toLowerCase().includes(input.toLowerCase())} size="middle" />
        </div>
      )}

      <TextArea placeholder={mode === 'personal' ? '例如：购买办公用品，高优先级，明天截止' : '例如：优化折旧计算逻辑，高优先级，下周一开始'}
        value={text} onChange={(e) => setText(e.target.value)} rows={3} style={{ borderRadius: 8, fontSize: 14, marginBottom: 12 }} />

      <div style={{ marginBottom: 12 }}>
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Button size="middle" icon={<PaperClipOutlined />} onClick={handleSelectFile} style={{ borderRadius: 6 }} disabled={loading}>
            {attachmentName ? '更换附件' : '上传附件'}
          </Button>
          {attachmentName && (
            <Tag closable onClose={() => { setAttachmentPath(null); setAttachmentName(null); }}
              style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 12, margin: 0 }} color="blue">
              <PaperClipOutlined style={{ marginRight: 4 }} />{attachmentName}
            </Tag>
          )}
        </Space>
      </div>

      <Button type="primary" block icon={<ThunderboltOutlined />} onClick={handleCreate} loading={loading}
        disabled={(!text.trim() && !attachmentPath) || (mode === 'project' && !selectedProjectId)}
        style={{ borderRadius: 8, height: 42, fontSize: 15 }}>
        {loading ? 'AI 分析创建中...' : '🤖 AI 智能创建'}
      </Button>

      {result && (
        <div style={{ marginTop: 12 }}>
          <Divider style={{ margin: '8px 0' }} />
          {result.success ? (
            <Alert type="success" showIcon icon={<CheckCircleOutlined />} message="✅ 创建成功" style={{ borderRadius: 8 }}
              description={<div style={{ fontSize: 13 }}>{result.message}{result.task && (
                <div style={{ marginTop: 6 }}><Tag color={result.taskType === 'personal' ? 'blue' : 'purple'} style={{ fontSize: 11 }}>{result.taskType === 'personal' ? '个人任务' : '项目任务'}</Tag>
                  {result.task.priority && <Tag color="green" style={{ fontSize: 11 }}>优先级: {result.task.priority}</Tag>}</div>
              )}</div>} />
          ) : (
            <Alert type="warning" showIcon icon={<WarningOutlined />} message="创建提示" style={{ borderRadius: 8 }}
              description={<pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontSize: 13, fontFamily: 'inherit' }}>{result.message}</pre>} />
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================
// Tab 4: 深度搜索 (Deep Search - Knowledge Base)
// ============================================================
function DeepSearchTab() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async () => {
    if (loading) return;
    const q = query.trim();
    if (!q) { antMsg.warning('请输入搜索内容'); return; }
    setLoading(true); setResult(null); setHasSearched(true);
    try {
      const configResult = await ipc.invoke('ai:getPreferredConfig');
      const configId = configResult.success ? configResult.data?.id : undefined;
      if (!configId) { setResult('⚠️ 请先在系统设置中配置 AI 模型'); setLoading(false); return; }
      const searchResult = await ipc.invoke('ai:kbDeepSearch', { query: q, configId });
      if (searchResult.success && searchResult.data) { setResult(searchResult.data); } else { setResult(`⚠️ 搜索失败: ${searchResult.error || '未知错误'}`); }
    } catch (e: any) { setResult(`⚠️ 搜索出错: ${e.message || '未知错误'}`); } finally { setLoading(false); }
  };

  return (
    <div>
      <Space.Compact style={{ width: '100%', marginBottom: 12 }}>
        <TextArea placeholder="在知识库中进行语义搜索..." value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSearch(); } }}
          rows={2} style={{ borderRadius: '8px 0 0 8px', fontSize: 14 }} disabled={loading} />
        <Button type="primary" icon={loading ? <Spin size="small" /> : <SearchOutlined />} onClick={handleSearch} loading={loading}
          style={{ borderRadius: '0 8px 8px 0', height: 'auto', minHeight: 50, padding: '0 20px' }}>深度搜索</Button>
      </Space.Compact>

      {!hasSearched && !loading && (
        <div style={{ marginBottom: 12 }}>
          <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>试试搜索：</Text>
          <Space wrap size={6}>
            {['最近更新的内容', '项目管理相关文档', '技术架构内容', '总结知识库'].map((s) => (
              <Tag key={s} style={{ cursor: 'pointer', fontSize: 12, margin: 0 }} onClick={() => setQuery(s)} color="blue">{s}</Tag>
            ))}
          </Space>
        </div>
      )}

      {loading && <div style={{ textAlign: 'center', padding: '32px 0' }}><RobotOutlined style={{ fontSize: 32, color: '#1677ff' }} spin /><div style={{ marginTop: 8, color: '#8c8c8c', fontSize: 14 }}>AI 正在深度搜索知识库...</div></div>}

      {result && !loading && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Space><BookOutlined style={{ color: '#1677ff' }} /><Text strong style={{ fontSize: 14 }}>搜索结果</Text></Space>
            <Button size="small" icon={<ClearOutlined />} onClick={() => { setResult(null); setQuery(''); setHasSearched(false); }}>清除</Button>
          </div>
          <div style={{ background: 'var(--bg-hover, #f6f8fa)', borderRadius: 8, padding: 16, maxHeight: 480, overflow: 'auto', fontSize: 14, lineHeight: 1.8, whiteSpace: 'pre-wrap', color: 'var(--text-primary, #1f1f1f)' }}>
            {result}
          </div>
        </div>
      )}

      {!hasSearched && !result && !loading && (
        <div style={{ textAlign: 'center', padding: '32px 0', color: '#bfbfbf' }}>
          <BookOutlined style={{ fontSize: 36, display: 'block', marginBottom: 8 }} />
          <Text type="secondary" style={{ fontSize: 14 }}>在知识库所有页面中进行语义检索</Text>
        </div>
      )}
    </div>
  );
}
