import { useEffect, useState, Suspense, lazy } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider, theme, Spin, Result, Button, Typography } from 'antd';
import { LoadingOutlined, ReloadOutlined } from '@ant-design/icons';
import zhCN from 'antd/locale/zh_CN';
import { MainLayout } from './components/layout/MainLayout';
import { NotFoundPage } from './pages/NotFoundPage';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { useAuthStore } from './stores/auth.store';
import { useAppStore } from './stores/app.store';

// Lazy-loaded pages — code splitting for smaller initial bundle
// .catch ensures chunk load failures show ErrorBoundary instead of hanging
const lazyPage = (importFn: () => Promise<any>) =>
  lazy(() => importFn().then(m => ({ default: m[Object.keys(m).find(k => k !== 'default') || 'default'] })).catch((e: any) => {
    console.error('[LazyLoad] Chunk load failed:', e);
    return { default: () => <Result status="error" title="页面加载失败" subTitle={e.message} extra={<Button onClick={() => window.location.reload()}>刷新重试</Button>} /> };
  }));

const DashboardPage = lazyPage(() => import('./pages/dashboard/DashboardPage'));
const PortfolioListPage = lazyPage(() => import('./pages/portfolio/PortfolioListPage'));
const ProjectDetailPage = lazyPage(() => import('./pages/project/ProjectDetailPage'));
const TaskListPage = lazyPage(() => import('./pages/task/TaskListPage'));
const PersonalPage = lazyPage(() => import('./pages/personal/PersonalPage'));
const AlertPage = lazyPage(() => import('./pages/alert/AlertPage'));
const AnalyticsPage = lazyPage(() => import('./pages/analytics/AnalyticsPage'));
const KanbanBoardPage = lazyPage(() => import('./pages/kanban/KanbanBoardPage'));
const KnowledgeBasePage = lazyPage(() => import('./pages/knowledge/KnowledgeBasePage'));
const SettingsPage = lazyPage(() => import('./pages/settings/SettingsPage'));
const WeeklyReportPage = lazyPage(() => import('./pages/weekly-report/WeeklyReportPage'));
const AIChatPage = lazyPage(() => import('./components/ai/AIChatPanel'));
const MeetingMinutesPage = lazyPage(() => import('./pages/meeting/MeetingMinutesPage'));

const { Text } = Typography;

function LoadingScreen({ message }: { message?: string }) {
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#f0f2f5' }}>
      <Spin indicator={<LoadingOutlined style={{ fontSize: 32, color: '#1677ff' }} spin />} size="large" />
      <div style={{ marginTop: 16, color: '#8c8c8c', fontSize: 14 }}>{message || '正在初始化...'}</div>
    </div>
  );
}

function DbErrorScreen({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#f0f2f5' }}>
      <Result status="error" title="数据库初始化失败"
        subTitle={<div style={{ maxWidth: 500 }}><Text type="danger" style={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace', fontSize: 12 }}>{error}</Text></div>}
        extra={[
          <Button key="retry" type="primary" icon={<ReloadOutlined />} onClick={onRetry}>重试初始化</Button>,
          <Button key="reset" danger onClick={async () => {
            try { const path = await window.electronAPI?.invoke?.('app:getDbPath'); alert(`请手动删除数据库文件后重启应用：\n${path}\n\n然后点击"重试初始化"`); }
            catch { alert('请手动删除 %APPDATA%\\TaskFlow-AI\\data\\taskflow.db 后重启应用'); }
            onRetry();
          }}>重置数据库</Button>,
        ]}
      />
    </div>
  );
}

function App() {
  const { isAuthenticated, isLoading, error, checkAuth } = useAuthStore();
  const { themeMode } = useAppStore();
  const [initError, setInitError] = useState<string | null>(null);
  const [electronReady, setElectronReady] = useState(false);
  const [initStarted, setInitStarted] = useState(false);

  // Wait for Electron API
  useEffect(() => {
    if (window.electronAPI) { setElectronReady(true); return; }
    let retries = 0;
    const timer = setInterval(() => {
      retries++;
      if (window.electronAPI) { setElectronReady(true); clearInterval(timer); }
      else if (retries > 50) { setElectronReady(true); clearInterval(timer); }
    }, 100);
    return () => clearInterval(timer);
  }, []);

  // Auto-login
  useEffect(() => {
    if (!electronReady || initStarted) return;
    setInitStarted(true);
    checkAuth()
      .then(() => {
        const state = useAuthStore.getState();
        if (!state.isAuthenticated && state.error) setInitError(state.error);
      })
      .catch((err) => { console.error('[App] Auto-login failed:', err); setInitError(err instanceof Error ? err.message : String(err)); });
  }, [checkAuth, electronReady, initStarted]);

  const handleRetry = () => { setInitError(null); setInitStarted(false); };

  if (initError) return <DbErrorScreen error={initError} onRetry={handleRetry} />;
  if (isLoading || !isAuthenticated) return <LoadingScreen message={!isAuthenticated ? '正在登录...' : '正在初始化...'} />;

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: themeMode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: '#1677ff',
          borderRadius: 6,
        },
      }}
    >
      <Router>
        <ErrorBoundary fallbackTitle="页面加载失败" fallbackMessage="页面组件加载或渲染时发生错误，请点击重试。">
          <Suspense fallback={<LoadingScreen message="正在加载页面..." />}>
            <Routes>
            <Route path="/" element={<MainLayout />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="portfolios" element={<PortfolioListPage />} />
              <Route path="portfolios/:id" element={<PortfolioListPage />} />
              <Route path="projects/:id" element={<ProjectDetailPage />} />
              <Route path="tasks" element={<TaskListPage />} />
              <Route path="tasks/:id" element={<TaskListPage />} />
              <Route path="personal" element={<PersonalPage />} />
              <Route path="kanban" element={<KanbanBoardPage />} />
              <Route path="knowledge" element={<KnowledgeBasePage />} />
              <Route path="alerts" element={<AlertPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="weekly-report" element={<WeeklyReportPage />} />
              <Route path="meeting-minutes" element={<MeetingMinutesPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="ai-search" element={<Navigate to="/ai-assistant" replace />} />
              <Route path="ai-assistant" element={<AIChatPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </Router>
    </ConfigProvider>
  );
}

export default App;
