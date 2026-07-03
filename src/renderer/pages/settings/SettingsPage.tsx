/**
 * TaskFlow — Consolidated System Settings Page
 * Merges: User Center + User Management + System Settings
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Card, Typography, Descriptions, Tabs, List, Tag, Button, Badge, Space, Switch,
  Divider, Table, Modal, Form, Input, Select, message as antMsg,
  Popconfirm, Alert, Empty, Avatar, Spin, Tooltip, Input as AntInput,
} from 'antd';
import {
  UserOutlined, BellOutlined, CheckCircleOutlined, ClockCircleOutlined,
  WarningOutlined, InfoCircleOutlined, MailOutlined, ReloadOutlined,
  CheckOutlined, SettingOutlined, TeamOutlined, DatabaseOutlined,
  DownloadOutlined, CloudDownloadOutlined, CloudUploadOutlined,
  BulbOutlined, SunOutlined, MoonOutlined, DeleteOutlined,
  PlusOutlined, EditOutlined, LockOutlined, SearchOutlined,
  RobotOutlined, ApiOutlined, ThunderboltOutlined, LinkOutlined,
  EyeTwoTone, EyeInvisibleOutlined, ExclamationCircleOutlined,
  ClearOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '../../stores/auth.store';
import { useAppStore } from '../../stores/app.store';
import { USER_ROLE_LABELS } from '@shared/types/common';
import type { UserRole } from '@shared/types/common';
import type { UserSafe } from '@shared/types/user';
import type { NotificationRow } from '@shared/ipc/types';
import { ipc } from '../../ipc';

const { Title, Text, Paragraph } = Typography;

const NOTIFICATION_ICONS: Record<string, React.ReactNode> = {
  TASK_OVERDUE: <WarningOutlined style={{ color: '#ff4d4f', fontSize: 18 }} />,
  STATUS_CHANGE: <InfoCircleOutlined style={{ color: '#1677ff', fontSize: 18 }} />,
  COMMENT_ADDED: <MailOutlined style={{ color: '#722ed1', fontSize: 18 }} />,
  TASK_ASSIGNED: <UserOutlined style={{ color: '#fa8c16', fontSize: 18 }} />,
  SYSTEM: <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 18 }} />,
};

const NOTIFICATION_COLORS: Record<string, string> = {
  TASK_OVERDUE: 'error', STATUS_CHANGE: 'processing',
  COMMENT_ADDED: 'purple', TASK_ASSIGNED: 'warning', SYSTEM: 'success',
};

const NOTIFICATION_LABELS: Record<string, string> = {
  TASK_OVERDUE: '延期预警', STATUS_CHANGE: '状态变更',
  COMMENT_ADDED: '评论提醒', TASK_ASSIGNED: '任务分配', SYSTEM: '系统通知',
};

const ROLE_COLORS: Record<UserRole, string> = {
  system_admin: 'red', project_manager: 'blue', user: 'green',
};

interface BackupFile {
  fileName: string; filePath: string; createdAt: string; size: number;
}

export function SettingsPage() {
  const user = useAuthStore((s) => s.user);
  const { themeMode, toggleTheme } = useAppStore();

  // ===== Profile =====
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [passwordForm] = Form.useForm();
  const [profileForm] = Form.useForm();

  // ===== Notifications =====
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);
  const [activeNotifTab, setActiveNotifTab] = useState('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [notifPage, setNotifPage] = useState(1);
  const notifPageSize = 10;

  // ===== User Management =====
  const [users, setUsers] = useState<UserSafe[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userModalVisible, setUserModalVisible] = useState(false);
  const [editingUser, setEditingUser] = useState<UserSafe | null>(null);
  const [userForm] = Form.useForm();
  const [searchText, setSearchText] = useState('');
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [userPage, setUserPage] = useState({ current: 1, pageSize: 10 });

  // ===== Backup =====
  const [backups, setBackups] = useState<BackupFile[]>([]);
  const [backupLoading, setBackupLoading] = useState(false);

  // ===== AI Model Configuration =====
  const [aiConfigs, setAiConfigs] = useState<any[]>([]);
  const [aiModels, setAiModels] = useState<any[]>([]);
  const [aiConfigLoading, setAiConfigLoading] = useState(false);
  const [aiConfigModalVisible, setAiConfigModalVisible] = useState(false);
  const [editingAiConfig, setEditingAiConfig] = useState<any>(null);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [aiForm] = Form.useForm();
  const [chatModalVisible, setChatModalVisible] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatResponse, setChatResponse] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // ===== Data Management =====
  const [clearModalVisible, setClearModalVisible] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearResult, setClearResult] = useState<{ deleted: number } | null>(null);

  // ===== Data Loading =====
  useEffect(() => {
    fetchNotifications();
    if (user?.role === 'system_admin') fetchUsers();
    loadBackups();
    loadAiConfigs();
    loadAiModels();
  }, [user?.id]);

  // ----- Notifications -----
  const fetchNotifications = useCallback(async () => {
    if (!user?.id) return;
    setNotifLoading(true);
    try {
      const [listResult, countResult] = await Promise.all([
        ipc.invokeRaw('notification:list', user.id, 100, activeNotifTab === 'unread'),
        ipc.invokeRaw('notification:unreadCount', user.id),
      ]);
      const data = Array.isArray(listResult) ? listResult : (listResult as any)?.data || [];
      setNotifications(data as NotificationRow[]);
      const count = typeof countResult === 'number' ? countResult : (countResult as any)?.data || 0;
      setUnreadCount(count);
    } catch { /* silent */ }
    setNotifLoading(false);
  }, [user?.id, activeNotifTab]);

  const handleMarkRead = async (id: string) => {
    try {
      await ipc.invokeRaw('notification:markRead', id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: 1 } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch { antMsg.error('操作失败'); }
  };

  const handleMarkAllRead = async () => {
    if (!user?.id) return;
    setMarkingAll(true);
    try {
      await ipc.invokeRaw('notification:markAllRead', user.id);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: 1 })));
      setUnreadCount(0);
      antMsg.success('已全部标记为已读');
    } catch { antMsg.error('操作失败'); }
    finally { setMarkingAll(false); }
  };

  const paginatedNotifs = useMemo(() => {
    const start = (notifPage - 1) * notifPageSize;
    return notifications.slice(start, start + notifPageSize);
  }, [notifications, notifPage]);

  // ----- User Management -----
  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const result = await ipc.invoke('user:list');
      if (result.success && result.data) setUsers(result.data);
    } catch { antMsg.error('加载用户列表失败'); }
    setUsersLoading(false);
  }, []);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (searchText && !u.username.toLowerCase().includes(searchText.toLowerCase()) &&
          !u.displayName?.toLowerCase().includes(searchText.toLowerCase())) return false;
      if (roleFilter && u.role !== roleFilter) return false;
      return true;
    });
  }, [users, searchText, roleFilter]);

  const paginatedUsers = useMemo(() => {
    const start = (userPage.current - 1) * userPage.pageSize;
    return filteredUsers.slice(start, start + userPage.pageSize);
  }, [filteredUsers, userPage]);

  const handleCreateUser = () => {
    setEditingUser(null); userForm.resetFields(); setUserModalVisible(true);
  };

  const handleEditUser = (u: UserSafe) => {
    setEditingUser(u);
    userForm.setFieldsValue({ displayName: u.displayName, username: u.username, role: u.role });
    setUserModalVisible(true);
  };

  const handleDeleteUser = async (id: string) => {
    const result = await ipc.invoke('user:delete', id);
    if (result.success) { antMsg.success('用户已删除'); fetchUsers(); }
    else { antMsg.error(result.error || '删除失败'); }
  };

  const handleToggleUserStatus = async (u: UserSafe) => {
    const newStatus = u.status === 'active' ? 'disabled' : 'active';
    const result = await ipc.invoke('user:update', u.id, { status: newStatus });
    if (result.success) { antMsg.success(`用户已${newStatus === 'active' ? '启用' : '禁用'}`); fetchUsers(); }
    else { antMsg.error(result.error || '操作失败'); }
  };

  const handleSubmitUser = async () => {
    const values = await userForm.validateFields();
    if (editingUser) {
      const result = await ipc.invoke('user:update', editingUser.id, { displayName: values.displayName, role: values.role });
      if (result.success) { antMsg.success('用户已更新'); setUserModalVisible(false); fetchUsers(); }
      else { antMsg.error(result.error || '更新失败'); }
    } else {
      const result = await ipc.invoke('user:create', {
        username: values.username, password: values.password,
        displayName: values.displayName, role: values.role,
        projectIds: [], status: 'active' as const,
      });
      if (result.success) { antMsg.success('用户创建成功'); setUserModalVisible(false); fetchUsers(); }
      else { antMsg.error(result.error || '创建失败'); }
    }
  };

  // ----- Backup -----
  const loadBackups = async () => {
    setBackupLoading(true);
    const result = await ipc.invoke('backup:list');
    if (result.success && result.data) setBackups(result.data as BackupFile[]);
    setBackupLoading(false);
  };

  const handleCreateBackup = async () => {
    setBackupLoading(true);
    const result = await ipc.invoke('backup:create');
    if (result.success) { antMsg.success('备份创建成功'); loadBackups(); }
    else { antMsg.error(`备份失败: ${result.error}`); }
    setBackupLoading(false);
  };

  const handleClearAllData = async () => {
    setClearing(true);
    setClearResult(null);
    try {
      const result = await ipc.invoke('app:clearAllData');
      if (result.success && result.data) {
        setClearResult(result.data);
        antMsg.success(`已清除 ${result.data.deleted} 条数据，请刷新页面查看`);
      } else {
        antMsg.error(result.error || '清除数据失败');
      }
    } catch {
      antMsg.error('清除数据失败');
    }
    setClearing(false);
  };

  const handleRestore = async (backupPath: string) => {
    setBackupLoading(true);
    const result = await ipc.invoke('backup:restore', backupPath);
    if (result.success) { antMsg.success('恢复成功！请重启应用'); }
    else { antMsg.error(`恢复失败: ${result.error}`); }
    setBackupLoading(false);
  };

  // ----- AI Model -----
  const loadAiConfigs = async () => {
    setAiConfigLoading(true);
    const result = await ipc.invoke('ai:listConfigs');
    if (result.success && result.data) setAiConfigs(result.data);
    setAiConfigLoading(false);
  };

  const loadAiModels = async () => {
    const result = await ipc.invoke('ai:listModels');
    if (result.success && result.data) setAiModels(result.data);
  };

  const handleCreateAiConfig = () => {
    setEditingAiConfig(null);
    aiForm.resetFields();
    aiForm.setFieldsValue({ provider: 'deepseek', model: 'deepseek-v4-flash', apiKey: '', isPreferred: false });
    setTestResult(null);
    setAiConfigModalVisible(true);
  };

  const handleEditAiConfig = (config: any) => {
    setEditingAiConfig(config);
    aiForm.setFieldsValue({
      provider: config.provider,
      apiKey: config.apiKey,
      apiUrl: config.apiUrl || '',
      model: config.model,
      isPreferred: config.isPreferred,
    });
    setTestResult(null);
    setAiConfigModalVisible(true);
  };

  const handleSubmitAiConfig = async () => {
    const values = await aiForm.validateFields();
    if (editingAiConfig) {
      const result = await ipc.invoke('ai:updateConfig', editingAiConfig.id, values);
      if (result.success) { antMsg.success('配置已更新'); setAiConfigModalVisible(false); loadAiConfigs(); }
      else { antMsg.error(result.error || '更新失败'); }
    } else {
      const result = await ipc.invoke('ai:createConfig', values);
      if (result.success) { antMsg.success('配置已创建'); setAiConfigModalVisible(false); loadAiConfigs(); }
      else { antMsg.error(result.error || '创建失败'); }
    }
  };

  const handleDeleteAiConfig = async (id: string) => {
    const result = await ipc.invoke('ai:deleteConfig', id);
    if (result.success) { antMsg.success('配置已删除'); loadAiConfigs(); }
    else { antMsg.error(result.error || '删除失败'); }
  };

  const handleTestConnection = async (id: string) => {
    setTestingId(id);
    setTestResult(null);
    const result = await ipc.invoke('ai:testConnection', id);
    if (result.success && result.data) setTestResult(result.data);
    else setTestResult({ success: false, message: result.error || '测试失败' });
    setTestingId(null);
  };

  // ----- AI Chat Test -----
  const handleAiChat = async () => {
    if (!chatInput.trim()) return;
    setChatLoading(true);
    setChatResponse('');
    const result = await ipc.invoke('ai:chat', [{ role: 'user', content: chatInput }]);
    if (result.success && result.data) setChatResponse(result.data as string);
    else setChatResponse(`错误: ${result.error}`);
    setChatLoading(false);
  };

  const PROVIDER_OPTIONS: Record<string, { label: string; defaultUrl: string }> = {
    openai: { label: 'OpenAI', defaultUrl: 'https://api.openai.com/v1' },
    anthropic: { label: 'Anthropic', defaultUrl: 'https://api.anthropic.com/v1' },
    deepseek: { label: 'DeepSeek', defaultUrl: 'https://api.deepseek.com' },
    custom: { label: '自定义', defaultUrl: '' },
  };

  const getModelOptions = (provider: string) => {
    return aiModels.filter((m: any) => m.provider === provider && m.isEnabled);
  };

  // ----- Password & Profile -----
  const handleChangePassword = async () => {
    const values = await passwordForm.validateFields();
    const result = await ipc.invoke('auth:changePassword', user?.id || '', values.oldPassword, values.newPassword);
    if (result.success) { antMsg.success('密码修改成功'); setShowPasswordModal(false); passwordForm.resetFields(); }
    else { antMsg.error(result.error || '密码修改失败'); }
  };

  const handleUpdateProfile = async () => {
    const values = await profileForm.validateFields();
    const result = await ipc.invoke('user:update', user?.id, { displayName: values.displayName });
    if (result.success) { antMsg.success('个人信息已更新'); setShowProfileModal(false); }
    else { antMsg.error(result.error || '更新失败'); }
  };

  const formatSize = (bytes: number): string => {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const roleLabel = user?.role === 'system_admin' ? '系统管理员' : user?.role === 'project_manager' ? '项目经理' : '普通用户';
  const roleColor = user?.role === 'system_admin' ? 'red' : user?.role === 'project_manager' ? 'blue' : 'green';

  return (
    <div className="page-enter" style={{ maxWidth: 900, margin: '0 auto' }}>
      <div style={{ marginBottom: 20 }}>
        <Title level={4} style={{ marginBottom: 4 }}>
          <SettingOutlined style={{ color: '#1677ff', marginRight: 8 }} />系统设置
        </Title>
        <Text type="secondary">账号信息、用户管理、消息通知、外观与数据备份集中管理</Text>
      </div>

      {/* ============ 1. Personal Info ============ */}
      <Card
        title={<Space><UserOutlined />个人信息</Space>}
        style={{ marginBottom: 16, borderRadius: 10 }}
        extra={
          <Space>
            <Button size="small" icon={<UserOutlined />} onClick={() => { profileForm.setFieldsValue({ displayName: user?.displayName }); setShowProfileModal(true); }}>
              编辑资料
            </Button>
            <Button size="small" onClick={() => { passwordForm.resetFields(); setShowPasswordModal(true); }}>
              修改密码
            </Button>
          </Space>
        }
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 16 }}>
          <Avatar size={56} style={{ background: 'linear-gradient(135deg, #1677ff, #4096ff)', fontSize: 24, fontWeight: 700, flexShrink: 0 }}>
            {(user?.displayName || user?.username || '?').charAt(0).toUpperCase()}
          </Avatar>
          <div>
            <Text strong style={{ fontSize: 16 }}>{user?.displayName || user?.username}</Text>
            <div><Text type="secondary">@{user?.username}</Text> <Tag color={roleColor} style={{ marginLeft: 8 }}>{roleLabel}</Tag></div>
          </div>
        </div>
        <Descriptions column={3} size="small">
          <Descriptions.Item label="用户名">{user?.username}</Descriptions.Item>
          <Descriptions.Item label="显示名称">{user?.displayName || '-'}</Descriptions.Item>
          <Descriptions.Item label="角色"><Tag color={roleColor}>{roleLabel}</Tag></Descriptions.Item>
          <Descriptions.Item label="账户状态">
            <Tag color={(user as any)?.status === 'active' ? 'green' : 'red'}>
              {(user as any)?.status === 'active' ? '正常' : '已禁用'}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="未读通知"><Badge count={unreadCount} size="small" /></Descriptions.Item>
          <Descriptions.Item label="消息提醒">已启用</Descriptions.Item>
        </Descriptions>
      </Card>

      {/* ============ 2. Notifications ============ */}
      <Card
        title={<Space><BellOutlined />消息通知</Space>}
        style={{ marginBottom: 16, borderRadius: 10 }}
        extra={
          <Space>
            {unreadCount > 0 && (
              <Button size="small" loading={markingAll} onClick={handleMarkAllRead} icon={<CheckCircleOutlined />}>
                全部已读
              </Button>
            )}
            <Button size="small" icon={<ReloadOutlined />} onClick={fetchNotifications}>刷新</Button>
          </Space>
        }
      >
        <Tabs
          activeKey={activeNotifTab}
          onChange={(key) => { setActiveNotifTab(key); setNotifPage(1); }}
          items={[
            {
              key: 'all', label: `全部通知 (${notifications.length})`,
              children: (
                <List
                  loading={notifLoading}
                  dataSource={paginatedNotifs}
                  locale={{ emptyText: <Empty description="暂无通知" /> }}
                  renderItem={(item: NotificationRow) => (
                    <List.Item
                      style={{
                        padding: '10px 12px', borderRadius: 8,
                        background: item.isRead ? 'transparent' : '#f6f8fa',
                        marginBottom: 4, cursor: 'default',
                      }}
                      actions={!item.isRead ? [
                        <Button type="link" size="small" icon={<CheckOutlined />}
                          onClick={() => handleMarkRead(item.id)}>已读</Button>,
                      ] : []}
                    >
                      <List.Item.Meta
                        avatar={
                          <Badge dot={!item.isRead} offset={[-4, 4]}>
                            <div style={{ width: 32, height: 32, borderRadius: 8, background: '#f0f2f5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              {NOTIFICATION_ICONS[item.type] || <BellOutlined />}
                            </div>
                          </Badge>
                        }
                        title={
                          <Space size={4}>
                            <Tag color={NOTIFICATION_COLORS[item.type] || 'default'} style={{ fontSize: 11 }}>
                              {NOTIFICATION_LABELS[item.type] || item.type}
                            </Tag>
                            <Text strong style={{ fontSize: 13 }}>{item.title}</Text>
                          </Space>
                        }
                        description={
                          <div>
                            <Paragraph ellipsis={{ rows: 1 }} style={{ marginBottom: 2, fontSize: 12, color: '#595959' }}>{item.content}</Paragraph>
                            <Space>
                              <ClockCircleOutlined style={{ fontSize: 11, color: '#bfbfbf' }} />
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                {new Date(item.createdAt).toLocaleString('zh-CN')}
                              </Text>
                              {item.demandCode && <Tag color="blue" style={{ fontSize: 10, margin: 0 }}>{item.demandCode}</Tag>}
                            </Space>
                          </div>
                        }
                      />
                    </List.Item>
                  )}
                />
              ),
            },
            {
              key: 'unread', label: `未读 (${unreadCount})`,
              children: (
                <List
                  loading={notifLoading}
                  dataSource={notifications}
                  locale={{ emptyText: <Empty description="所有通知已读" /> }}
                  renderItem={(item: NotificationRow) => (
                    <List.Item
                      style={{ padding: '10px 12px', borderRadius: 8, background: '#f6f8fa', marginBottom: 4 }}
                      actions={[
                        <Button type="link" size="small" icon={<CheckOutlined />}
                          onClick={() => handleMarkRead(item.id)}>已读</Button>,
                      ]}
                    >
                      <List.Item.Meta
                        avatar={
                          <div style={{ width: 32, height: 32, borderRadius: 8, background: '#f0f2f5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {NOTIFICATION_ICONS[item.type] || <BellOutlined />}
                          </div>
                        }
                        title={<Text strong style={{ fontSize: 13 }}>{item.title}</Text>}
                        description={<Text type="secondary" style={{ fontSize: 12 }}>{item.content}</Text>}
                      />
                    </List.Item>
                  )}
                />
              ),
            },
          ]}
        />
        {notifications.length > notifPageSize && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
            <Button size="small" onClick={() => setNotifPage((p) => Math.max(1, p - 1))} disabled={notifPage === 1}>上一页</Button>
            <Text style={{ margin: '0 12px', lineHeight: '24px' }}>{notifPage} / {Math.ceil(notifications.length / notifPageSize)}</Text>
            <Button size="small" onClick={() => setNotifPage((p) => p + 1)} disabled={notifPage >= Math.ceil(notifications.length / notifPageSize)}>下一页</Button>
          </div>
        )}
      </Card>

      {/* ============ 3. User Management (admin only) ============ */}
      {user?.role === 'system_admin' && (
        <Card
          title={<Space><TeamOutlined />用户管理</Space>}
          style={{ marginBottom: 16, borderRadius: 10 }}
          extra={<Button type="primary" size="small" icon={<PlusOutlined />} onClick={handleCreateUser}>新建用户</Button>}
        >
          <Space style={{ marginBottom: 12 }}>
            <AntInput
              prefix={<SearchOutlined />} placeholder="搜索用户名..."
              value={searchText}
              onChange={(e) => { setSearchText(e.target.value); setUserPage({ ...userPage, current: 1 }); }}
              style={{ width: 200 }} allowClear size="small"
            />
            <Select
              placeholder="角色" value={roleFilter} size="small"
              onChange={(v) => { setRoleFilter(v); setUserPage({ ...userPage, current: 1 }); }}
              style={{ width: 120 }} allowClear
            >
              {Object.entries(USER_ROLE_LABELS).map(([v, l]) => (
                <Select.Option key={v} value={v}>{l}</Select.Option>
              ))}
            </Select>
            <Tag>共 {filteredUsers.length} 人</Tag>
          </Space>

          <Table
            columns={[
              { title: '用户名', dataIndex: 'username', key: 'username', render: (t: string) => <Text strong>{t}</Text> },
              { title: '显示名称', dataIndex: 'displayName', key: 'displayName' },
              { title: '角色', dataIndex: 'role', key: 'role', render: (r: UserRole) => <Tag color={ROLE_COLORS[r]}>{USER_ROLE_LABELS[r]}</Tag> },
              { title: '状态', dataIndex: 'status', key: 'status', render: (s: string) => <Badge status={s === 'active' ? 'success' : 'default'} text={s === 'active' ? '活跃' : '已禁用'} /> },
              {
                title: '操作', key: 'actions', width: 200,
                render: (_: unknown, record: UserSafe) => (
                  <Space size={0}>
                    <Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEditUser(record)}>编辑</Button>
                    <Button type="link" size="small" onClick={() => handleToggleUserStatus(record)}>
                      {record.status === 'active' ? '禁用' : '启用'}
                    </Button>
                    {record.id !== user?.id && (
                      <Popconfirm title="确定删除？" onConfirm={() => handleDeleteUser(record.id)} okText="确定" cancelText="取消">
                        <Button type="link" size="small" danger icon={<DeleteOutlined />}>删除</Button>
                      </Popconfirm>
                    )}
                  </Space>
                ),
              },
            ]}
            dataSource={paginatedUsers}
            rowKey="id"
            loading={usersLoading}
            size="small"
            scroll={{ y: 300 }}
            pagination={{
              current: userPage.current, pageSize: userPage.pageSize, total: filteredUsers.length,
              showSizeChanger: true, pageSizeOptions: ['10', '20', '50'],
              showTotal: (total) => `共 ${total} 条`,
              onChange: (page, pageSize) => setUserPage({ current: page, pageSize }),
            }}
          />
        </Card>
      )}

      {/* ============ 4. Appearance ============ */}
      <Card title={<Space><BulbOutlined />外观设置</Space>} style={{ marginBottom: 16, borderRadius: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Space>
            {themeMode === 'dark' ? <MoonOutlined style={{ fontSize: 18, color: '#722ed1' }} /> : <SunOutlined style={{ fontSize: 18, color: '#faad14' }} />}
            <div>
              <Text strong>{themeMode === 'dark' ? '深色模式' : '浅色模式'}</Text>
              <div><Text type="secondary" style={{ fontSize: 12 }}>{themeMode === 'dark' ? '适合暗光环境，减少眼部疲劳' : '适合明亮环境，更高对比度'}</Text></div>
            </div>
          </Space>
          <Switch checked={themeMode === 'dark'} checkedChildren={<MoonOutlined />} unCheckedChildren={<SunOutlined />} onChange={toggleTheme} />
        </div>
      </Card>

      {/* ============ 5. AI Model ============ */}
      <Card
        title={<Space><RobotOutlined />AI 模型配置</Space>}
        style={{ marginBottom: 16, borderRadius: 10 }}
        extra={
          <Space>
            <Button size="small" icon={<ApiOutlined />} onClick={() => setChatModalVisible(true)} disabled={aiConfigs.length === 0}>快速体验</Button>
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={handleCreateAiConfig}>添加配置</Button>
          </Space>
        }
      >
        {aiConfigLoading ? <Spin /> : aiConfigs.length === 0 ? (
          <Empty description="暂无 AI 配置" image={Empty.PRESENTED_IMAGE_SIMPLE}>
            <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>添加 OpenAI、Anthropic、DeepSeek 或自定义 API 配置</Text>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleCreateAiConfig}>添加配置</Button>
          </Empty>
        ) : (
          <Table
            dataSource={aiConfigs}
            rowKey="id"
            size="small"
            pagination={false}
            columns={[
              {
                title: '提供商', dataIndex: 'provider', key: 'provider', width: 100,
                render: (provider: string) => {
                  const info = PROVIDER_OPTIONS[provider] || { label: provider };
                  return <Tag icon={<ApiOutlined />} color={provider === 'openai' ? 'green' : provider === 'anthropic' ? 'purple' : provider === 'deepseek' ? 'blue' : 'default'}>{info.label}</Tag>;
                },
              },
              { title: '模型', dataIndex: 'model', key: 'model', width: 140 },
              {
                title: 'API Key', dataIndex: 'apiKey', key: 'apiKey', width: 140,
                render: (key: string) => key ? (
                  <Tooltip title={`${key.substring(0, 8)}...${key.substring(key.length - 4)}`}>
                    <Tag color="green" style={{ cursor: 'pointer' }}>✅ 已配置</Tag>
                  </Tooltip>
                ) : (
                  <Tag color="red">❌ 未设置</Tag>
                ),
              },
              {
                title: '首选', dataIndex: 'isPreferred', key: 'isPreferred', width: 60,
                render: (v: boolean) => v ? <Tag color="gold" icon={<ThunderboltOutlined />}>首选</Tag> : null,
              },
              {
                title: '操作', key: 'actions', width: 200,
                render: (_: unknown, record: any) => (
                  <Space size={4}>
                    <Button type="link" size="small" icon={<LinkOutlined />}
                      loading={testingId === record.id}
                      onClick={() => handleTestConnection(record.id)}>测试</Button>
                    <Button type="link" size="small" icon={<EditOutlined />}
                      onClick={() => handleEditAiConfig(record)}>编辑</Button>
                    <Popconfirm title="确定删除此配置？" onConfirm={() => handleDeleteAiConfig(record.id)}>
                      <Button type="link" size="small" danger icon={<DeleteOutlined />}>删除</Button>
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        )}
        {testResult && (
          <Alert
            type={testResult.success ? 'success' : 'error'}
            message={testResult.success ? '连接测试' : '连接失败'}
            description={testResult.message}
            showIcon
            closable
            style={{ marginTop: 12, borderRadius: 8 }}
            onClose={() => setTestResult(null)}
          />
        )}
      </Card>

      {/* ============ 6. Backup ============ */}
      <Card
        title={<Space><DatabaseOutlined />数据备份与恢复</Space>}
        style={{ marginBottom: 16, borderRadius: 10 }}
        extra={
          <Space>
            <Button type="primary" size="small" icon={<DownloadOutlined />} onClick={handleCreateBackup} loading={backupLoading}>创建备份</Button>
            <Button size="small" icon={<ReloadOutlined />} onClick={loadBackups}>刷新</Button>
          </Space>
        }
      >
        <Alert message="自动备份策略" description="应用启动时自动检查，每天最多备份一次，默认保留最近10个备份文件。备份存储在用户数据目录下的 backups 文件夹中。" type="info" showIcon style={{ marginBottom: 12, borderRadius: 8 }} />
        <Table
          dataSource={backups}
          columns={[
            { title: '备份文件', dataIndex: 'fileName', key: 'fileName', render: (n: string) => <Space><DatabaseOutlined style={{ color: '#1677ff' }} /><Text>{n}</Text></Space> },
            { title: '大小', dataIndex: 'size', key: 'size', width: 100, render: (s: number) => <Text type="secondary">{formatSize(s)}</Text> },
            { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180, render: (v: string) => <Text type="secondary">{new Date(v).toLocaleString('zh-CN')}</Text> },
            {
              title: '操作', key: 'action', width: 120,
              render: (_: unknown, record: BackupFile) => (
                <Popconfirm title="确认恢复" description="恢复将替换当前数据库。" onConfirm={() => handleRestore(record.filePath)} okText="恢复" cancelText="取消">
                  <Button type="link" size="small" icon={<CloudUploadOutlined />}>恢复</Button>
                </Popconfirm>
              ),
            },
          ]}
          rowKey="filePath"
          size="small"
          loading={backupLoading}
          locale={{ emptyText: '暂无备份文件，点击上方"创建备份"按钮创建第一个备份' }}
          pagination={{ pageSize: 5, showSizeChanger: true, pageSizeOptions: ['5', '10', '20'],
            showTotal: (total, range) => `${range[0]}-${range[1]} / 共 ${total} 条`,
          }}
        />
      </Card>

      {/* ============ 7. Data Management ============ */}
      <Card
        title={<Space><DatabaseOutlined />数据管理</Space>}
        style={{ marginBottom: 16, borderRadius: 10 }}
        extra={
          <Button
            danger
            size="small"
            icon={<ClearOutlined />}
            onClick={() => { setClearResult(null); setClearModalVisible(true); }}
          >
            清除所有数据
          </Button>
        }
      >
        <Alert
          type="warning"
          showIcon
          icon={<ExclamationCircleOutlined />}
          message="清除所有业务数据"
          description={
            <span>
              将删除所有项目集、项目、任务、个人任务、操作记录、通知等业务数据。
              <br />
              <strong>保留内容：</strong>用户账号、AI 模型配置不受影响。
              <br />
              <Text type="danger">此操作不可撤销，建议先创建备份。</Text>
            </span>
          }
          style={{ borderRadius: 8, marginBottom: 12 }}
        />
        <Modal
          title={<Space><ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />确认清除所有数据</Space>}
          open={clearModalVisible}
          onCancel={() => setClearModalVisible(false)}
          footer={[
            <Button key="cancel" onClick={() => setClearModalVisible(false)}>取消</Button>,
            <Button key="clear" type="primary" danger loading={clearing}
              onClick={async () => {
                await handleClearAllData();
                setClearModalVisible(false);
              }}
            >
              {clearing ? '清除中...' : '确认清除'}
            </Button>,
          ]}
          width={480}
        >
          <div style={{ padding: '16px 0' }}>
            <Paragraph>
              <Text strong>您确定要清除所有业务数据吗？</Text>
            </Paragraph>
            <Paragraph>
              此操作将删除以下所有数据：
            </Paragraph>
            <ul style={{ lineHeight: 2 }}>
              <li>项目集 (Portfolios)</li>
              <li>项目 (Projects)</li>
              <li>项目任务 (Tasks) 及阶段数据</li>
              <li>个人任务 (Personal Tasks) 及清单</li>
              <li>操作历史记录</li>
              <li>消息通知</li>
              <li>任务评论与依赖关系</li>
            </ul>
            <Paragraph type="warning">
              <Text type="danger"><ExclamationCircleOutlined /> 此操作不可撤销！</Text>
              <br />
              <Text type="secondary">建议先创建数据备份，清除后可导入备份恢复。</Text>
            </Paragraph>
          </div>
        </Modal>

        {clearResult && (
          <Alert
            type="success"
            showIcon
            message="数据清除完成"
            description={`已成功删除 ${clearResult.deleted} 条业务数据。用户账号与 AI 配置保持不变。请刷新页面查看。`}
            closable
            style={{ borderRadius: 8 }}
            onClose={() => setClearResult(null)}
          />
        )}
      </Card>

      {/* ============ 8. About ============ */}
      <Card title={<Space><InfoCircleOutlined />关于</Space>} style={{ borderRadius: 10 }}>
        <Descriptions column={2} size="small">
          <Descriptions.Item label="应用名称">TaskFlow-AI</Descriptions.Item>
          <Descriptions.Item label="版本"><Tag color="blue">v1.8.1</Tag></Descriptions.Item>
          <Descriptions.Item label="作者">duqk (411933120@qq.com)</Descriptions.Item>
          <Descriptions.Item label="技术栈">Electron 31 + React 18 + TypeScript 5</Descriptions.Item>
          <Descriptions.Item label="数据库">sql.js (WebAssembly SQLite)</Descriptions.Item>
          <Descriptions.Item label="UI 框架">Ant Design 5 + ECharts 5</Descriptions.Item>
          <Descriptions.Item label="构建工具">Vite + tsc + electron-builder</Descriptions.Item>
          <Descriptions.Item label="描述" span={2}>TaskFlow-AI — 智能任务管理工具，支持项目集-项目-任务三级组织、全生命周期管理、AI 智能体、个人任务、知识库、看板、智能预警与数据可视化。</Descriptions.Item>
        </Descriptions>
      </Card>

      {/* ===== Modals ===== */}
      <Modal title="修改密码" open={showPasswordModal} onOk={handleChangePassword}
        onCancel={() => { setShowPasswordModal(false); passwordForm.resetFields(); }}
        okText="确认修改" cancelText="取消" destroyOnClose>
        <Form form={passwordForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="oldPassword" label="当前密码" rules={[{ required: true, message: '请输入当前密码' }]}>
            <Input.Password placeholder="请输入当前密码" />
          </Form.Item>
          <Form.Item name="newPassword" label="新密码" rules={[{ required: true, message: '请输入新密码' }, { min: 6, message: '密码至少6位' }]}>
            <Input.Password placeholder="新密码（至少6位）" />
          </Form.Item>
          <Form.Item name="confirmPassword" label="确认新密码" dependencies={['newPassword']}
            rules={[{ required: true, message: '请确认新密码' }, ({ getFieldValue }) => ({ validator(_, value) { if (!value || getFieldValue('newPassword') === value) return Promise.resolve(); return Promise.reject(new Error('两次输入的密码不一致')); } })]}>
            <Input.Password placeholder="请再次输入新密码" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="编辑个人信息" open={showProfileModal} onOk={handleUpdateProfile}
        onCancel={() => { setShowProfileModal(false); profileForm.resetFields(); }}
        okText="保存" cancelText="取消" destroyOnClose>
        <Form form={profileForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="displayName" label="显示名称" rules={[{ required: true, message: '请输入显示名称' }]}>
            <Input placeholder="如：张三" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title={editingUser ? '编辑用户' : '新建用户'} open={userModalVisible}
        onOk={handleSubmitUser} onCancel={() => setUserModalVisible(false)}
        okText={editingUser ? '保存' : '创建'} cancelText="取消" destroyOnClose>
        <Form form={userForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="displayName" label="显示名称" rules={[{ required: true, message: '请输入显示名称' }]}>
            <Input prefix={<UserOutlined />} placeholder="如：张三" />
          </Form.Item>
          {!editingUser && (
            <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
              <Input prefix={<UserOutlined />} placeholder="登录用户名" />
            </Form.Item>
          )}
          {!editingUser && (
            <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }, { min: 6, message: '密码至少6位' }]}>
              <Input.Password prefix={<LockOutlined />} placeholder="密码（至少6位）" />
            </Form.Item>
          )}
          <Form.Item name="role" label="角色" rules={[{ required: true, message: '请选择角色' }]}>
            <Select placeholder="选择角色">
              {Object.entries(USER_ROLE_LABELS).map(([v, l]) => (
                <Select.Option key={v} value={v}>{l}</Select.Option>
              ))}
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      {/* ===== AI Config Modal ===== */}
      <Modal title={editingAiConfig ? '编辑 AI 配置' : '添加 AI 配置'} open={aiConfigModalVisible}
        onOk={handleSubmitAiConfig} onCancel={() => { setAiConfigModalVisible(false); setTestResult(null); }}
        okText={editingAiConfig ? '保存' : '添加'} cancelText="取消" destroyOnClose width={560}>
        <Form form={aiForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="provider" label="提供商" rules={[{ required: true, message: '请选择提供商' }]}>
            <Select placeholder="选择 AI 提供商" onChange={() => aiForm.setFieldsValue({ model: undefined, apiUrl: undefined })}>
              {Object.entries(PROVIDER_OPTIONS).map(([key, opt]) => (
                <Select.Option key={key} value={key}>
                  <Space><ApiOutlined />{opt.label}</Space>
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.provider !== cur.provider}>
            {({ getFieldValue }) => {
              const provider = getFieldValue('provider');
              const models = getModelOptions(provider);
              return (
                <>
                  <Form.Item name="model" label="模型" rules={[{ required: true, message: '请选择或输入模型' }]}>
                    {models.length > 0 ? (
                      <Select placeholder="选择模型" mode={provider === 'custom' ? 'editable' : undefined}>
                        {models.map((m: any) => (
                          <Select.Option key={m.model} value={m.model}>{m.displayName}</Select.Option>
                        ))}
                      </Select>
                    ) : (
                      <Input placeholder="输入模型名称，如 gpt-4o" />
                    )}
                  </Form.Item>
                  <Form.Item name="apiKey" label={<Space>API Key {editingAiConfig && <Badge status="success" text="已保存" />}</Space>}
                    rules={[{ required: true, message: '请输入 API Key' }]}
                    extra={editingAiConfig ? '当前 Key 已保存在数据库中，如需查看请点击右侧👁️图标，保持原值不变则无需修改' : ''}>
                    <Input.Password
                      placeholder={editingAiConfig ? '不修改则无需填写，原 Key 会自动保留' : 'sk-...'}
                      iconRender={(visible) => visible ? <EyeTwoTone /> : <EyeInvisibleOutlined />}
                    />
                  </Form.Item>
                  <Form.Item name="apiUrl" label="API 地址"
                    help={provider !== 'custom' && PROVIDER_OPTIONS[provider]?.defaultUrl ? `默认: ${PROVIDER_OPTIONS[provider].defaultUrl}` : '请输入自定义 API 地址'}>
                    <Input placeholder={PROVIDER_OPTIONS[provider]?.defaultUrl || 'https://'} />
                  </Form.Item>
                </>
              );
            }}
          </Form.Item>
          <Form.Item name="isPreferred" label="设为首选模型" valuePropName="checked">
            <Switch checkedChildren={<ThunderboltOutlined />} unCheckedChildren="否" />
          </Form.Item>
        </Form>
      </Modal>

      {/* ===== AI Chat Test Modal ===== */}
      <Modal title={<Space><RobotOutlined />AI 快速体验</Space>} open={chatModalVisible}
        onCancel={() => { setChatModalVisible(false); setChatResponse(''); setChatInput(''); }}
        footer={null} destroyOnClose width={600}>
        <div style={{ marginBottom: 12 }}>
          <Input.TextArea
            rows={3}
            placeholder="输入你想问的问题，测试 AI 模型回复效果..."
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
          />
          <Button type="primary" style={{ marginTop: 8 }} icon={<ApiOutlined />}
            loading={chatLoading} onClick={handleAiChat} disabled={!chatInput.trim()}>
            发送
          </Button>
        </div>
        {chatResponse && (
          <Card size="small" style={{ borderRadius: 8, background: '#f6f8fa' }}>
            <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.7 }}>{chatResponse}</div>
          </Card>
        )}
      </Modal>
    </div>
  );
}
