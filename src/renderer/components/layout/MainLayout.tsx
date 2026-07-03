import { useState, useMemo, useCallback } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Space, Typography, Breadcrumb } from 'antd';
import {
  DashboardOutlined, FolderOutlined, UnorderedListOutlined, UserOutlined,
  AlertOutlined, BarChartOutlined, SettingOutlined,
  ArrowLeftOutlined,
  ProjectOutlined, HomeOutlined,
  FileTextOutlined, RobotOutlined, AppstoreOutlined, BookOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { useAuthStore } from '../../stores/auth.store';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { AvatarDropdown } from './AvatarDropdown';
import { TodayTasksPopover } from './TodayTasksPopover';
import { NotificationPopover } from './NotificationPopover';

const { Sider, Content } = Layout;

type MenuItem = Required<MenuProps>['items'][number];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': '工作台', '/portfolios': '项目集管理', '/tasks': '任务中心',
  '/personal': '个人任务', '/kanban': '待办看板', '/knowledge': '知识库', '/alerts': '预警中心', '/analytics': '数据分析',
  '/weekly-report': '项目周报', '/meeting-minutes': '会议纪要', '/ai-search': 'AI 智能搜索', '/ai-assistant': 'AI 智能助手', '/settings': '系统设置',
};

export function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);

  // Stable keyboard shortcuts object (useMemo prevents re-registration on every render)
  const shortcuts = useMemo(() => ({
    'Ctrl+N': () => navigate('/tasks'),
    'Ctrl+Shift+N': () => navigate('/personal'),
    'Ctrl+D': () => navigate('/dashboard'),
    'Ctrl+B': () => navigate('/portfolios'),
  }), [navigate]);

  // Global keyboard shortcuts
  useKeyboardShortcuts(shortcuts);

  // Sidebar menu
  const menuItems: MenuItem[] = useMemo(() => {
    const items: MenuItem[] = [
      { key: '/dashboard', icon: <DashboardOutlined />, label: '工作台' },
      { key: '/portfolios', icon: <FolderOutlined />, label: '项目集' },
      { key: '/tasks', icon: <UnorderedListOutlined />, label: '任务中心' },
      { key: '/personal', icon: <UserOutlined />, label: '个人任务' },
      { key: '/kanban', icon: <AppstoreOutlined />, label: '待办看板' },
      { key: '/knowledge', icon: <BookOutlined />, label: '知识库' },
      { type: 'divider' } as any,
      { key: '/alerts', icon: <AlertOutlined />, label: '预警中心' },
      { key: '/analytics', icon: <BarChartOutlined />, label: '数据分析' },
      { key: '/weekly-report', icon: <FileTextOutlined />, label: '项目周报' },
      { key: '/meeting-minutes', icon: <FileTextOutlined />, label: '会议纪要' },
      { type: 'divider' } as any,
      { key: '/ai-assistant', icon: <RobotOutlined style={{ color: '#52c41a' }} />, label: 'AI 助手' },
      { key: '/settings', icon: <SettingOutlined />, label: '系统设置' },
    ];
    return items;
  }, []);

  const onMenuClick = useCallback<MenuProps['onClick']>(({ key }) => { navigate(key); }, [navigate]);

  const selectedKey = useMemo(() => {
    const firstSeg = location.pathname.split('/').filter(Boolean)[0];
    return '/' + (firstSeg || 'dashboard');
  }, [location.pathname]);

  // Page transition key (change triggers animation reset)
  const pageTransitionKey = location.pathname;

  // Breadcrumb
  const breadcrumbs = useMemo(() => {
    const items = [{ title: <><HomeOutlined /> 工作台</>, path: '/dashboard' }];
    const segs = location.pathname.split('/').filter(Boolean);
    if (segs.length === 0 || segs[0] === 'dashboard') return [{ title: '工作台' }];

    if (segs[0] === 'portfolios' && segs[1]) {
      items.push({ title: '项目集管理', path: '/portfolios' });
      items.push({ title: '项目集详情' });
    } else if (segs[0] === 'projects' && segs[1]) {
      items.push({ title: '项目详情', path: '/portfolios' });
    } else if (segs[0] === 'tasks' && segs[1]) {
      items.push({ title: '任务中心', path: '/tasks' });
      items.push({ title: '任务详情' });
    } else {
      const title = PAGE_TITLES['/' + segs[0]] || segs[0];
      items.push({ title });
    }
    return items;
  }, [location.pathname]);

  const isDashboard = location.pathname === '/dashboard' || location.pathname === '/';
  const pageTitle = isDashboard ? '工作台' : breadcrumbs[breadcrumbs.length - 1]?.title || '';

  // Avatar dropdown is handled by AvatarDropdown subcomponent (isolated re-renders)

  return (
    <Layout style={{ height: '100vh', background: 'var(--bg-body, #f0f2f5)' }}>
      {/* Sidebar — 亚克力半透明侧栏 */}
      <Sider
        collapsible collapsed={collapsed} onCollapse={setCollapsed}
        width={232} collapsedWidth={64}
        style={{
          overflow: 'auto', height: '100vh', position: 'fixed', left: 0, top: 0, bottom: 0, zIndex: 10,
          borderRight: '1px solid var(--acrylic-border, rgba(0,0,0,0.06))',
          boxShadow: 'var(--shadow-lg, 0 8px 32px rgba(0,0,0,0.10))',
        }}
        theme="light"
      >
        {/* Logo */}
        <div
          style={{
            height: 56, display: 'flex', alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            padding: collapsed ? 0 : '0 20px',
            borderBottom: '1px solid var(--border-color, rgba(0,0,0,0.06))',
            cursor: 'pointer', transition: 'all 0.2s',
          }}
          onClick={() => navigate('/dashboard')}
        >
          <div style={{ width: 32, height: 32, borderRadius: 8, background: 'linear-gradient(135deg, #1677ff, #4096ff)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 2px 8px rgba(22,119,255,0.25)' }}>
            <ProjectOutlined style={{ fontSize: 18, color: '#fff' }} />
          </div>
          {!collapsed && (
            <span style={{ fontSize: 18, fontWeight: 700, marginLeft: 12, background: 'linear-gradient(135deg, #1677ff, #4096ff)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', letterSpacing: '0.5px' }}>
              TaskFlow-AI
            </span>
          )}
        </div>

        <Menu mode="inline" selectedKeys={[selectedKey]} items={menuItems} onClick={onMenuClick}
          style={{ borderRight: 0, padding: '8px 0', background: 'transparent' }} />

      
      </Sider>

      {/* Content area with header */}
      <Layout style={{ marginLeft: collapsed ? 64 : 232, transition: 'margin-left 0.2s ease', background: 'var(--bg-body, #f0f2f5)' }}>

        {/* ================================================================ */}
        {/* Header bar — 亚克力半透明 · 光线高亮 */}
        {/* ================================================================ */}
        <div style={{
          height: 52, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 24px',
          background: 'var(--acrylic-bg, rgba(255,255,255,0.78))',
          backdropFilter: 'blur(var(--acrylic-blur, 20px))',
          WebkitBackdropFilter: 'blur(var(--acrylic-blur, 20px))',
          borderBottom: '1px solid var(--acrylic-border, rgba(255,255,255,0.18))',
          boxShadow: 'var(--shadow-md, 0 4px 16px rgba(0,0,0,0.06))',
          position: 'relative',
          zIndex: 5,
        }}>
          {/* Left: Back + Breadcrumb */}
          <Space size={12}>
            {!isDashboard && (
              <button
                className="tf-back-btn"
                onClick={() => navigate(-1)}
                title="返回上一页"
              >
                <ArrowLeftOutlined style={{ fontSize: 14 }} />
              </button>
            )}
            <Breadcrumb items={breadcrumbs.map((b) => ({
              title: b.path ? <a onClick={() => navigate(b.path)} style={{ fontSize: 13 }}>{b.title}</a> : <span style={{ fontSize: 13, color: 'var(--text-primary, #1f1f1f)' }}>{b.title}</span>,
            }))} />
          </Space>

          {/* Right: Today's tasks | Bell | Avatar — all isolated sub-components */}
          <Space size={8}>
            <TodayTasksPopover />
            <NotificationPopover />
            <AvatarDropdown />
          </Space>
        </div>

        {/* Page content — 透明背景（由 body 渐变显示）+ 页面过渡动画 */}
        <Content style={{ padding: '16px 24px', overflow: 'auto', height: 'calc(100vh - 80px)', background: 'transparent' }}>
          <div key={pageTransitionKey} className="page-enter">
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}
