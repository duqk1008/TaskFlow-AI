/**
 * TaskFlow — User Center Page
 * Shows user profile, notification history, and account management.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, Typography, Descriptions, Tabs, List, Tag, Button, Badge, Space, Empty, message as antMsg, Pagination } from 'antd';
import {
  UserOutlined, BellOutlined, CheckCircleOutlined, ClockCircleOutlined,
  WarningOutlined, InfoCircleOutlined, MailOutlined, ReloadOutlined,
  DeleteOutlined, CheckOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '../../stores/auth.store';
import { USER_ROLE_LABELS } from '@shared/types/common';
import { ipc } from '../../ipc';
import type { NotificationRow } from '@shared/ipc/types';

const { Title, Text, Paragraph } = Typography;

const NOTIFICATION_ICONS: Record<string, React.ReactNode> = {
  TASK_OVERDUE: <WarningOutlined style={{ color: '#ff4d4f', fontSize: 18 }} />,
  STATUS_CHANGE: <InfoCircleOutlined style={{ color: '#1677ff', fontSize: 18 }} />,
  COMMENT_ADDED: <MailOutlined style={{ color: '#722ed1', fontSize: 18 }} />,
  TASK_ASSIGNED: <UserOutlined style={{ color: '#fa8c16', fontSize: 18 }} />,
  SYSTEM: <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 18 }} />,
};

const NOTIFICATION_COLORS: Record<string, string> = {
  TASK_OVERDUE: 'error',
  STATUS_CHANGE: 'processing',
  COMMENT_ADDED: 'purple',
  TASK_ASSIGNED: 'warning',
  SYSTEM: 'success',
};

const NOTIFICATION_LABELS: Record<string, string> = {
  TASK_OVERDUE: '延期预警',
  STATUS_CHANGE: '状态变更',
  COMMENT_ADDED: '评论提醒',
  TASK_ASSIGNED: '任务分配',
  SYSTEM: '系统通知',
};

export function UserCenterPage() {
  const user = useAuthStore((s) => s.user);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [notifPage, setNotifPage] = useState(1);
  const notifPageSize = 15;

  const fetchNotifications = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const [listResult, countResult] = await Promise.all([
        ipc.invokeRaw('notification:list', user.id, 100, activeTab === 'unread'),
        ipc.invokeRaw('notification:unreadCount', user.id),
      ]);
      if (listResult) {
        // Result could be IpcResult or raw data
        const data = Array.isArray(listResult) ? listResult : (listResult as any)?.data || [];
        setNotifications(data as NotificationRow[]);
      }
      if (typeof countResult === 'number') {
        setUnreadCount(countResult);
      } else if ((countResult as any)?.data !== undefined) {
        setUnreadCount((countResult as any).data);
      }
    } catch (e) {
      console.error('[UserCenter] Failed to load notifications:', e);
    } finally {
      setLoading(false);
    }
  }, [user?.id, activeTab]);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  // Paginated notifications
  const paginatedNotifs = useMemo(() => {
    const start = (notifPage - 1) * notifPageSize;
    return notifications.slice(start, start + notifPageSize);
  }, [notifications, notifPage]);

  const handleTabChange = (key: string) => {
    setActiveTab(key);
    setNotifPage(1);
  };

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

  const handleNotificationClick = (notif: NotificationRow) => {
    if (notif.taskId) {
      // Navigate to task detail
      window.location.hash = `#/tasks/${notif.taskId}`;
    }
    if (!notif.isRead) handleMarkRead(notif.id);
  };

  const tabItems = [
    {
      key: 'all', label: `全部通知 (${notifications.length})`,
      children: (
        <List
          loading={loading}
          dataSource={paginatedNotifs}
          locale={{ emptyText: <Empty description="暂无通知" /> }}
          renderItem={(item) => (
            <List.Item
              style={{
                cursor: item.taskId ? 'pointer' : 'default',
                padding: '12px 16px',
                borderRadius: 8,
                background: item.isRead ? 'transparent' : 'var(--bg-body, #f6f8fa)',
                marginBottom: 4,
                transition: 'background 0.2s',
              }}
              onClick={() => handleNotificationClick(item)}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-body, #e6f4ff)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = item.isRead ? 'transparent' : 'var(--bg-body, #f6f8fa)')}
            >
              <List.Item.Meta
                avatar={
                  <Badge dot={!item.isRead} offset={[-4, 4]}>
                    <div style={{
                      width: 36, height: 36, borderRadius: 10,
                      background: 'var(--bg-body, #f0f2f5)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {NOTIFICATION_ICONS[item.type] || <BellOutlined />}
                    </div>
                  </Badge>
                }
                title={
                  <Space>
                    <Tag color={NOTIFICATION_COLORS[item.type] || 'default'} style={{ fontSize: 11 }}>
                      {NOTIFICATION_LABELS[item.type] || item.type}
                    </Tag>
                    <Text strong style={{ fontSize: 14 }}>{item.title}</Text>
                    {!item.isRead && <Badge status="processing" />}
                  </Space>
                }
                description={
                  <div>
                    <Paragraph ellipsis={{ rows: 2 }} style={{ marginBottom: 4, color: 'var(--text-secondary, #595959)', fontSize: 13 }}>
                      {item.content}
                    </Paragraph>
                    <Space>
                      <ClockCircleOutlined style={{ fontSize: 11, color: '#bfbfbf' }} />
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {new Date(item.createdAt).toLocaleString('zh-CN')}
                      </Text>
                      {item.demandCode && (
                        <Tag color="blue" style={{ fontSize: 11, margin: 0 }}>{item.demandCode}</Tag>
                      )}
                    </Space>
                  </div>
                }
              />
              {!item.isRead && (
                <Button type="link" size="small" icon={<CheckOutlined />}
                  onClick={(e) => { e.stopPropagation(); handleMarkRead(item.id); }}>
                  已读
                </Button>
              )}
            </List.Item>
          )}
        />
      ),
    },
    {
      key: 'unread', label: `未读 (${unreadCount})`,
      children: (
        <List
          loading={loading}
          dataSource={notifications}
          locale={{ emptyText: <Empty description="所有通知已读" /> }}
          renderItem={(item) => (
            <List.Item
              style={{
                cursor: item.taskId ? 'pointer' : 'default',
                padding: '12px 16px',
                borderRadius: 8,
                background: 'var(--bg-body, #f6f8fa)',
                marginBottom: 4,
              }}
              onClick={() => handleNotificationClick(item)}
            >
              <List.Item.Meta
                avatar={
                  <div style={{
                    width: 36, height: 36, borderRadius: 10,
                    background: 'var(--bg-body, #f0f2f5)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {NOTIFICATION_ICONS[item.type] || <BellOutlined />}
                  </div>
                }
                title={
                  <Space>
                    <Tag color={NOTIFICATION_COLORS[item.type] || 'default'} style={{ fontSize: 11 }}>
                      {NOTIFICATION_LABELS[item.type] || item.type}
                    </Tag>
                    <Text strong style={{ fontSize: 14 }}>{item.title}</Text>
                  </Space>
                }
                description={
                  <div>
                    <Paragraph ellipsis={{ rows: 2 }} style={{ marginBottom: 4, fontSize: 13, color: '#595959' }}>
                      {item.content}
                    </Paragraph>
                    <Space>
                      <ClockCircleOutlined style={{ fontSize: 11, color: '#bfbfbf' }} />
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {new Date(item.createdAt).toLocaleString('zh-CN')}
                      </Text>
                      {item.demandCode && (
                        <Tag color="blue" style={{ fontSize: 11, margin: 0 }}>{item.demandCode}</Tag>
                      )}
                    </Space>
                  </div>
                }
              />
              <Button type="link" size="small" icon={<CheckOutlined />}
                onClick={(e) => { e.stopPropagation(); handleMarkRead(item.id); }}>
                已读
              </Button>
            </List.Item>
          )}
        />
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={4} style={{ margin: 0 }}>用户中心</Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchNotifications}>刷新</Button>
        </Space>
      </div>

      {/* User profile card */}
      <Card style={{ marginBottom: 20 }} styles={{ body: { padding: 24 } }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{
            width: 64, height: 64, borderRadius: 16,
            background: 'linear-gradient(135deg, #1677ff, #4096ff)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 28, color: '#fff', fontWeight: 700, flexShrink: 0,
          }}>
            {(user?.displayName || user?.username || '?').charAt(0).toUpperCase()}
          </div>
          <div style={{ flex: 1 }}>
            <Title level={3} style={{ margin: 0 }}>{user?.displayName || user?.username}</Title>
            <Space style={{ marginTop: 8 }}>
              <Tag color="blue">{USER_ROLE_LABELS[user?.role || 'user']}</Tag>
              <Text type="secondary">@{user?.username}</Text>
            </Space>
          </div>
        </div>
        <Descriptions column={3} bordered size="small" style={{ marginTop: 20 }}>
          <Descriptions.Item label="用户名">{user?.username}</Descriptions.Item>
          <Descriptions.Item label="显示名称">{user?.displayName}</Descriptions.Item>
          <Descriptions.Item label="角色">{USER_ROLE_LABELS[user?.role || 'user']}</Descriptions.Item>
          <Descriptions.Item label="账户状态">
            <Tag color={(user as any)?.status === 'active' ? 'green' : 'red'}>
              {(user as any)?.status === 'active' ? '正常' : '已禁用'}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="未读通知">
            <Badge count={unreadCount} size="small" />
          </Descriptions.Item>
          <Descriptions.Item label="消息提醒">已启用</Descriptions.Item>
        </Descriptions>
      </Card>

      {/* Notifications */}
      <Card
        title={<Space><BellOutlined /> 消息通知</Space>}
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
        <Tabs activeKey={activeTab} onChange={handleTabChange} items={tabItems} />
          {notifications.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
              <Pagination
                current={notifPage}
                pageSize={notifPageSize}
                total={notifications.length}
                showSizeChanger
                pageSizeOptions={['10', '15', '30', '50']}
                showTotal={(total, range) => `${range[0]}-${range[1]} / 共 ${total} 条`}
                onChange={(page, pageSize) => { setNotifPage(page); }}
              />
            </div>
          )}
      </Card>
    </div>
  );
}
