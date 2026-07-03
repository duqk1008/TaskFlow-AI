import { useState, useCallback, useMemo, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Popover, List, Tag, Typography, Checkbox, Badge } from 'antd';
import {
  CalendarOutlined, CheckCircleOutlined, StarFilled,
} from '@ant-design/icons';
import { useAuthStore } from '../../stores/auth.store';
import { PRIORITY_COLORS } from '@shared/types/common';
import { ipc } from '../../ipc';

const { Text } = Typography;

interface SimplePersonalTask {
  id: string;
  title: string;
  priority: string | null;
  dueDate: string | null;
  isCompleted: boolean;
  listName: string | null;
}

/**
 * Isolated today-tasks popover.
 * Own state + own IPC calls — re-renders do NOT cascade to parent MainLayout.
 */
export const TodayTasksPopover = memo(function TodayTasksPopover() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const [tasks, setTasks] = useState<SimplePersonalTask[]>([]);
  const [loading, setLoading] = useState(false);

  const handleOpen = useCallback(async (open: boolean) => {
    if (!open || !user?.id) return;
    setLoading(true);
    try {
      const result = await ipc.invoke('personal:list', {
        createdBy: user.username || 'admin',
        viewMode: 'today',
      });
      if (result.success && result.data) {
        setTasks((result.data || []).map((t: any) => ({
          id: t.id, title: t.title, priority: t.priority || null,
          dueDate: t.dueDate || null, isCompleted: t.isCompleted || false,
          listName: t.listName || null,
        })));
      } else {
        setTasks([]);
      }
    } catch {
      setTasks([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.username]);

  const handleToggle = useCallback(async (task: SimplePersonalTask) => {
    try {
      await ipc.invoke('personal:update', task.id, { isCompleted: !task.isCompleted });
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, isCompleted: !t.isCompleted } : t));
    } catch (e) { console.warn('[TodayTasks] Toggle failed:', e); }
  }, []);

  const incompleteCount = tasks.filter(t => !t.isCompleted).length;

  const content = useMemo(() => (
    <div style={{ width: 360, maxHeight: 420 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid #f0f0f0' }}>
        <Text strong style={{ fontSize: 15 }}><CalendarOutlined style={{ marginRight: 6 }} />今日待办</Text>
        <a onClick={() => navigate('/personal')} style={{ fontSize: 13 }}>查看全部</a>
      </div>
      {loading ? (
        <div style={{ textAlign: 'center', padding: 24, color: '#8c8c8c' }}>加载中...</div>
      ) : tasks.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 24, color: '#bfbfbf' }}>
          <CheckCircleOutlined style={{ fontSize: 28, color: '#52c41a', marginBottom: 8, display: 'block' }} />
          <Text type="secondary">今日暂无待办任务</Text>
        </div>
      ) : (
        <List
          size="small"
          dataSource={tasks}
          renderItem={(task) => (
            <List.Item
              style={{
                padding: '8px 8px', borderRadius: 6, cursor: 'pointer',
                opacity: task.isCompleted ? 0.45 : 1, transition: 'background 0.2s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#f6f8fa'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              onClick={() => navigate('/personal')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}>
                <Checkbox checked={task.isCompleted}
                  onChange={(e) => { e.stopPropagation(); handleToggle(task); }} />
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {task.priority && task.priority !== 'P3' && (
                    <StarFilled style={{ color: PRIORITY_COLORS[task.priority] || '#d9d9d9', fontSize: 10 }} />
                  )}
                  <Text style={{
                    fontSize: 13,
                    textDecoration: task.isCompleted ? 'line-through' : 'none',
                    color: 'var(--text-primary, #1f1f1f)',
                  }} ellipsis>{task.title}</Text>
                  {task.listName && (
                    <Tag style={{ fontSize: 10, margin: 0, lineHeight: '18px' }}>{task.listName}</Tag>
                  )}
                </div>
              </div>
            </List.Item>
          )}
        />
      )}
    </div>
  ), [tasks, loading, navigate, handleToggle]);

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
        color: incompleteCount > 0 ? '#1677ff' : '#8c8c8c', fontSize: 13,
        transition: 'all 0.2s',
      }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#f0f5ff'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
      >
        <Badge count={incompleteCount} size="small" offset={[2, -2]}>
          <CalendarOutlined style={{ fontSize: 16 }} />
        </Badge>
        <span style={{ marginLeft: 4 }}>我的待办</span>
      </div>
    </Popover>
  );
});
