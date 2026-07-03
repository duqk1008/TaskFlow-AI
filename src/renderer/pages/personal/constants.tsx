/**
 * TaskFlow — Personal Page Constants
 */
import { CalendarOutlined, AppstoreOutlined, ClockCircleOutlined, InboxOutlined } from '@ant-design/icons';

export const PRIORITY_LABELS: Record<string, string> = {
  P0: '紧急',
  P1: '高',
  P2: '中',
  P3: '低',
};

export const VIEW_OPTIONS = [
  { label: '日', value: 'day', icon: <CalendarOutlined /> },
  { label: '周', value: 'week', icon: <AppstoreOutlined /> },
  { label: '月', value: 'month', icon: <CalendarOutlined /> },
  { label: '时间轴', value: 'timeline', icon: <ClockCircleOutlined /> },
  { label: '全部', value: 'all', icon: <InboxOutlined /> },
];
