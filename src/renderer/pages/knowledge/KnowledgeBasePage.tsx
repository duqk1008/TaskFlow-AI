/**
 * TaskFlow — Knowledge Base Page
 *
 * Root page container with left tree navigation + right editor area.
 */

import { useEffect, useCallback, useState } from 'react';
import { Layout, Input, Spin, Empty, Button, message } from 'antd';
import { PlusOutlined, SearchOutlined, UploadOutlined } from '@ant-design/icons';
import { useKnowledgeStore } from '../../stores/knowledge.store';
import { KnowledgeTree } from './components/KnowledgeTree';
import { PageEditor } from './components/PageEditor';
import { buildPageTree } from '@shared/utils/knowledge-utils';
import { ipc } from '../../ipc';
import type { KbPage } from '@shared/ipc/types';

const { Sider, Content } = Layout;

export function KnowledgeBasePage() {
  const {
    pages, setPages,
    currentPageId, setCurrentPage, setCurrentPageData,
    searchQuery, setSearchQuery,
    isLoading, setLoading,
  } = useKnowledgeStore();

  const [loadError, setLoadError] = useState<string | null>(null);

  // Load all pages on mount
  const loadPages = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await ipc.invoke('kb:listPages');
      if (result.success && result.data) {
        setPages(result.data);
      } else {
        setLoadError(result.error || '加载页面列表失败');
      }
    } catch (e: any) {
      setLoadError(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [setPages, setLoading]);

  useEffect(() => {
    loadPages();
  }, [loadPages]);

  // Create a new root page
  const handleCreatePage = async () => {
    try {
      const result = await ipc.invoke('kb:createPage', { title: '未命名页面' });
      if (result.success && result.data) {
        setPages([...pages, result.data]);
        setCurrentPage(result.data.id);
        setCurrentPageData(result.data);
        message.success('页面已创建');
      } else {
        message.error(result.error || '创建失败');
      }
    } catch (e: any) {
      message.error(e.message || '创建失败');
    }
  };

  // Import file as a new page
  const handleImport = async () => {
    try {
      const filePath = await ipc.invokeRaw('app:selectAttachmentFile') as string | null;
      if (!filePath) return;

      message.loading({ content: '正在导入...', key: 'kbImport' });
      const result = await ipc.invoke('kb:importFile', filePath);
      if (result.success && result.data) {
        setPages([...pages, result.data]);
        setCurrentPage(result.data.id);
        setCurrentPageData(result.data);
        message.success({ content: `已导入 "${result.data.title}"`, key: 'kbImport' });
      } else {
        message.error({ content: result.error || '导入失败', key: 'kbImport' });
      }
    } catch (e: any) {
      message.error({ content: e.message || '导入失败', key: 'kbImport' });
    }
  };

  // Select a page
  const handleSelectPage = useCallback(
    (pageId: string) => {
      setCurrentPage(pageId);
      const page = pages.find((p) => p.id === pageId) || null;
      setCurrentPageData(page);
    },
    [pages, setCurrentPage, setCurrentPageData]
  );

  // Build tree data for the sidebar
  const treeData = buildPageTree(pages);

  // Filter tree when search query is set
  const filteredTreeData = searchQuery
    ? treeData.filter((node) =>
        node.title.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : treeData;

  return (
    <Layout className="page-enter" style={{ height: '100%', background: 'var(--bg-body, #f0f2f5)' }}>
      {/* Left sidebar - page tree */}
      <Sider
        width={280}
        style={{
          background: 'var(--bg-card, #fff)',
          borderRight: '1px solid var(--border-color, rgba(0,0,0,0.06))',
          overflow: 'auto',
          height: '100%',
        }}
        theme="light"
      >
        <div style={{ padding: '16px 12px' }}>
          {/* Search */}
          <Input
            placeholder="搜索页面..."
            prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ marginBottom: 12, borderRadius: 6 }}
            allowClear
          />

          {/* New page button */}
          <Button
            type="primary"
            block
            icon={<PlusOutlined />}
            onClick={handleCreatePage}
            style={{ marginBottom: 8, borderRadius: 6 }}
          >
            新建页面
          </Button>

          {/* Import button */}
          <Button
            block
            icon={<UploadOutlined />}
            onClick={handleImport}
            style={{ marginBottom: 12, borderRadius: 6, fontSize: 13 }}
          >
            导入文件
          </Button>

          {/* Page tree */}
          {isLoading ? (
            <div style={{ textAlign: 'center', padding: 24 }}>
              <Spin size="small" />
            </div>
          ) : loadError ? (
            <Empty
              description="加载失败"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            >
              <Button size="small" onClick={loadPages}>
                重试
              </Button>
            </Empty>
          ) : filteredTreeData.length === 0 ? (
            <Empty
              description={searchQuery ? '未找到匹配页面' : '暂无页面'}
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <KnowledgeTree
              treeData={filteredTreeData}
              selectedPageId={currentPageId}
              onSelect={handleSelectPage}
              pages={pages}
              onPagesChange={setPages}
            />
          )}
        </div>
      </Sider>

      {/* Right content area - page editor */}
      <Content
        style={{
          padding: '24px',
          overflow: 'auto',
          height: '100%',
          background: 'var(--bg-body, #f0f2f5)',
        }}
      >
        {currentPageId ? (
          <PageEditor
            pageId={currentPageId}
            key={currentPageId}
          />
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              color: '#bfbfbf',
            }}
          >
            <Empty
              description="选择或创建一个页面开始编辑"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          </div>
        )}
      </Content>
    </Layout>
  );
}
