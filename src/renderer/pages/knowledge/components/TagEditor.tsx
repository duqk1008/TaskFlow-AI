/**
 * TaskFlow — Tag Editor Component
 *
 * Modal for managing tags on a page: add existing tags, create new tags, remove tags.
 */

import { useEffect, useState, useCallback } from 'react';
import { Modal, Select, Space, Tag, Button, Input, message, ColorPicker } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { ipc } from '../../../ipc';
import type { KbTag } from '@shared/ipc/types';

interface TagEditorProps {
  open: boolean;
  pageId: string | null;
  onClose: () => void;
  onChanged?: () => void;
}

export function TagEditor({ open, pageId, onClose, onChanged }: TagEditorProps) {
  const [allTags, setAllTags] = useState<KbTag[]>([]);
  const [pageTags, setPageTags] = useState<KbTag[]>([]);
  const [loading, setLoading] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#1677ff');
  const [creating, setCreating] = useState(false);

  // Load all tags and page tags
  const loadTags = useCallback(async () => {
    if (!pageId) return;
    setLoading(true);
    try {
      const [allResult, pageResult] = await Promise.all([
        ipc.invoke('kb:listTags'),
        ipc.invoke('kb:getPageTags', pageId),
      ]);
      if (allResult.success && allResult.data) {
        setAllTags(allResult.data);
      }
      if (pageResult.success && pageResult.data) {
        setPageTags(pageResult.data);
      }
    } catch (e: any) {
      message.error(e.message || '加载标签失败');
    } finally {
      setLoading(false);
    }
  }, [pageId]);

  useEffect(() => {
    if (open && pageId) {
      loadTags();
    }
  }, [open, pageId, loadTags]);

  // Save tag selection
  const handleSave = useCallback(async () => {
    if (!pageId) return;
    try {
      const tagIds = pageTags.map(t => t.id);
      const result = await ipc.invoke('kb:setPageTags', pageId, tagIds);
      if (result.success) {
        message.success('标签已更新');
        onChanged?.();
        onClose();
      } else {
        message.error(result.error || '保存失败');
      }
    } catch (e: any) {
      message.error(e.message || '保存失败');
    }
  }, [pageId, pageTags, onChanged, onClose]);

  // Create a new tag
  const handleCreateTag = useCallback(async () => {
    const name = newTagName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const result = await ipc.invoke('kb:createTag', name, newTagColor);
      if (result.success && result.data) {
        setAllTags(prev => [...prev, result.data!]);
        setPageTags(prev => [...prev, result.data!]);
        setNewTagName('');
        message.success(`标签 "${name}" 已创建`);
      } else {
        message.error(result.error || '创建失败');
      }
    } catch (e: any) {
      message.error(e.message || '创建失败');
    } finally {
      setCreating(false);
    }
  }, [newTagName, newTagColor]);

  // Toggle a tag on/off for this page
  const handleToggleTag = (tag: KbTag, checked: boolean) => {
    if (checked) {
      setPageTags(prev => [...prev, tag]);
    } else {
      setPageTags(prev => prev.filter(t => t.id !== tag.id));
    }
  };

  const availableTags = allTags.filter(
    t => !pageTags.some(pt => pt.id === t.id)
  );

  return (
    <Modal
      title="管理标签"
      open={open}
      onCancel={onClose}
      onOk={handleSave}
      okText="保存"
      cancelText="取消"
      width={420}
      confirmLoading={loading}
    >
      {/* Current tags */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 13, color: '#595959', marginBottom: 8, fontWeight: 500 }}>
          当前标签
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minHeight: 32 }}>
          {pageTags.length === 0 ? (
            <span style={{ fontSize: 12, color: '#bfbfbf' }}>暂无标签，从下方添加</span>
          ) : (
            pageTags.map(tag => (
              <Tag
                key={tag.id}
                closable
                onClose={() => handleToggleTag(tag, false)}
                color={tag.color || undefined}
                style={{ borderRadius: 4, margin: 0 }}
              >
                {tag.name}
              </Tag>
            ))
          )}
        </div>
      </div>

      {/* Add existing tags */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 13, color: '#595959', marginBottom: 8, fontWeight: 500 }}>
          添加已有标签
        </div>
        <Select
          style={{ width: '100%' }}
          placeholder="选择标签..."
          value={undefined}
          onChange={(tagId: string) => {
            const tag = allTags.find(t => t.id === tagId);
            if (tag) handleToggleTag(tag, true);
          }}
          options={availableTags.map(t => ({
            label: t.name,
            value: t.id,
          }))}
          notFoundContent="没有更多可用标签"
          size="small"
        />
      </div>

      {/* Create new tag */}
      <div>
        <div style={{ fontSize: 13, color: '#595959', marginBottom: 8, fontWeight: 500 }}>
          创建新标签
        </div>
        <Space.Compact style={{ width: '100%' }}>
          <ColorPicker
            size="small"
            value={newTagColor}
            onChange={(c) => setNewTagColor(c.toHexString())}
            trigger="click"
          />
          <Input
            size="small"
            placeholder="输入标签名称..."
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            onPressEnter={handleCreateTag}
            style={{ flex: 1 }}
          />
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleCreateTag}
            loading={creating}
            disabled={!newTagName.trim()}
          >
            创建
          </Button>
        </Space.Compact>
      </div>
    </Modal>
  );
}
