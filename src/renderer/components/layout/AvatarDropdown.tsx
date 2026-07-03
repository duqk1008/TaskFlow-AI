import { useMemo, useCallback, memo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Dropdown } from 'antd';
import { SettingOutlined, KeyOutlined, LogoutOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Typography } from 'antd';
import { useAuthStore } from '../../stores/auth.store';
import { USER_ROLE_LABELS } from '@shared/types/common';

const { Text } = Typography;

/**
 * AvatarDropdown — 点击触发（非受控）
 *
 * 点击头像展开菜单，点击其他地方 Ant Design 自动收回。
 * 菜单项点击时先等 Dropdown 关闭动画完成再 navigate()（延迟100ms）。
 * 不使用 destroyPopupOnHide（避免DOM重建触发CSS动画闪烁）。
 * 不使用受控 open/onOpenChange（避免路由变化导致状态竞争闪烁）。
 */
export const AvatarDropdown = memo(function AvatarDropdown() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  // 点击保护：防止多次触发导航
  const clickGuardRef = useRef(false);

  const handleLogout = useCallback(async () => {
    await logout();
    try { localStorage.removeItem('taskflow_user'); } catch (_) { /* private browsing */ }
    window.location.reload();
  }, [logout]);

  const handleMenuClick: MenuProps['onClick'] = useCallback((info) => {
    if (clickGuardRef.current) return;
    clickGuardRef.current = true;
    setTimeout(() => { clickGuardRef.current = false; }, 500);
    // 延迟100ms执行导航，让 Dropdown 关闭动画完成，避免闪烁
    const doNavigate = () => {
      switch (info.key) {
        case 'settings':
        case 'change-password':
          navigate('/settings');
          break;
        case 'logout':
          handleLogout().catch(console.error);
          break;
      }
    };
    setTimeout(doNavigate, 100);
  }, [navigate, handleLogout]);

  const userMenuItems: MenuProps['items'] = useMemo(() => [
    {
      key: 'header',
      label: (
        <div style={{ padding: '4px 0' }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{user?.username || '未登录'}</div>
          <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 2 }}>
            {USER_ROLE_LABELS[user?.role || 'user']}
          </div>
        </div>
      ),
      disabled: true,
    },
    { type: 'divider' },
    { key: 'settings', icon: <SettingOutlined />, label: '系统设置' },
    { key: 'change-password', icon: <KeyOutlined />, label: '修改密码' },
    { type: 'divider' },
    { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', danger: true },
  ], [user?.username, user?.role]);

  const userMenuProps: MenuProps = useMemo(() => ({
    items: userMenuItems,
    onClick: handleMenuClick,
  }), [userMenuItems, handleMenuClick]);

  return (
    <Dropdown
      menu={userMenuProps}
      placement="bottomRight"
      trigger={['click']}
    >
      <div className="tf-avatar-trigger">
        <Avatar
          size={30}
          style={{
            background: 'linear-gradient(135deg, #1677ff, #4096ff)',
            fontSize: 13, fontWeight: 600,
            boxShadow: '0 2px 6px rgba(22,119,255,0.3)',
          }}
        >
          {(user?.username || '?').charAt(0).toUpperCase()}
        </Avatar>
        <div style={{ lineHeight: 1.2 }}>
          <Text style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary, #1f1f1f)', display: 'block' }}>
            {user?.username || '未登录'}
          </Text>
          <Text style={{ fontSize: 11, color: '#8c8c8c', display: 'block' }}>
            {USER_ROLE_LABELS[user?.role || 'user']}
          </Text>
        </div>
      </div>
    </Dropdown>
  );
});
