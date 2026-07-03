import { useState, useEffect, useCallback, useMemo, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Popover, List, Tag, Typography, Badge, Space } from 'antd';
import {
  BellOutlined, WarningOutlined, InfoCircleOutlined,
  UserOutlined, CheckCircleOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '../../stores/auth.store';
import { ipc } from '../../ipc';
import type { NotificationRow } from '@shared/ipc/types';

const { Text } = Typography;

const NOTIFICATION_ICONS: Record<string, React.ReactNode> = {
  TASK_OVERDUE: <WarningOutlined style={{ color: '#ff4d4f', fontSize: 18 }} />,
  STATUS_CHANGE: <InfoCircleOutlined style={{ color: '#1677ff', fontSize: 18 }} />,
  COMMENT_ADDED: <BellOutlined style={{ color: '#722ed1', fontSize: 18 }} />,
  TASK_ASSIGNED: <UserOutlined style={{ color: '#fa8c16', fontSize: 18 }} />,
  SYSTEM: <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 18 }} />,
};

/**
 * Isolated notification popover.
 * Own state + own IPC calls — re-renders do NOT cascade to parent MainLayout.
 */
export const NotificationPopover = memo(function NotificationPopover() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Load unread count on mount
  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      try {
        const countRaw = await ipc.invokeRaw('notification:unreadCount', user.id);
        const count = typeof countRaw === 'number' ? countRaw : (countRaw as any)?.data || 0;
        setUnreadCount(count);
      } catch (e) { console.warn('[Notification] Initial count load failed:', e); }
    })();
  }, [user?.id]);

  const handleOpen = useCallback(async (open: boolean) => {
    if (!open || !user?.id) return;
    try {
      const rawData = await ipc.invokeRaw('notification:list', user.id, 10, false);
      const data = Array.isArray(rawData) ? rawData : (rawData as any)?.data || [];
      setNotifications(data as NotificationRow[]);
      // Refresh unread count
      try {
        const countRaw = await ipc.invokeRaw('notification:unreadCount', user.id);
        const count = typeof countRaw === 'number' ? countRaw : (countRaw as any)?.data || 0;
        setUnreadCount(count);
      } catch (e) { console.warn('[Notification] Refresh count failed:', e); }
    } catch (e) { console.warn('[Notification] Load list failed:', e); }
  }, [user?.id]);

  const handleClick = useCallback(async (notif: NotificationRow) => {
    if (notif.taskId) {
      navigate(`/tasks/${notif.taskId}`);
    }
    if (!notif.isRead) {
      try { await ipc.invokeRaw('notification:markRead', notif.id); } catch (e) { console.warn('[Notification] Failed to mark read:', e); }
      setUnreadCount(prev => Math.max(0, prev - 1));
    }
  }, [navigate]);

  const content = useMemo(() => (
    <div style={{ width: 360, maxHeight: 420, overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid #f0f0f0' }}>
        <Text strong style={{ fontSize: 15 }}><BellOutlined style={{ marginRight: 6 }} />消息通知</Text>
        <a onClick={() => navigate('/settings')} style={{ fontSize: 13 }}>查看全部</a>
      </div>
      {notifications.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 32, color: '#bfbfbf' }}>
          <CheckCircleOutlined style={{ fontSize: 32, marginBottom: 8, display: 'block', color: '#52c41a' }} />
          <Text type="secondary">暂无消息</Text>
        </div>
      ) : (
        <List size="small" dataSource={notifications} renderItem={(notif: NotificationRow) => (
          <List.Item
            style={{
              cursor: 'pointer', padding: '10px 8px', borderRadius: 6,
              background: notif.isRead ? 'transparent' : '#f6f8fa',
              transition: 'background 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#e6f4ff'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = notif.isRead ? 'transparent' : '#f6f8fa'; }}
            onClick={() => handleClick(notif)}
          >
            <List.Item.Meta
              avatar={NOTIFICATION_ICONS[notif.type] || <BellOutlined style={{ fontSize: 18 }} />}
              title={
                <Space size={4}>
                  {!notif.isRead && <Badge status="processing" />}
                  <Text style={{ fontSize: 13, fontWeight: notif.isRead ? 400 : 600 }}>{notif.title}</Text>
                </Space>
              }
              description={
                <div>
                  <Text type="secondary" style={{ fontSize: 12 }} ellipsis>{notif.content}</Text>
                  {notif.demandCode && (
                    <div style={{ marginTop: 4 }}>
                      <Tag color="blue" style={{ fontSize: 10, margin: 0 }}>{notif.demandCode}</Tag>
                    </div>
                  )}
                </div>
              }
            />
          </List.Item>
        )} />
      )}
    </div>
  ), [notifications, navigate, handleClick]);

  return (
    <Popover
      content={content}
      trigger="click"
      onOpenChange={handleOpen}
      placement="bottomRight"
      destroyTooltipOnHide
    >
      <div style={{
        display: 'flex', alignItems: 'center', gap: 4,
        padding: '4px 10px', borderRadius: 6, cursor: 'pointer',
        transition: 'all 0.2s',
      }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#f0f5ff'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
      >
        <Badge count={unreadCount} size="small" offset={[2, -2]}
          className={unreadCount > 0 ? 'tf-badge-pulse' : ''}>
          <BellOutlined style={{ fontSize: 16, color: unreadCount > 0 ? '#1677ff' : '#8c8c8c' }} />
        </Badge>
        <span style={{ marginLeft: 2, fontSize: 13, color: '#8c8c8c' }}>通知</span>
      </div>
    </Popover>
  );
});
