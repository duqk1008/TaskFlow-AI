/**
 * TaskFlow — Knowledge Tree Component
 *
 * Ant Design Tree for navigating knowledge base pages.
 * Supports favorites, search, inline add/delete, and drag-reorder.
 */

import { useState, useCallback } from 'react';
import { Tree, Dropdown, Modal, Input, message } from 'antd';
import {
  PlusOutlined, DeleteOutlined, StarOutlined, StarFilled,
  EditOutlined, FileOutlined,
} from '@ant-design/icons';
import type { TreeProps } from 'antd';
import { ipc } from '../../../ipc';
import type { KbPage } from '@shared/ipc/types';
import { buildPageTree, getDescendantIds } from '@shared/utils/knowledge-utils';
import type { TreeNode } from '@shared/utils/knowledge-utils';
import { useKnowledgeStore } from '../../../stores/knowledge.store';
import { EmojiPicker } from './EmojiPicker';
import { TagEditor } from './TagEditor';

interface KnowledgeTreeProps {
  treeData: TreeNode[];
  selectedPageId: string | null;
  onSelect: (pageId: string) => void;
  pages: KbPage[];
  onPagesChange: (pages: KbPage[]) => void;
}

export function KnowledgeTree({
  treeData,
  selectedPageId,
  onSelect,
  pages,
  onPagesChange,
}: KnowledgeTreeProps) {
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);
  const [contextPageId, setContextPageId] = useState<string | null>(null);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [tagEditorOpen, setTagEditorOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [draggedNode, setDraggedNode] = useState<string | null>(null);
  const setCurrentPageData = useKnowledgeStore((s) => s.setCurrentPageData);

  // Reload pages from backend
  const reloadPages = useCallback(async () => {
    try {
      const result = await ipc.invoke('kb:listPages');
      if (result.success && result.data) {
        onPagesChange(result.data);
      }
    } catch {
      // silent
    }
  }, [onPagesChange]);

  // Handle tree node select
  const handleSelect: TreeProps['onSelect'] = (keys) => {
    if (keys.length > 0) {
      onSelect(keys[0] as string);
    }
  };

  // Context menu items for tree nodes
  const getContextMenuItems = (pageId: string) => {
    const page = pages.find((p) => p.id === pageId);
    return [
      {
        key: 'add-child',
        icon: <PlusOutlined />,
        label: '添加子页面',
        onClick: async () => {
          try {
            const result = await ipc.invoke('kb:createPage', {
              title: '未命名页面',
              parentId: pageId,
            });
            if (result.success && result.data) {
              const updated = [...pages, result.data];
              onPagesChange(updated);
              // Auto-expand parent
              if (!expandedKeys.includes(pageId)) {
                setExpandedKeys([...expandedKeys, pageId]);
              }
              message.success('子页面已创建');
            }
          } catch (e: any) {
            message.error(e.message || '创建失败');
          }
        },
      },
      {
        key: 'rename',
        icon: <EditOutlined />,
        label: '重命名',
        onClick: () => {
          setContextPageId(pageId);
          setRenameValue(page?.title || '');
          setRenameModalOpen(true);
        },
      },
      ...(page
        ? [
            {
              key: 'toggle-favorite',
              icon: page.isFavorite ? <StarOutlined /> : <StarFilled />,
              label: page.isFavorite ? '取消收藏' : '收藏',
              onClick: async () => {
                try {
                  await ipc.invoke('kb:updatePage', pageId, {
                    isFavorite: !page.isFavorite,
                  } as any);
                  onPagesChange(
                    pages.map((p) =>
                      p.id === pageId
                        ? { ...p, isFavorite: !p.isFavorite }
                        : p
                    )
                  );
                } catch {
                  message.error('操作失败');
                }
              },
            },
          ]
        : []),
      {
        key: 'manage-tags',
        icon: <EditOutlined />,
        label: '管理标签',
        onClick: () => {
          setContextPageId(pageId);
          setTagEditorOpen(true);
        },
      },
      { type: 'divider' as any },
      {
        key: 'delete',
        icon: <DeleteOutlined />,
        label: '删除页面',
        danger: true,
        onClick: async () => {
          // Count descendants for confirmation
          const descendantIds = getDescendantIds(pages, pageId);
          const totalPages = 1 + descendantIds.length;
          Modal.confirm({
            title: '确认删除',
            content: `将删除此页面及${
              descendantIds.length > 0
                ? ` ${descendantIds.length} 个子页面`
                : ''
            }，共 ${totalPages} 个页面。此操作不可撤销。`,
            okText: '删除',
            okType: 'danger',
            cancelText: '取消',
            onOk: async () => {
              try {
                await ipc.invoke('kb:deletePage', pageId);
                const remaining = pages.filter((p) => p.id !== pageId);
                onPagesChange(remaining);
                if (selectedPageId === pageId) {
                  onSelect(remaining.length > 0 ? remaining[0].id : '');
                  setCurrentPageData(null);
                }
                message.success('页面已删除');
              } catch (e: any) {
                message.error(e.message || '删除失败');
              }
            },
          });
        },
      },
    ];
  };

  // Custom title rendering with context menu
  const renderTitle = (node: TreeNode) => {
    const title = (
      <span
        style={{
          fontSize: 13,
          fontWeight: node.key === selectedPageId ? 500 : 400,
          color:
            node.key === selectedPageId
              ? 'var(--text-primary, #1f1f1f)'
              : 'var(--text-secondary, #595959)',
        }}
      >
        {node.isFavorite ? (
          <StarFilled
            style={{ color: '#faad14', fontSize: 10, marginRight: 4 }}
          />
        ) : null}
        {node.title || '未命名页面'}
      </span>
    );

    return (
      <Dropdown
        menu={{ items: getContextMenuItems(node.key) }}
        trigger={['contextMenu']}
      >
        <div
          draggable
          onDragStart={(e) => {
            e.stopPropagation();
            setDraggedNode(node.key);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDrop={async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!draggedNode || draggedNode === node.key) return;

            try {
              // Move dragged page under this node as child
              await ipc.invoke('kb:reorderPage', draggedNode, node.key, 0);
              await reloadPages();
              message.success('页面已移动');
            } catch (e: any) {
              message.error(e.message || '移动失败');
            }
            setDraggedNode(null);
          }}
          onDragEnd={() => setDraggedNode(null)}
          style={{ userSelect: 'none', padding: '2px 0' }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <EmojiPicker
              value={node.icon}
              onChange={async (emoji) => {
                try {
                  await ipc.invoke('kb:updatePage', node.key, { icon: emoji });
                  // Reload pages to reflect icon change
                  const result = await ipc.invoke('kb:listPages');
                  if (result.success && result.data) {
                    onPagesChange(result.data);
                  }
                } catch { /* silent */ }
              }}
            >
              <span style={{ cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>
                {node.icon || '📄'}
              </span>
            </EmojiPicker>
            {title}
          </span>
        </div>
      </Dropdown>
    );
  };

  // Convert TreeNode to Ant Design Tree DataNode
  const convertToDataNode = (nodes: TreeNode[]): any[] => {
    return nodes.map((node) => ({
      key: node.key,
      title: renderTitle(node),
      children: node.children.length > 0
        ? convertToDataNode(node.children)
        : undefined,
      icon: node.isFavorite ? (
        <StarFilled style={{ color: '#faad14', fontSize: 12 }} />
      ) : undefined,
    }));
  };

  // Rename confirm handler shared between Enter key and OK button
  const handleRenameConfirm = useCallback(async () => {
    if (!contextPageId || !renameValue.trim()) return;
    try {
      await ipc.invoke('kb:updatePage', contextPageId, {
        title: renameValue.trim(),
      } as any);
      onPagesChange(
        pages.map((p) =>
          p.id === contextPageId
            ? { ...p, title: renameValue.trim() }
            : p
        )
      );
      if (selectedPageId === contextPageId) {
        const updated = pages.find((p) => p.id === contextPageId);
        if (updated) {
          setCurrentPageData({ ...updated, title: renameValue.trim() });
        }
      }
      message.success('重命名成功');
    } catch (e: any) {
      message.error(e.message || '重命名失败');
    }
    setRenameModalOpen(false);
  }, [contextPageId, renameValue, pages, selectedPageId, onPagesChange, setCurrentPageData]);

  return (
    <>
      <Tree
        treeData={convertToDataNode(treeData)}
        selectedKeys={selectedPageId ? [selectedPageId] : []}
        onSelect={handleSelect}
        expandedKeys={expandedKeys}
        onExpand={(keys) => setExpandedKeys(keys)}
        defaultExpandRoot
        style={{ background: 'transparent' }}
        blockNode
        showIcon
      />

      {/* Tag Editor modal */}
      <TagEditor
        open={tagEditorOpen}
        pageId={contextPageId}
        onClose={() => setTagEditorOpen(false)}
        onChanged={() => {
          // Reload pages to reflect any tag changes
          reloadPages();
        }}
      />

      {/* Rename modal — Enter key calls handleRenameConfirm directly (no fragile DOM selector) */}
      <Modal
        title="重命名页面"
        open={renameModalOpen}
        onOk={handleRenameConfirm}
        onCancel={() => setRenameModalOpen(false)}
        okText="确认"
        cancelText="取消"
      >
        <Input
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onPressEnter={handleRenameConfirm}
          autoFocus
        />
      </Modal>
    </>
  );
}
