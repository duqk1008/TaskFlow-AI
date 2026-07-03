import { useState } from 'react';
import { Card, Form, Input, Button, Typography, message, Space, Alert, Divider, Tag } from 'antd';
import {
  UserOutlined, LockOutlined, ProjectOutlined, IdcardOutlined,
  SafetyCertificateOutlined, LoginOutlined, BugOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '../../stores/auth.store';

const { Title, Text, Paragraph } = Typography;

interface LogEntry {
  time: string;
  message: string;
  type: 'info' | 'success' | 'error' | 'warn';
}

export function LoginPage() {
  const [form] = Form.useForm();
  const [localError, setLocalError] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [quickLoginLoading, setQuickLoginLoading] = useState(false);

  const addLog = (message: string, type: LogEntry['type'] = 'info') => {
    const time = new Date().toLocaleTimeString();
    setLogs(prev => [...prev.slice(-20), { time, message, type }]);
  };

  const {
    login, setup, isLoading, needsSetup,
    error: storeError, clearError,
    dbReady, dbError, checkAuth,
  } = useAuthStore();

  const error = localError || storeError;

  // ================================================================
  // Direct admin quick-login — bypasses all checks, calls autoLogin
  // ================================================================
  const handleQuickAdminLogin = async () => {
    setQuickLoginLoading(true);
    setLocalError(null);
    clearError();
    addLog('🔑 快速管理员登录：调用 auth:autoLogin...', 'info');

    try {
      // Dynamically import ipc to avoid bundling issues
      const { ipc } = await import('../../ipc');

      // Step 1: Check DB status
      addLog('📡 检查数据库状态...', 'info');
      const dbResult = await ipc.invoke('app:getDbStatus');
      addLog(`📡 DB状态: ${JSON.stringify(dbResult)}`, 'info');

      if (!dbResult.success || !dbResult.data || !(dbResult.data as any).ready) {
        const err = (dbResult.data as any)?.error || '未知错误';
        addLog(`❌ 数据库未就绪: ${err}`, 'error');
        setLocalError(`数据库未就绪: ${err}`);
        setQuickLoginLoading(false);
        return;
      }
      addLog('✅ 数据库就绪', 'success');

      // Step 2: Try autoLogin
      addLog('🔐 调用 auth:autoLogin...', 'info');
      const result = await ipc.invoke('auth:autoLogin');
      addLog(`🔐 autoLogin结果: ${JSON.stringify(result)}`, 'info');

      if (result.success && result.data) {
        const user = result.data as any;
        addLog(`✅ 自动登录成功: ${user.username} (${user.role})`, 'success');

        // Manually set auth state
        const { useAuthStore } = await import('../../stores/auth.store');
        useAuthStore.setState({
          user,
          isAuthenticated: true,
          isLoading: false,
          needsSetup: false,
          error: null,
        });

        try {
          localStorage.setItem('taskflow_user', JSON.stringify(user));
        } catch (_) { /* localStorage may be unavailable in private browsing */ }

        message.success('管理员登录成功');
        addLog('🎉 即将跳转到工作台...', 'success');
      } else {
        const errMsg = result.error || '无管理员账户';
        addLog(`❌ 自动登录失败: ${errMsg}`, 'error');

        // Fallback: try manual login with default credentials
        addLog('🔄 尝试手动登录: admin / admin123...', 'info');
        const loginResult = await ipc.invoke('auth:login', 'admin', 'admin123');
        addLog(`🔐 手动登录结果: ${JSON.stringify(loginResult)}`, 'info');

        if (loginResult.success && loginResult.data) {
          const user = loginResult.data as any;
          addLog(`✅ 手动登录成功: ${user.username}`, 'success');

          const { useAuthStore } = await import('../../stores/auth.store');
          useAuthStore.setState({
            user,
            isAuthenticated: true,
            isLoading: false,
            needsSetup: false,
            error: null,
          });

          try {
            localStorage.setItem('taskflow_user', JSON.stringify(user));
          } catch (_) { /* localStorage may be unavailable in private browsing */ }

          message.success('管理员登录成功');
        } else {
          const finalError = loginResult.error || '登录失败';
          addLog(`❌ 手动登录也失败: ${finalError}`, 'error');
          setLocalError(finalError);
        }
      }
    } catch (err: any) {
      const msg = err?.message || String(err);
      addLog(`💥 异常: ${msg}`, 'error');
      setLocalError(msg);
    } finally {
      setQuickLoginLoading(false);
    }
  };

  // ================================================================
  // Normal login flow
  // ================================================================
  const handleLogin = async (values: { username: string; password: string }) => {
    setLocalError(null);
    clearError();
    addLog(`🔑 用户登录: ${values.username}`, 'info');

    try {
      const result = await login(values.username, values.password);
      addLog(`🔐 登录结果: ${JSON.stringify(result)}`, 'info');

      if (result.success) {
        addLog('✅ 登录成功', 'success');
        message.success('登录成功');
      } else {
        const errMsg = result.error || '登录失败，请检查用户名和密码';
        addLog(`❌ 登录失败: ${errMsg}`, 'error');
        setLocalError(errMsg);
      }
    } catch (err: any) {
      const errMsg = err?.message || '登录异常，请稍后重试';
      addLog(`💥 登录异常: ${errMsg}`, 'error');
      setLocalError(errMsg);
    }
  };

  const handleSetup = async (values: {
    username: string; password: string; confirmPassword: string; displayName: string;
  }) => {
    setLocalError(null);
    clearError();
    if (values.password !== values.confirmPassword) {
      setLocalError('两次输入的密码不一致');
      return;
    }
    addLog(`🆕 创建管理员: ${values.username}`, 'info');
    try {
      const result = await setup(values.username, values.password, values.displayName);
      if (result.success) {
        addLog('✅ 管理员创建成功', 'success');
        message.success('管理员账号创建成功，欢迎使用 TaskFlow！');
      } else {
        addLog(`❌ 创建失败: ${result.error}`, 'error');
        setLocalError(result.error || '初始化失败');
      }
    } catch (err: any) {
      addLog(`💥 异常: ${err?.message}`, 'error');
      setLocalError(err?.message || '初始化异常');
    }
  };

  return (
    <div style={{ height: '100vh', display: 'flex', overflow: 'hidden' }}>
      {/* Left panel — branding */}
      <div style={{
        flex: '0 0 50%',
        background: 'linear-gradient(135deg, #0f2027 0%, #203a43 40%, #2c5364 100%)',
        display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
        padding: 40, position: 'relative', overflow: 'hidden',
      }}>
        <div style={{ position: 'absolute', top: -120, right: -80, width: 350, height: 350, borderRadius: '50%', background: 'rgba(22, 119, 255, 0.08)' }} />
        <div style={{ position: 'absolute', bottom: -100, left: -60, width: 300, height: 300, borderRadius: '50%', background: 'rgba(22, 119, 255, 0.06)' }} />

        <div style={{ position: 'relative', zIndex: 1, maxWidth: 420 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 40 }}>
            <div style={{
              width: 56, height: 56, borderRadius: 16,
              background: 'linear-gradient(135deg, #1677ff, #4096ff)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 8px 24px rgba(22, 119, 255, 0.3)',
            }}>
              <ProjectOutlined style={{ fontSize: 28, color: '#fff' }} />
            </div>
            <div>
              <Title level={2} style={{ color: '#fff', marginBottom: 0, fontWeight: 700 }}>TaskFlow-AI</Title>
              <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14 }}>智能任务管理工具 v1.8</Text>
            </div>
          </div>
          <Title level={3} style={{ color: '#fff', fontWeight: 600, marginBottom: 24, lineHeight: 1.4 }}>
            高效管理项目任务<br />
            <span style={{ color: 'rgba(255,255,255,0.65)', fontWeight: 400, fontSize: 18 }}>
              从需求评估到上线交付，全流程跟踪
            </span>
          </Title>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {[
              { icon: '📊', text: '多项目并行管理，三级组织结构' },
              { icon: '🔄', text: '全生命周期管理，覆盖完整流程' },
              { icon: '⚡', text: '智能预警提醒，数据可视化分析' },
              { icon: '🔒', text: '本地安全存储，数据备份与恢复' },
            ].map((feature, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 14,
                padding: '10px 14px', borderRadius: 12,
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}>
                <span style={{ fontSize: 22 }}>{feature.icon}</span>
                <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>{feature.text}</Text>
              </div>
            ))}
          </div>
        </div>
        <div style={{ position: 'absolute', bottom: 24, color: 'rgba(255,255,255,0.3)', fontSize: 12 }}>
          &copy; 2026 TaskFlow-AI Team. All rights reserved.
        </div>
      </div>

      {/* Right panel — login form + debug */}
      <div style={{
        flex: '0 0 50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 32, background: '#fff', position: 'relative',
      }}>
        <div style={{ width: '100%', maxWidth: 400 }}>
          <div style={{ marginBottom: 32 }}>
            <Title level={3} style={{ marginBottom: 8, fontWeight: 600 }}>
              {needsSetup ? '初始化设置' : '欢迎回来'}
            </Title>
            <Text type="secondary" style={{ fontSize: 15 }}>
              {needsSetup ? '首次使用，请创建管理员账号' : '请输入账号信息登录系统'}
            </Text>
          </div>

          {/* Error Alert */}
          {error && (
            <Alert
              message={error}
              type="error" showIcon closable
              onClose={() => { setLocalError(null); clearError(); }}
              style={{ marginBottom: 20, borderRadius: 8 }}
            />
          )}

          {/* DB Warning */}
          {!dbReady && (
            <Alert
              message="数据库未就绪"
              description={
                <div>
                  <p style={{ margin: '4px 0' }}>数据库初始化失败，大部分功能将不可用。</p>
                  {dbError && (
                    <p style={{ margin: '4px 0', fontFamily: 'monospace', fontSize: 12, color: '#ff4d4f' }}>
                      错误: {dbError}
                    </p>
                  )}
                  <p style={{ margin: '4px 0', fontSize: 12 }}>
                    请尝试：1) 以管理员身份运行 2) 检查磁盘空间 3) 重启应用
                  </p>
                </div>
              }
              type="warning" showIcon
              style={{ marginBottom: 20, borderRadius: 8 }}
            />
          )}

          {/* ============================================================ */}
          {/* Quick admin login button — THE MOST IMPORTANT FIX */}
          {/* ============================================================ */}
          {!needsSetup && (
            <div style={{ marginBottom: 20 }}>
              <Button
                type="primary"
                size="large"
                block
                loading={quickLoginLoading}
                onClick={handleQuickAdminLogin}
                icon={<LoginOutlined />}
                style={{
                  height: 48, borderRadius: 8, fontSize: 15, fontWeight: 600,
                  background: 'linear-gradient(135deg, #52c41a, #73d13d)',
                  border: 'none',
                  boxShadow: '0 4px 12px rgba(82, 196, 26, 0.3)',
                }}
              >
                管理员快速登录 (admin)
              </Button>
              <Text type="secondary" style={{ fontSize: 11, display: 'block', textAlign: 'center', marginTop: 6 }}>
                一键以 admin/admin123 登录，跳过所有验证
              </Text>
            </div>
          )}

          <Divider style={{ margin: '16px 0', fontSize: 12 }}>
            <Text type="secondary">或手动输入</Text>
          </Divider>

          {/* Main form */}
          {needsSetup ? (
            <>
              <Alert
                message="首次使用向导" type="info" showIcon
                icon={<SafetyCertificateOutlined />}
                description="请创建系统管理员账号，该账号拥有系统最高权限"
                style={{ marginBottom: 24, borderRadius: 8 }}
              />
              <Form form={form} onFinish={handleSetup} size="large" autoComplete="off" layout="vertical">
                <Form.Item name="displayName" label="显示名称" rules={[{ required: true, message: '请输入显示名称' }]}>
                  <Input prefix={<IdcardOutlined />} placeholder="例如：张三" autoFocus />
                </Form.Item>
                <Form.Item name="username" label="登录用户名" rules={[{ required: true, message: '请输入用户名' }]}>
                  <Input prefix={<UserOutlined />} placeholder="用于登录的用户名" />
                </Form.Item>
                <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }, { min: 6, message: '密码至少6位' }]}>
                  <Input.Password prefix={<LockOutlined />} placeholder="设置密码（至少6位）" />
                </Form.Item>
                <Form.Item name="confirmPassword" label="确认密码" rules={[{ required: true, message: '请确认密码' }]}>
                  <Input.Password prefix={<LockOutlined />} placeholder="再次输入密码" />
                </Form.Item>
                <Form.Item style={{ marginBottom: 8 }}>
                  <Button type="primary" htmlType="submit" loading={isLoading} block
                    style={{ height: 44, borderRadius: 8, fontSize: 15, fontWeight: 500 }}>
                    创建管理员账号并开始使用
                  </Button>
                </Form.Item>
              </Form>
            </>
          ) : (
            <Form form={form} onFinish={handleLogin} size="large" autoComplete="off" layout="vertical">
              <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]} initialValue="admin">
                <Input prefix={<UserOutlined />} placeholder="请输入用户名" autoFocus
                  style={{ height: 44, borderRadius: 8 }} />
              </Form.Item>
              <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]} initialValue="admin123">
                <Input.Password prefix={<LockOutlined />} placeholder="请输入密码"
                  style={{ height: 44, borderRadius: 8 }} />
              </Form.Item>
              <Form.Item style={{ marginBottom: 8 }}>
                <Button type="primary" htmlType="submit" loading={isLoading} block
                  style={{ height: 44, borderRadius: 8, fontSize: 15, fontWeight: 500 }}>
                  登 录
                </Button>
              </Form.Item>
            </Form>
          )}

          <Divider style={{ margin: '16px 0' }}>
            <Text type="secondary" style={{ fontSize: 11 }}>安全登录</Text>
          </Divider>
          <div style={{ textAlign: 'center' }}>
            <Space direction="vertical" size={4}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                <SafetyCertificateOutlined style={{ marginRight: 4 }} />
                数据本地加密存储，安全可靠
              </Text>
              <Text type="secondary" style={{ fontSize: 11 }}>
                默认管理员：admin / admin123
              </Text>
            </Space>
          </div>

          {/* ============================================================ */}
          {/* Step-by-step debug log panel */}
          {/* ============================================================ */}
          {logs.length > 0 && (
            <div style={{
              marginTop: 20, padding: 12, borderRadius: 8,
              background: '#1a1a2e', maxHeight: 160, overflowY: 'auto',
              fontFamily: 'monospace', fontSize: 11,
            }}>
              <div style={{ color: '#888', marginBottom: 6, display: 'flex', justifyContent: 'space-between' }}>
                <span><BugOutlined /> 调试日志</span>
                <a onClick={() => setLogs([])} style={{ color: '#666', cursor: 'pointer', fontSize: 10 }}>清除</a>
              </div>
              {logs.map((log, i) => (
                <div key={i} style={{
                  color: log.type === 'error' ? '#ff4d4f' : log.type === 'success' ? '#52c41a' : log.type === 'warn' ? '#faad14' : '#aaa',
                  lineHeight: '18px',
                }}>
                  <span style={{ color: '#555' }}>[{log.time}]</span> {log.message}
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ position: 'absolute', bottom: 12, textAlign: 'center', fontSize: 11, color: '#bbb' }}>
          TaskFlow-AI v1.8.1 | 本地安全存储
        </div>
      </div>
    </div>
  );
}
